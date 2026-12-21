-- =====================================================================
-- 099_buddy_clear_history.sql — ลบประวัติการถาม-ตอบ (Q&A) น้อง SB Buddy
--   1) ฝั่งพนักงาน (Soft-Clear): เพิ่ม user_cleared บน sbc.buddy_qa_log
--      · api.buddy_today กรอง not user_cleared
--      · api.buddy_clear_today(p_token, p_id default null) ลบทั้งคู่ Q&A ทีละข้อ หรือล้างทั้งหมดของวันนี้
--   2) ฝั่งแอดมิน (Hard-Delete): ลบแถว Q&A จริงออกจาก sbc.buddy_qa_log (ไม่กระทบคลังความรู้ sbc.buddy_kb)
--      · api.adm_buddy_log_delete(p_token, p_id) ลบรายแถว (ทั้ง Q และ A)
--      · api.adm_buddy_log_clear(p_token, p_days default 0) ล้างทั้งหมด (0) หรือเก่ากว่า N วัน
-- =====================================================================

alter table sbc.buddy_qa_log
  add column if not exists user_cleared boolean not null default false;

create index if not exists buddy_qa_emp_day_vis_idx
  on sbc.buddy_qa_log (emp_id, day_th, id)
  where not user_cleared;

-- ── 1) ผู้ใช้: ดึงประวัติ Q&A วันนี้เฉพาะที่ยังไม่ถูกล้าง ──────────────────────────────
create or replace function api.buddy_today(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_today date := sbc.today_th();
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'day', v_today,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'q', l.question, 'a', l.answer, 'source', l.source, 'helpful', l.helpful, 'at', l.created_at
      ) order by l.id asc)
        from sbc.buddy_qa_log l
       where l.emp_id = v_emp and l.day_th = v_today and not l.user_cleared
    ), '[]'::jsonb)
  ));
end $$;

-- ── 2) ผู้ใช้: ลบประวัติ Q&A (ลบทั้งคำถาม Q และคำตอบ A) รายคู่ หรือ ล้างวันนี้ทั้งหมด ──
create or replace function api.buddy_clear_today(p_token text, p_id bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_cnt int := 0;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  if p_id is not null then
    update sbc.buddy_qa_log
       set user_cleared = true
     where id = p_id and emp_id = v_emp and not user_cleared;
    get diagnostics v_cnt = row_count;
  else
    update sbc.buddy_qa_log
       set user_cleared = true
     where emp_id = v_emp and day_th = sbc.today_th() and not user_cleared;
    get diagnostics v_cnt = row_count;
  end if;

  return sbc.ok(jsonb_build_object('cleared', v_cnt));
end $$;

-- ── 3) แอดมิน: ดูประวัติ Q&A (เพิ่มสถานะ user_cleared + นับยอดรวมทั้งหมด) ──────────────
create or replace function api.adm_buddy_logs(p_token text, p_limit int default 60)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_total int := 0;
begin
  v_adm := sbc.admin_emp(p_token, 'news.manage');
  select count(*)::int into v_total from sbc.buddy_qa_log;
  return sbc.ok(jsonb_build_object(
    'total_logs', v_total,
    'logs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'emp_id', l.emp_id, 'name', sbc.display_name(e), 'q', l.question, 'a', l.answer,
        'source', l.source, 'helpful', l.helpful, 'user_cleared', l.user_cleared, 'day', l.day_th, 'at', l.created_at
      ) order by l.id desc)
        from (select * from sbc.buddy_qa_log order by id desc limit least(greatest(coalesce(p_limit, 60), 1), 200)) l
        join sbc.employees e on e.emp_id = l.emp_id
    ), '[]'::jsonb),
    'kb', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', k.id, 'keywords', k.keywords, 'question', k.question, 'answer', k.answer, 'hits', k.hits, 'active', k.active
      ) order by k.hits desc, k.id desc)
        from sbc.buddy_kb k
    ), '[]'::jsonb)
  ));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── 4) แอดมิน: ลบประวัติ Q&A รายแถวจริง (ลบทั้ง Question และ Answer) ────────────────────
create or replace function api.adm_buddy_log_delete(p_token text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_cnt int := 0;
begin
  v_adm := sbc.admin_emp(p_token, 'news.manage');
  delete from sbc.buddy_qa_log where id = p_id;
  get diagnostics v_cnt = row_count;
  if v_cnt > 0 then
    perform sbc.log_event(v_adm, 'BUDDY_LOG_DELETE', 'buddy_qa_log', p_id::text, null,
      jsonb_build_object('mode', 'single', 'deleted', v_cnt), v_adm, 'admin');
  end if;
  return sbc.ok(jsonb_build_object('deleted', v_cnt));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── 5) แอดมิน: ล้างประวัติ Q&A ทั้งหมด (p_days = 0) หรือเก่ากว่า p_days วัน ─────────────
create or replace function api.adm_buddy_log_clear(p_token text, p_days int default 0)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_adm text; v_cnt int := 0; v_days int := greatest(coalesce(p_days, 0), 0);
begin
  v_adm := sbc.admin_emp(p_token, 'news.manage');
  if v_days = 0 then
    delete from sbc.buddy_qa_log;
    get diagnostics v_cnt = row_count;
  else
    delete from sbc.buddy_qa_log
     where created_at < now() - make_interval(days => v_days);
    get diagnostics v_cnt = row_count;
  end if;
  perform sbc.log_event(v_adm, 'BUDDY_LOG_DELETE', 'buddy_qa_log', null, null,
    jsonb_build_object('mode', case when v_days = 0 then 'all' else 'older_than_days' end, 'days', v_days, 'deleted', v_cnt),
    v_adm, 'admin');
  return sbc.ok(jsonb_build_object('deleted', v_cnt));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

insert into sbc.migrations(name) values ('099_buddy_clear_history') on conflict do nothing;
notify pgrst, 'reload schema';
