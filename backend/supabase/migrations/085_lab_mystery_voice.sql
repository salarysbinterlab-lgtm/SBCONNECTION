-- 085_lab_mystery_voice.sql — 🎙️ Lab Mystery Live WebRTC P2P Voice Signaling (ฟรี 100% + แยกเสียงคนเป็น/วิญญาณอัตโนมัติ)
-- ใช้ร่วมกับ Google Public STUN ฟรี ไม่ต้องสมัคร API ภายนอก · ลบสัญญาณเก่าอัตโนมัติเพื่อไม่ให้ตารางโต

create table if not exists sbc.lm_voice_sig (
  id         bigserial primary key,
  game_id    bigint not null references sbc.lm_games(id) on delete cascade,
  from_emp   text not null,
  to_emp     text not null, -- emp_id ปลายทาง หรือ '*' สำหรับประกาศเข้าห้องเสียง
  kind       text not null check (kind in ('join', 'leave', 'offer', 'answer', 'ice')),
  payload    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ix_lm_voice_sig_to on sbc.lm_voice_sig (game_id, to_emp, id);

-- 1) ส่งสัญญาณ WebRTC (offer / answer / ice / join / leave)
create or replace function api.lm_voice_send(
  p_token   text,
  p_game    bigint,
  p_to      text,
  p_kind    text,
  p_payload jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path = sbc, api, public as $$
declare
  v_emp text := sbc.session_emp(p_token);
  v_id  bigint;
begin
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if p_kind not in ('join', 'leave', 'offer', 'answer', 'ice') then
    return sbc.err('E_BAD_INPUT', 'ชนิดสัญญาณไม่ถูกต้อง');
  end if;
  if not exists (select 1 from sbc.lm_players where game_id = p_game and emp_id = v_emp) then
    return sbc.err('E_FORBIDDEN', 'คุณไม่ได้อยู่ในห้องนี้');
  end if;

  -- ล้างสัญญาณเก่ากว่า 8 นาทีอัตโนมัติ
  delete from sbc.lm_voice_sig where game_id = p_game and created_at < now() - interval '8 minutes';

  insert into sbc.lm_voice_sig (game_id, from_emp, to_emp, kind, payload)
  values (p_game, v_emp, coalesce(nullif(trim(p_to), ''), '*'), p_kind, coalesce(p_payload, '{}'::jsonb))
  returning id into v_id;

  return sbc.ok(jsonb_build_object('id', v_id));
end $$;

-- 2) ดึงสัญญาณ WebRTC ขาเข้าของตัวเอง + รายชื่อคนเป็น/คนตายล่าสุดเพื่อแยกห้องเสียง
create or replace function api.lm_voice_poll(
  p_token text,
  p_game  bigint,
  p_after bigint default 0
) returns jsonb language plpgsql security definer set search_path = sbc, api, public as $$
declare
  v_emp   text := sbc.session_emp(p_token);
  v_sigs  jsonb;
  v_peers jsonb;
  v_alive boolean := true;
begin
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select alive into v_alive from sbc.lm_players where game_id = p_game and emp_id = v_emp;
  if not found then return sbc.err('E_FORBIDDEN', 'คุณไม่ได้อยู่ในห้องนี้'); end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id,
    'from', s.from_emp,
    'kind', s.kind,
    'payload', s.payload
  ) order by s.id), '[]'::jsonb)
    into v_sigs
    from sbc.lm_voice_sig s
   where s.game_id = p_game
     and s.id > coalesce(p_after, 0)
     and s.from_emp <> v_emp
     and (s.to_emp = v_emp or s.to_emp = '*')
     and s.created_at > now() - interval '3 minutes';

  select coalesce(jsonb_agg(jsonb_build_object(
    'emp_id', p.emp_id,
    'alive', p.alive
  )), '[]'::jsonb)
    into v_peers
    from sbc.lm_players p
   where p.game_id = p_game and p.emp_id is not null;

  return sbc.ok(jsonb_build_object(
    'my_alive', coalesce(v_alive, true),
    'peers', v_peers,
    'signals', v_sigs
  ));
end $$;
