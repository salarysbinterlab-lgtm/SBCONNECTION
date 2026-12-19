-- 084_lab_mystery_chat_live.sql — 💬 Lab Mystery Live Chat (แยกช่องคนเป็น vs วิญญาณ 100%) + Atomic Report Collision Lock
-- กฎเหล็ก: คนเป็นเห็นเฉพาะแชทคนเป็น · คนตาย(วิญญาณ)เห็นทั้งแชทคนเป็นและคุยแชทผีด้วยกันได้เท่านั้น (กันใบ้!)
-- กฎ Report ชนกัน: ใช้ SELECT ... FOR UPDATE ล็อกแถวห้อง คนที่กดถึงเซิร์ฟเวอร์ก่อนได้สิทธิ์เปิดประชุมเพียง 1 ครั้ง/รอบ

alter table sbc.lm_games
  add column if not exists meeting_seq int not null default 0,
  add column if not exists meeting_by text,
  add column if not exists meeting_reason text,
  add column if not exists meeting_at timestamptz;

create table if not exists sbc.lm_chat (
  id         bigserial primary key,
  game_id    bigint not null references sbc.lm_games(id) on delete cascade,
  emp_id     text not null,
  channel    text not null check (channel in ('alive', 'ghost')),
  body       text not null,
  created_at timestamptz not null default now()
);
create index if not exists ix_lm_chat_game on sbc.lm_chat (game_id, id);

-- 1) กดแจ้งประชุม / Report แบบ Atomic (กันชนกันเมื่อหลายคนกดพร้อมกัน!)
create or replace function api.lm_report(p_token text, p_game bigint, p_reason text default 'emergency')
returns jsonb language plpgsql security definer set search_path = sbc, api, public as $$
declare
  v_emp text := sbc.session_emp(p_token);
  v_g   record;
  v_p   record;
begin
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into v_g from sbc.lm_games where id = p_game for update;
  if not found or v_g.status <> 'play' then return sbc.err('E_NOT_FOUND', 'ไม่พบห้องที่กำลังเล่นอยู่'); end if;

  select * into v_p from sbc.lm_players where game_id = p_game and emp_id = v_emp;
  if not found or not v_p.alive then return sbc.err('E_FORBIDDEN', 'วิญญาณไม่สามารถกดแจ้งประชุมได้'); end if;

  -- ถ้ามีคนอื่นเพิ่งกดแจ้งประชุมภายใน 12 วินาทีล่าสุด → ถือว่าชนกัน คืนสถานะการประชุมของคนแรกแทน
  if v_g.meeting_at is not null and v_g.meeting_at > now() - interval '12 seconds' then
    return sbc.ok(jsonb_build_object(
      'accepted', false,
      'seq', v_g.meeting_seq,
      'by', v_g.meeting_by,
      'reason', v_g.meeting_reason
    ));
  end if;

  update sbc.lm_games
     set meeting_seq = meeting_seq + 1,
         meeting_by = v_emp,
         meeting_reason = left(coalesce(nullif(trim(p_reason), ''), 'emergency'), 80),
         meeting_at = now()
   where id = p_game
   returning meeting_seq, meeting_by, meeting_reason into v_g;

  return sbc.ok(jsonb_build_object(
    'accepted', true,
    'seq', v_g.meeting_seq,
    'by', v_g.meeting_by,
    'reason', v_g.meeting_reason
  ));
end $$;

-- 2) ส่งข้อความสดในห้องประชุม/แชทผี (ระบบตรวจสถานะคนเป็น/คนตายจาก DB เอง ป้องกันการโกง)
create or replace function api.lm_chat_send(p_token text, p_game bigint, p_body text)
returns jsonb language plpgsql security definer set search_path = sbc, api, public as $$
declare
  v_emp  text := sbc.session_emp(p_token);
  v_p    record;
  v_txt  text := left(trim(coalesce(p_body, '')), 240);
  v_ch   text;
  v_id   bigint;
begin
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if v_txt = '' then return sbc.err('E_EMPTY', 'กรุณาพิมพ์ข้อความ'); end if;

  select * into v_p from sbc.lm_players where game_id = p_game and emp_id = v_emp;
  if not found then return sbc.err('E_FORBIDDEN', 'คุณไม่ได้อยู่ในห้องนี้'); end if;

  v_ch := case when v_p.alive then 'alive' else 'ghost' end;
  insert into sbc.lm_chat (game_id, emp_id, channel, body)
  values (p_game, v_emp, v_ch, v_txt)
  returning id into v_id;

  return sbc.ok(jsonb_build_object('id', v_id, 'channel', v_ch));
end $$;

-- 3) ดึงข้อความสด (คนเป็นเห็นเฉพาะ channel='alive' · คนตายเห็นทั้ง 'alive' และ 'ghost')
create or replace function api.lm_chat_list(p_token text, p_game bigint, p_after bigint default 0)
returns jsonb language plpgsql security definer set search_path = sbc, api, public as $$
declare
  v_emp  text := sbc.session_emp(p_token);
  v_p    record;
  v_rows jsonb;
begin
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into v_p from sbc.lm_players where game_id = p_game and emp_id = v_emp;
  if not found then return sbc.err('E_FORBIDDEN', 'คุณไม่ได้อยู่ในห้องนี้'); end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'emp_id', c.emp_id,
    'name', coalesce(e.nickname, e.full_name, c.emp_id),
    'channel', c.channel,
    'body', c.body,
    'at', c.created_at
  ) order by c.id), '[]'::jsonb)
    into v_rows
    from sbc.lm_chat c
    left join sbc.employees e on e.emp_id = c.emp_id
   where c.game_id = p_game
     and c.id > coalesce(p_after, 0)
     and (c.channel = 'alive' or not v_p.alive);

  return sbc.ok(jsonb_build_object(
    'alive', v_p.alive,
    'items', v_rows
  ));
end $$;

-- 4) อัปเดตสถานะคนเป็น/คนตายลง DB เมื่อโดนแช่แข็งหรือถูกโหวตออก เพื่อให้ช่องแชทแยกคนเป็น/คนตายตรงกับความจริง
create or replace function api.lm_set_alive(p_token text, p_game bigint, p_target_emp text, p_alive boolean)
returns jsonb language plpgsql security definer set search_path = sbc, api, public as $$
declare
  v_emp text := sbc.session_emp(p_token);
begin
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not exists (select 1 from sbc.lm_players where game_id = p_game and emp_id = v_emp) then
    return sbc.err('E_FORBIDDEN', 'คุณไม่ได้อยู่ในห้องนี้');
  end if;
  update sbc.lm_players set alive = coalesce(p_alive, false)
   where game_id = p_game and emp_id = p_target_emp;
  return sbc.ok(jsonb_build_object('ok', true));
end $$;
