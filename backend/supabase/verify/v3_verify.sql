-- =============================================================================
-- v3_verify.sql — ตรวจสุขภาพฐาน v3 (อ่านอย่างเดียว) · ทุกแถวต้องเป็น ok (ไม่มี _FAIL)
-- PUSH รันไฟล์นี้หลัง migrate ทุกครั้ง
-- =============================================================================
with checks(name, ok) as (values
  ('schema_sbc_exists',      exists(select 1 from pg_namespace where nspname = 'sbc')),
  ('schema_api_exists',      exists(select 1 from pg_namespace where nspname = 'api')),
  ('anon_no_table_access',   not exists(select 1 from information_schema.role_table_grants
                                         where table_schema = 'sbc' and grantee in ('anon','authenticated','PUBLIC'))),
  ('anon_no_sys_functions',  not exists(select 1 from pg_proc p where p.pronamespace = 'api'::regnamespace and p.proname like 'sys\_%'
                                         and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')))),
  ('anon_no_sbc_functions',  not exists(select 1 from pg_proc p where p.pronamespace = 'sbc'::regnamespace
                                         and has_function_privilege('anon', p.oid, 'execute'))),
  ('api_functions_definer',  not exists(select 1 from pg_proc p where p.pronamespace = 'api'::regnamespace and not p.prosecdef)),
  ('api_search_path_fixed',  not exists(select 1 from pg_proc p where p.pronamespace = 'api'::regnamespace
                                         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))),
  ('no_plain_password_col',  not exists(select 1 from information_schema.columns where table_schema = 'sbc'
                                         and column_name ~ '(^password$|temp_password|plain)')),
  ('sessions_hashed',        not exists(select 1 from sbc.sessions where token_hash !~ '^[0-9a-f]{64}$')),
  ('balance_matches_ledger', not exists(select 1 from sbc.point_balances pb
                                         where pb.balance <> coalesce((select sum(delta) from sbc.points_ledger l where l.emp_id = pb.emp_id), 0))),
  ('no_negative_balance',    not exists(select 1 from sbc.point_balances where balance < 0)),
  ('event_codes_labeled',    not exists(select 1 from sbc.event_types where coalesce(label_th,'') = '' or coalesce(label_en,'') = '')),
  ('roles_seeded',           (select count(*) from sbc.roles) >= 6),
  ('dev_has_all_perms',      (select count(*) from sbc.role_perms where role = 'dev') >= 12),
  ('no_drive_ids_in_settings', not exists(select 1 from sbc.settings where value::text ~ '"1[A-Za-z0-9_-]{24,43}"')),
  ('first_password_hashed',  coalesce((select value #>> '{}' from sbc.settings where key = 'auth.first_password_hash') ~ '^\$2[abxy]\$', true)),
  ('chat_tables_private',    not exists(select 1 from information_schema.role_table_grants
                                         where table_schema = 'sbc' and table_name like 'chat%' and grantee in ('anon','authenticated'))),
  ('legendary_ready',        exists (select 1 from sbc.medals where tier = 'legendary') and to_regprocedure('api.profile_cover_set(text,text)') is not null),
  ('community_ready',        to_regprocedure('api.community_feed(text,text,timestamp with time zone,integer)') is not null
                             and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'calendar' and column_name = 'to_feed')),
  ('medals_ready',           to_regprocedure('api.kudos_send(text,text,text)') is not null and (select count(*) from sbc.medals) > 0
                             and not has_table_privilege('anon', 'sbc.kudos', 'select')),
  ('home_feed_ready',        to_regprocedure('api.home_feed(text)') is not null and to_regclass('sbc.features') is not null),
  ('user_detail_ready',      to_regprocedure('api.adm_user_detail(text,text)') is not null
                             and exists (select 1 from sbc.role_perms where perm = 'users.sensitive')),
  ('frames_ready',           to_regprocedure('api.adm_user_set_frame(text,text,integer)') is not null
                             and to_regprocedure('api.adm_user_frame(text,text)') is not null
                             and to_regprocedure('sbc.frame_tier(sbc.employees)') is not null
                             and exists (select 1 from sbc.event_types where code = 'FRAME_SET')),
  ('cooldown_ready',         to_regprocedure('api.adm_cooldown_set(text,integer,text)') is not null
                             and to_regprocedure('api.adm_online(text)') is not null
                             and exists (select 1 from sbc.role_perms where perm = 'system.cooldown' and role = 'dev')),
  ('migrations_recorded',    (select count(*) from sbc.migrations where name ~ '^0[0-9]{2}_') >= 17),
  ('notes_private',          not has_table_privilege('anon', 'sbc.notes', 'select')),
  ('app_name_sbcare',        (select value #>> '{}' from sbc.settings where key = 'app.name') is not null)
)
select name, case when ok then 'ok' else '_FAIL' end as result from checks order by ok, name;
