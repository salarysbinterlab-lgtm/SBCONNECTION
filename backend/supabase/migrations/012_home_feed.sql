-- =============================================================================
-- 012_home_feed.sql — เฟส A: หน้าแรกแบบ Workvivo
--   · แบนเนอร์ใหญ่ (home.hero) — แก้ได้เฉพาะแอดมินสิทธิ์ home.manage แล้วทุกคนเห็นตาม
--   · การ์ดเด่น (sbc.features) — รูปจาก: อัปโหลด / เจนด้วย Gemini (ผ่าน Apps Script) / ไม่ใช้รูป = ลายเริ่มต้นของแอป
--     รูปเก็บใน Drive (img_ui) · ฐานเก็บแค่ file id
--   · รีแอคชัน + คอมเมนต์ บนข่าว (ทุกครั้ง log → Sheet)
-- รันซ้ำได้
-- =============================================================================

-- ── สิทธิ์ใหม่: จัดการหน้าแรก (แบนเนอร์ + การ์ดเด่น) ───────────────────────────────
insert into sbc.role_perms(role, perm) values ('admin', 'home.manage'), ('dev', 'home.manage')
on conflict do nothing;

-- ── แบนเนอร์ ────────────────────────────────────────────────────────────────────
-- {nick} = ชื่อเล่น/ชื่อของคนที่เปิดดู · theme: brand | navy | cream | image · art: ลายเริ่มต้นเมื่อไม่มีรูป
insert into sbc.settings(key, value, description, is_public) values
  ('home.hero', jsonb_build_object(
      'title_th', 'สวัสดี {nick}!', 'title_en', 'Hey {nick}!',
      'sub_th', 'เหนื่อยไหม พักผ่อนบ้างนะ', 'sub_en', 'Take care of yourself today',
      'theme', 'brand', 'art', 'bunny', 'image_file', null),
   'แบนเนอร์หน้าแรก (แก้จากหน้าแอดมิน > หน้าแรก)', true)
on conflict (key) do nothing;
-- ค่าเริ่มต้นเดิม (ลายขวด) → ภาพน้องกระต่าย เฉพาะถ้าแอดมินยังไม่เคยแก้
update sbc.settings set value = jsonb_set(value, '{art}', '"bunny"')
 where key = 'home.hero' and value->>'art' = 'flask' and value->>'theme' = 'brand'
   and value->>'title_th' = 'สวัสดี {nick}!' and coalesce(value->>'image_file', '') = '';

-- ── การ์ดเด่น ───────────────────────────────────────────────────────────────────
create table if not exists sbc.features (
  id          bigserial primary key,
  title_th    text not null check (char_length(title_th) between 1 and 80),
  title_en    text check (char_length(title_en) <= 80),
  sub_th      text check (char_length(sub_th) <= 140),
  sub_en      text check (char_length(sub_en) <= 140),
  cta_th      text check (char_length(cta_th) <= 24),
  cta_en      text check (char_length(cta_en) <= 24),
  link_kind   text not null default 'none' check (link_kind in ('none', 'mission', 'news', 'reward', 'page', 'url')),
  link_ref    text check (char_length(link_ref) <= 300),
  image_file  text,
  image_source text not null default 'none' check (image_source in ('none', 'upload', 'ai')),
  art         text not null default 'waves' check (art ~ '^[a-z][a-z0-9-]{1,23}$'),
  sort        int not null default 0,
  status      text not null default 'active' check (status in ('active', 'archived')),
  start_at    timestamptz,
  end_at      timestamptz,
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- art = ลาย SVG หรือภาพในแอป (img/ui) · รูปแบบชื่อ a-z0-9- (ตรวจรายการจริงที่หน้าเว็บ)
alter table sbc.features drop constraint if exists features_art_check;
alter table sbc.features add constraint features_art_check check (art ~ '^[a-z][a-z0-9-]{1,23}$');
create index if not exists features_live_idx on sbc.features (status, sort, id);

-- ── รีแอคชัน / คอมเมนต์ ─────────────────────────────────────────────────────────
create table if not exists sbc.reactions (
  target_type text not null check (target_type in ('news')),
  target_id   bigint not null,
  emp_id      text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  kind        text not null check (kind in ('like', 'love', 'haha', 'wow', 'clap', 'fire')),
  at          timestamptz not null default now(),
  primary key (target_type, target_id, emp_id)
);
create index if not exists reactions_target_idx on sbc.reactions (target_type, target_id);

create table if not exists sbc.comments (
  id          bigserial primary key,
  target_type text not null check (target_type in ('news')),
  target_id   bigint not null,
  emp_id      text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  body        text not null check (char_length(body) between 1 and 500),
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  deleted_by  text
);
create index if not exists comments_target_idx on sbc.comments (target_type, target_id, id) where deleted_at is null;

insert into sbc.event_types(code, category, label_th, label_en, to_sheet) values
  ('REACT',           'content', 'กดรีแอคชัน',          'Reaction',          true),
  ('COMMENT_ADD',     'content', 'แสดงความคิดเห็น',     'Comment added',     true),
  ('COMMENT_DELETE',  'content', 'ลบความคิดเห็น',       'Comment deleted',   true),
  ('FEATURE_SAVE',    'admin',   'บันทึกการ์ดหน้าแรก',   'Home card saved',   true),
  ('FEATURE_ARCHIVE', 'admin',   'เก็บการ์ดหน้าแรก',     'Home card archived', true),
  ('HERO_SET',        'admin',   'แก้แบนเนอร์หน้าแรก',   'Home banner changed', true),
  ('AI_IMAGE',        'admin',   'สร้างภาพด้วย AI',      'AI image generated', true)
on conflict (code) do nothing;

insert into sbc.messages(code, th, en) values
  ('E_TOO_FAST', 'ส่งถี่เกินไป รอสักครู่แล้วลองใหม่', 'Too fast, please wait a moment')
on conflict (code) do update set th = excluded.th, en = excluded.en;

-- ── ตัวช่วย ─────────────────────────────────────────────────────────────────────
create or replace function sbc.reaction_summary(p_type text, p_id bigint, p_emp text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object(
    'counts', coalesce((select jsonb_object_agg(kind, n) from (
                select kind, count(*) n from sbc.reactions where target_type = p_type and target_id = p_id group by kind) c), '{}'::jsonb),
    'total', (select count(*) from sbc.reactions where target_type = p_type and target_id = p_id),
    'mine', (select kind from sbc.reactions where target_type = p_type and target_id = p_id and emp_id = p_emp),
    'comments', (select count(*) from sbc.comments where target_type = p_type and target_id = p_id and deleted_at is null));
$$;

create or replace function sbc.hero_json()
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select h || jsonb_build_object('image', sbc.file_url(h->>'image_file', 1600))
    from (select coalesce(sbc.setting('home.hero'), '{}'::jsonb) h) s;
$$;

create or replace function sbc.feature_json(f sbc.features, p_emp text)
returns jsonb language sql stable set search_path = pg_catalog, sbc as $$
  select jsonb_build_object('id', f.id, 'title_th', f.title_th, 'title_en', f.title_en, 'sub_th', f.sub_th, 'sub_en', f.sub_en,
           'cta_th', f.cta_th, 'cta_en', f.cta_en, 'link_kind', f.link_kind, 'link_ref', f.link_ref,
           'image', sbc.file_url(f.image_file, 1200), 'image_file', f.image_file, 'image_source', f.image_source, 'art', f.art,
           'sort', f.sort, 'status', f.status, 'start_at', f.start_at, 'end_at', f.end_at,
           -- ความคืบหน้าของคนที่ดู (เฉพาะการ์ดที่ผูกภารกิจ): ทำแล้ว / ทำได้สูงสุด
           'progress', case when f.link_kind = 'mission' and f.link_ref ~ '^\d+$' then (
              select jsonb_build_object('done', (select count(*) from sbc.mission_submissions s
                                                  where s.mission_id = m.id and s.emp_id = p_emp and s.status <> 'rejected'),
                                        'max', m.max_per_user, 'points', m.points)
                from sbc.missions m where m.id = f.link_ref::bigint) end);
$$;

-- ── พนักงาน: แบนเนอร์ + การ์ดเด่น ───────────────────────────────────────────────
create or replace function api.home_feed(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object(
    'hero', sbc.hero_json(),
    'features', coalesce((select jsonb_agg(sbc.feature_json(f, v_emp) order by f.sort, f.id desc)
                            from sbc.features f
                           where f.status = 'active' and (f.start_at is null or f.start_at <= now())
                             and (f.end_at is null or f.end_at > now())), '[]'::jsonb)));
end $$;

-- ── ข่าว: เพิ่มรีแอคชัน + จำนวนคอมเมนต์ ─────────────────────────────────────────
create or replace function api.news_list(p_token text, p_limit int default 20, p_before_id bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', n.id, 'title', n.title, 'title_en', n.title_en, 'body', n.body, 'body_en', n.body_en,
             'image', sbc.file_url(n.image_file, 1200), 'points', n.points, 'pinned', n.pinned, 'publish_at', n.publish_at,
             'read', exists(select 1 from sbc.news_reads r where r.emp_id = v_emp and r.news_id = n.id),
             'author', (select jsonb_build_object('name', sbc.display_name(e), 'avatar', sbc.file_url(e.avatar_file, 96))
                          from sbc.employees e where e.emp_id = n.created_by),
             'social', sbc.reaction_summary('news', n.id, v_emp)) x
      from sbc.news n
     where n.status = 'active' and n.publish_at <= now() and (n.expire_at is null or n.expire_at > now())
       and (p_before_id is null or n.id < p_before_id)
     order by n.pinned desc, n.publish_at desc, n.id desc
     limit least(greatest(coalesce(p_limit, 20), 1), 50)) t), '[]'::jsonb)));
end $$;

create or replace function sbc.target_ok(p_type text, p_id bigint)
returns boolean language sql stable set search_path = pg_catalog, sbc as $$
  select case p_type when 'news' then exists (select 1 from sbc.news where id = p_id and status = 'active' and publish_at <= now())
              else false end;
$$;

-- กด / เปลี่ยน / เอาออก (p_kind ว่าง = เอาออก)
create or replace function api.react(p_token text, p_type text, p_id bigint, p_kind text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_kind text := nullif(btrim(coalesce(p_kind, '')), '');
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.target_ok(p_type, p_id) then return sbc.err('E_NOT_FOUND'); end if;
  if v_kind is not null and v_kind not in ('like', 'love', 'haha', 'wow', 'clap', 'fire') then return sbc.err('E_INVALID'); end if;
  if v_kind is null then
    delete from sbc.reactions where target_type = p_type and target_id = p_id and emp_id = v_emp;
  else
    insert into sbc.reactions(target_type, target_id, emp_id, kind) values (p_type, p_id, v_emp, v_kind)
    on conflict (target_type, target_id, emp_id) do update set kind = excluded.kind, at = now();
  end if;
  perform sbc.log_event(v_emp, 'REACT', p_type, p_id::text, null, jsonb_build_object('kind', v_kind));
  return sbc.ok(sbc.reaction_summary(p_type, p_id, v_emp));
end $$;

create or replace function api.comments(p_token text, p_type text, p_id bigint, p_limit int default 50)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_mod boolean;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.target_ok(p_type, p_id) then return sbc.err('E_NOT_FOUND'); end if;
  v_mod := sbc.has_perm(v_emp, 'news.manage');
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x order by (x->>'id')::bigint) from (
    select jsonb_build_object('id', c.id, 'body', c.body, 'at', c.created_at, 'emp_id', e.emp_id, 'name', sbc.display_name(e),
             'avatar', sbc.file_url(e.avatar_file, 96), 'mine', c.emp_id = v_emp, 'can_delete', c.emp_id = v_emp or v_mod) x
      from sbc.comments c join sbc.employees e on e.emp_id = c.emp_id
     where c.target_type = p_type and c.target_id = p_id and c.deleted_at is null
     order by c.id desc limit least(greatest(coalesce(p_limit, 50), 1), 200)) t), '[]'::jsonb)));
end $$;

create or replace function api.comment_add(p_token text, p_type text, p_id bigint, p_body text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_body text := btrim(coalesce(p_body, '')); v_id bigint;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  if not sbc.target_ok(p_type, p_id) then return sbc.err('E_NOT_FOUND'); end if;
  if char_length(v_body) not between 1 and 500 then return sbc.err('E_INVALID'); end if;
  if (select count(*) from sbc.comments where emp_id = v_emp and created_at > now() - interval '1 minute') >= 6 then
    return sbc.err('E_TOO_FAST');
  end if;
  insert into sbc.comments(target_type, target_id, emp_id, body) values (p_type, p_id, v_emp, v_body) returning id into v_id;
  perform sbc.log_event(v_emp, 'COMMENT_ADD', p_type, p_id::text, null, jsonb_build_object('comment_id', v_id, 'body', left(v_body, 200)));
  return sbc.ok(jsonb_build_object('id', v_id, 'social', sbc.reaction_summary(p_type, p_id, v_emp)));
end $$;

create or replace function api.comment_delete(p_token text, p_comment_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; c sbc.comments%rowtype;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select * into c from sbc.comments where id = p_comment_id and deleted_at is null;
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  if c.emp_id <> v_emp and not sbc.has_perm(v_emp, 'news.manage') then return sbc.err('E_FORBIDDEN'); end if;
  update sbc.comments set deleted_at = now(), deleted_by = v_emp where id = c.id;
  perform sbc.log_event(c.emp_id, 'COMMENT_DELETE', c.target_type, c.target_id::text, null,
                        jsonb_build_object('comment_id', c.id, 'body', left(c.body, 200)), v_emp,
                        case when c.emp_id = v_emp then 'app' else 'admin' end);
  return sbc.ok(sbc.reaction_summary(c.target_type, c.target_id, v_emp));
end $$;

-- ── แอดมิน: แบนเนอร์ ─────────────────────────────────────────────────────────────
create or replace function api.adm_hero_set(p_token text, p_value jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_old jsonb; v_new jsonb;
begin
  v_emp := sbc.admin_emp(p_token, 'home.manage');
  if jsonb_typeof(p_value) <> 'object' then return sbc.err('E_INVALID'); end if;
  v_new := jsonb_build_object(
    'title_th', left(btrim(coalesce(p_value->>'title_th', '')), 40),
    'title_en', left(btrim(coalesce(p_value->>'title_en', '')), 40),
    'sub_th',   left(btrim(coalesce(p_value->>'sub_th', '')), 90),
    'sub_en',   left(btrim(coalesce(p_value->>'sub_en', '')), 90),
    'theme',    case when p_value->>'theme' in ('brand', 'navy', 'cream', 'image') then p_value->>'theme' else 'brand' end,
    'art',      case when coalesce(p_value->>'art', '') ~ '^[a-z][a-z0-9-]{1,23}$' then p_value->>'art' else 'bunny' end,
    'image_file', case when coalesce(p_value->>'image_file', '') ~ '^[A-Za-z0-9_-]{20,80}$' then p_value->>'image_file' end);
  if v_new->>'title_th' = '' then return sbc.err('E_INVALID'); end if;
  select value into v_old from sbc.settings where key = 'home.hero';
  insert into sbc.settings(key, value, description, is_public) values ('home.hero', v_new, 'แบนเนอร์หน้าแรก', true)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  perform sbc.log_event(null, 'HERO_SET', 'setting', 'home.hero', null, jsonb_build_object('before', v_old, 'after', v_new), v_emp, 'admin');
  return sbc.ok(sbc.hero_json());
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── แอดมิน: การ์ดเด่น ────────────────────────────────────────────────────────────
create or replace function api.adm_features(p_token text, p_status text default 'active')
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'home.manage');
  return sbc.ok(jsonb_build_object('hero', sbc.hero_json(), 'items', coalesce((select jsonb_agg(sbc.feature_json(f, v_emp) order by f.sort, f.id desc)
    from sbc.features f where p_status is null or f.status = p_status), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

create or replace function api.adm_feature_save(p_token text, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text; v_id bigint := nullif(p_data->>'id', '')::bigint; v_img text; v_src text; f sbc.features%rowtype;
begin
  v_emp := sbc.admin_emp(p_token, 'home.manage');
  if coalesce(btrim(p_data->>'title_th'), '') = '' then return sbc.err('E_INVALID'); end if;
  v_img := case when coalesce(p_data->>'image_file', '') ~ '^[A-Za-z0-9_-]{20,80}$' then p_data->>'image_file' end;
  v_src := case when v_img is null then 'none' when p_data->>'image_source' in ('upload', 'ai') then p_data->>'image_source' else 'upload' end;
  if coalesce(p_data->>'link_kind', 'none') = 'url' and coalesce(p_data->>'link_ref', '') !~ '^https://' then return sbc.err('E_INVALID'); end if;
  if v_id is null then
    insert into sbc.features(title_th, created_by) values (btrim(p_data->>'title_th'), v_emp) returning id into v_id;
  elsif not exists (select 1 from sbc.features where id = v_id) then
    return sbc.err('E_NOT_FOUND');
  end if;
  update sbc.features set
    title_th = left(btrim(p_data->>'title_th'), 80),
    title_en = left(nullif(btrim(p_data->>'title_en'), ''), 80),
    sub_th = left(nullif(btrim(p_data->>'sub_th'), ''), 140),
    sub_en = left(nullif(btrim(p_data->>'sub_en'), ''), 140),
    cta_th = left(nullif(btrim(p_data->>'cta_th'), ''), 24),
    cta_en = left(nullif(btrim(p_data->>'cta_en'), ''), 24),
    link_kind = case when p_data->>'link_kind' in ('none', 'mission', 'news', 'reward', 'page', 'url') then p_data->>'link_kind' else 'none' end,
    link_ref = left(nullif(btrim(p_data->>'link_ref'), ''), 300),
    image_file = v_img, image_source = v_src,
    art = case when coalesce(p_data->>'art', '') ~ '^[a-z][a-z0-9-]{1,23}$' then p_data->>'art' else 'waves' end,
    sort = coalesce(nullif(p_data->>'sort', '')::int, 0),
    status = case when p_data->>'status' = 'archived' then 'archived' else 'active' end,
    start_at = nullif(p_data->>'start_at', '')::timestamptz,
    end_at = nullif(p_data->>'end_at', '')::timestamptz,
    updated_at = now()
  where id = v_id returning * into f;
  perform sbc.log_event(null, 'FEATURE_SAVE', 'feature', v_id::text, null, jsonb_build_object('title', f.title_th, 'image_source', v_src), v_emp, 'admin');
  return sbc.ok(sbc.feature_json(f, v_emp));
exception
  when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
  when invalid_datetime_format or invalid_text_representation or datetime_field_overflow then return sbc.err('E_INVALID');
end $$;

create or replace function api.adm_feature_archive(p_token text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'home.manage');
  update sbc.features set status = 'archived', updated_at = now() where id = p_id and status = 'active';
  if not found then return sbc.err('E_NOT_FOUND'); end if;
  perform sbc.log_event(null, 'FEATURE_ARCHIVE', 'feature', p_id::text, null, '{}'::jsonb, v_emp, 'admin');
  return sbc.ok();
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── แอดมิน: คอมเมนต์ล่าสุด (ดูแล/ลบ) ─────────────────────────────────────────────
create or replace function api.adm_comments(p_token text, p_limit int default 100)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare v_emp text;
begin
  v_emp := sbc.admin_emp(p_token, 'news.manage');
  return sbc.ok(jsonb_build_object('items', coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', c.id, 'body', c.body, 'at', c.created_at, 'emp_id', e.emp_id, 'name', sbc.display_name(e),
             'target_type', c.target_type, 'target_id', c.target_id,
             'target_title', (select n.title from sbc.news n where c.target_type = 'news' and n.id = c.target_id)) x
      from sbc.comments c join sbc.employees e on e.emp_id = c.emp_id
     where c.deleted_at is null order by c.id desc limit least(greatest(coalesce(p_limit, 100), 1), 500)) t), '[]'::jsonb)));
exception when raise_exception then return sbc.err(sbc.code_of(sqlerrm));
end $$;

-- ── ระบบ: Apps Script บันทึกการเจนภาพ AI (ตรวจสิทธิ์ด้วย api.sys_session เดิมก่อนเรียก) ──
create or replace function api.sys_ai_image_log(p_emp text, p_file_id text, p_prompt text, p_model text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
begin
  perform sbc.log_event(null, 'AI_IMAGE', 'file', p_file_id, null,
                        jsonb_build_object('prompt', left(coalesce(p_prompt, ''), 500), 'model', p_model), p_emp, 'admin');
  return sbc.ok();
end $$;

insert into sbc.migrations(name) values ('012_home_feed') on conflict do nothing;
