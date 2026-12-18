-- =====================================================================
-- 071_home_boxes_post_v1.sql — โพสเพจแอดมิน 1 โพสบนสุด (2x6 สูงสุด 12 รูป)
--   + บ็อกข่าว/ภารกิจหน้าแรก (วันต่อวัน: อ่าน/อนุมัติวันนี้ย่อเป็น 1 บรรทัด · วันถัดไปซ่อน)
-- =====================================================================

-- ── 1) อัปเดต api.news_list: คืน read_at และ read_today ──────────────────────────
create or replace function api.news_list(p_token text, p_limit int default 20, p_before_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_today date := sbc.today_th();
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object(
             'id', n.id, 'title', n.title, 'title_en', n.title_en, 'body', n.body, 'body_en', n.body_en,
             'image', sbc.file_url(n.image_file, 1000), 'images', sbc.file_urls(n.images, 1000), 'layout', n.layout,
             'link_url', n.link_url, 'link_preview', n.link_preview, 'read_sec', n.read_sec,
             'points', n.points, 'pinned', n.pinned, 'requires_ack', n.requires_ack, 'publish_at', n.publish_at,
             'read', exists(select 1 from sbc.news_reads r where r.emp_id = v_emp and r.news_id = n.id),
             'read_today', exists(select 1 from sbc.news_reads r where r.emp_id = v_emp and r.news_id = n.id
                                    and (r.at at time zone 'Asia/Bangkok')::date = v_today),
             'author', (select jsonb_build_object('emp_id', e.emp_id, 'name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96))
                          from sbc.employees e where e.emp_id = n.created_by),
             'social', sbc.reaction_summary('news', n.id, v_emp)) x
      from sbc.news n
     where n.status = 'active' and n.publish_at <= now() and (n.expire_at is null or n.expire_at > now())
       and (p_before_id is null or n.id < p_before_id)
     order by n.pinned desc, n.publish_at desc, n.id desc
     limit least(greatest(coalesce(p_limit, 20), 1), 50)) t), '[]'::jsonb)));
end $$;

-- ── 2) อัปเดต api.mission_list: คืน approved_today ───────────────────────────────
create or replace function api.mission_list(p_token text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_dept smallint; v_today date := sbc.today_th();
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select dept_id into v_dept from sbc.employees where emp_id = v_emp;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x order by (x->>'sort_key')) from (
    select jsonb_build_object(
             'id', m.id, 'title', m.title, 'title_en', m.title_en, 'detail', m.detail, 'detail_en', m.detail_en,
             'image', sbc.file_url(m.image_file, 800), 'link_url', m.link_url, 'link_preview', m.link_preview,
             'points', m.points, 'needs_evidence', m.needs_evidence, 'needs_approval', m.needs_approval, 'max_per_user', m.max_per_user,
             'end_at', m.end_at, 'period', m.period, 'resets_at', sbc.mission_period_next(m.period),
             'team', m.dept_id is not null,
             'team_done', case when m.dept_id is not null then (select count(distinct s.emp_id) from sbc.mission_submissions s join sbc.employees e on e.emp_id = s.emp_id
                                 where s.mission_id = m.id and s.status = 'approved' and e.dept_id = m.dept_id and s.created_at >= sbc.mission_period_start(m.period)) end,
             'team_size', case when m.dept_id is not null then (select count(*) from sbc.employees e where e.status = 'active' and e.dept_id = m.dept_id) end,
             'done', (select count(*) from sbc.mission_submissions s where s.mission_id = m.id and s.emp_id = v_emp and s.status = 'approved'
                        and s.created_at >= sbc.mission_period_start(m.period)),
             'pending', (select count(*) from sbc.mission_submissions s where s.mission_id = m.id and s.emp_id = v_emp and s.status = 'pending'
                        and s.created_at >= sbc.mission_period_start(m.period)),
             'approved_today', exists(select 1 from sbc.mission_submissions s where s.mission_id = m.id and s.emp_id = v_emp and s.status = 'approved'
                                        and (coalesce(s.reviewed_at, s.created_at) at time zone 'Asia/Bangkok')::date = v_today),
             'sort_key', to_char(coalesce(m.end_at, 'infinity'::timestamptz), 'YYYYMMDDHH24MI') || lpad(m.id::text, 12, '0')) x
      from sbc.missions m
     where m.status = 'active' and (m.start_at is null or m.start_at <= now()) and (m.end_at is null or m.end_at > now())
       and (m.dept_id is null or m.dept_id = v_dept)) t), '[]'::jsonb)));
end $$;

-- ── 3) อัปเดต api.adm_news_v2_extra: รองรับรูปสูงสุด 12 รูป + layout grid26 (2x6) ─
create or replace function api.adm_news_v2_extra(
  p_token text, p_id bigint, p_images jsonb default null, p_layout text default 'auto',
  p_link_url text default null, p_link_preview jsonb default null, p_read_sec int default 25
) returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_imgs jsonb := '[]'::jsonb; v_lay text := coalesce(nullif(btrim(p_layout), ''), 'auto');
        v_url text := nullif(btrim(coalesce(p_link_url, '')), '');
        v_sec int := least(120, greatest(0, coalesce(p_read_sec, 25)));
begin
  v_emp := sbc.admin_emp(p_token, 'news.manage');
  if v_lay not in ('auto', 'single', 'grid2', 'grid3', 'grid4', 'grid44', 'grid26', 'hero', 'mosaic') then return sbc.err('E_INVALID'); end if;
  if v_url is not null and v_url !~ '^https?://' then return sbc.err('E_INVALID'); end if;
  if p_images is not null and jsonb_typeof(p_images) = 'array' then
    select coalesce(jsonb_agg(x), '[]'::jsonb) into v_imgs
      from (select btrim(e) x from jsonb_array_elements_text(p_images) e where btrim(e) <> '' limit 12) q;
  end if;
  update sbc.news
     set images = v_imgs, layout = v_lay, link_url = v_url,
         link_preview = case when v_url is null then null else p_link_preview end,
         read_sec = v_sec, updated_at = now()
   where id = p_id;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── 4) กันโพสปักหมุดแอดมินไปขึ้นซ้ำในฟีดด้านล่าง (เพราะแสดง 1 โพสบนสุดใต้โน้ตแล้ว) ───
create or replace function sbc.feed_pinned(p_emp text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select '[]'::jsonb;
$$;

insert into sbc.migrations(name) values ('071_home_boxes_post_v1') on conflict do nothing;
notify pgrst, 'reload schema';
