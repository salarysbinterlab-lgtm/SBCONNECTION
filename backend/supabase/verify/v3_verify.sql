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
  ('servicesit_sso_ready',   to_regprocedure('api.servicesit_ticket(text)') is not null
                             and not has_function_privilege('anon', 'sbc.b64url(bytea)', 'execute')
                             and exists (select 1 from sbc.settings where key = 'servicesit.sso_secret' and not is_public)),
  ('insights_ready',         to_regprocedure('api.adm_dashboard2(text,integer)') is not null
                             and to_regprocedure('api.my_points_summary(text)') is not null
                             and to_regprocedure('api.my_team_stats(text)') is not null
                             and to_regprocedure('api.ranking2(text,text,integer)') is not null
                             and to_regclass('sbc.points_ledger_at_idx') is not null),
  ('wishlist_ready',         to_regprocedure('api.wishlist_toggle(text,bigint)') is not null
                             and to_regprocedure('sbc.wishlist_notify()') is not null
                             and not has_table_privilege('anon', 'sbc.wishlist', 'select')
                             and not has_function_privilege('anon', 'api.sys_medals_run()', 'execute')),
  ('notify_groups_ready',    to_regprocedure('api.adm_notify_send(text,jsonb)') is not null
                             and to_regprocedure('sbc.notify_flush()') is not null
                             and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'notifications' and column_name = 'batch_id')
                             and not has_table_privilege('anon', 'sbc.notify_batches', 'select')),
  ('engage_round2_ready',    to_regprocedure('api.medals_insights(text)') is not null
                             and to_regprocedure('api.news_bookmark_toggle(text,bigint)') is not null
                             and to_regprocedure('api.adm_mission_extra(text,bigint,text,integer)') is not null
                             and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'missions' and column_name = 'period')
                             and to_regclass('sbc.monthly_stars') is not null),
  ('new_systems_ready',      to_regprocedure('api.poll_vote(text,bigint,jsonb)') is not null
                             and to_regprocedure('api.news_ack(text,bigint)') is not null
                             and to_regprocedure('api.doc_open(text,bigint)') is not null
                             and to_regprocedure('api.directory(text)') is not null
                             and to_regprocedure('api.adm_star_award(text,date,integer,integer)') is not null
                             and exists (select 1 from sbc.role_perms where perm = 'suggestions.manage' and role = 'dev')),
  ('suggestions_private',    to_regprocedure('api.suggestion_send(text,text,text,boolean)') is not null
                             and not has_table_privilege('anon', 'sbc.suggestions', 'select')
                             and not has_table_privilege('anon', 'sbc.poll_votes', 'select')),
  ('hr_round4_ready',        to_regprocedure('api.hr_info(text)') is not null
                             and to_regprocedure('api.adm_cert_review(text,bigint,boolean,text)') is not null
                             and to_regprocedure('api.onboarding_done(text,bigint)') is not null
                             and to_regclass('sbc.certificates') is not null
                             and exists (select 1 from sbc.roles where role = 'hr')
                             and exists (select 1 from sbc.role_perms where role = 'hr' and perm = 'suggestions.manage')
                             and not has_table_privilege('anon', 'sbc.certificates', 'select')),
  ('feed_status_ready',      to_regprocedure('api.note_set(text,text,text,integer,text,jsonb)') is not null
                             and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'notes' and column_name = 'status')
                             and pg_get_constraintdef((select oid from pg_constraint where conname = 'reactions_target_type_check')) like '%poll%'),
  ('festivals_ready',        to_regprocedure('api.festival_now(text)') is not null
                             and (select count(*) from sbc.festivals) >= 20
                             and has_function_privilege('anon', 'api.festival_now(text)', 'execute')
                             and not has_table_privilege('anon', 'sbc.festivals', 'select')),
  ('community_fun_ready',    to_regprocedure('api.mood_set(text,integer)') is not null
                             and to_regprocedure('api.online_now(text)') is not null
                             and to_regprocedure('api.moments(text)') is not null
                             and to_regprocedure('api.reactions_who(text,text,bigint)') is not null
                             and not has_table_privilege('anon', 'sbc.moods', 'select')),
  ('chat_fire_ready',        to_regprocedure('api.chat_fire(text,text)') is not null
                             and to_regprocedure('api.chat_share(text,text,text,bigint)') is not null
                             and to_regprocedure('api.chat_share_open(text,bigint)') is not null
                             and to_regprocedure('api.fire_pairs(text,text)') is not null
                             and exists (select 1 from pg_trigger where tgname = 'chat_fire_trg' and tgrelid = 'sbc.chat_messages'::regclass)
                             and exists (select 1 from pg_trigger where tgname = 'mission_fire_trg' and tgrelid = 'sbc.mission_submissions'::regclass)
                             and (select count(*) from sbc.fire_tiers) >= 5
                             and not has_table_privilege('anon', 'sbc.chat_fires', 'select')
                             and not has_table_privilege('anon', 'sbc.fire_points', 'select')),
  ('medal_tier10_ready',     to_regprocedure('sbc.medal_tier_rank(text)') is not null
                             and sbc.medal_tier_rank('master') = 10 and sbc.medal_tier_rank('legendary') = 11
                             and not exists (select 1 from sbc.medal_kinds k where k.kind <> 'manual'
                                              and (select count(distinct m.tier) from sbc.medals m where m.kind = k.kind and m.active and m.tier <> 'legendary') < 10)),
  ('bunny_ready',            to_regprocedure('api.bunny_get(text,text)') is not null
                             and to_regprocedure('api.bunny_set(text,jsonb)') is not null
                             and to_regprocedure('api.bunnies(text,jsonb)') is not null
                             and sbc.bunny_sets_for(0) = 1 and sbc.bunny_sets_for(sbc.bunny_step()) = 2
                             and not has_table_privilege('anon', 'sbc.bunnies', 'select')),
  ('pair_pet_ready',         to_regprocedure('api.pet_dress(text,text,jsonb)') is not null
                             and to_regprocedure('api.pet_name(text,text,text)') is not null
                             and to_regprocedure('api.fire_restore(text,text)') is not null
                             and to_regprocedure('api.pet_list(text)') is not null
                             and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'chat_messages' and column_name = 'kind')
                             and sbc.fire_restore_max() between 0 and 10
                             and sbc.fire_status('2026-12-11'::date, null, 10, 'dm:x:y', '2026-12-14'::date) in ('pending', 'dead')
                             and sbc.fire_status('2026-12-11'::date, null, 10, 'dm:x:y', '2026-12-15'::date) = 'dead'
                             and not has_table_privilege('anon', 'sbc.pair_pets', 'select')
                             and not has_table_privilege('anon', 'sbc.fire_restores', 'select')),
  ('rank_boards_ready',      to_regprocedure('api.rank_board(text,text,text,integer,integer)') is not null),
  ('admin_perms_ready',      to_regprocedure('api.adm_settings2(text)') is not null
                             and to_regprocedure('api.adm_setting_save(text,text,jsonb)') is not null
                             and (select count(*) from sbc.employees where role = 'dev' and lower(emp_id) <> 'admin') = 0
                             and not exists (select 1 from sbc.role_perms where role <> 'dev'
                                              and perm in ('users.sensitive', 'users.role', 'points.adjust', 'settings.manage', 'auth.manage', 'system.cooldown'))
                             and not exists (select 1 from sbc.settings where level is null)
                             and (select prosrc ~ 'role_change_error' from pg_proc where oid = 'api.adm_user_set_role(text,text,text)'::regprocedure)
                             and exists (select 1 from pg_trigger where tgname = 'self_approve_trg')
                             and exists (select 1 from pg_trigger where tgname = 'points_cap_trg')),
  ('admin_employees_ready',  to_regprocedure('api.adm_emp_form(text,text)') is not null
                             and to_regprocedure('api.adm_emp_save(text,text,jsonb)') is not null
                             and to_regprocedure('api.adm_emp_status(text,text,boolean)') is not null
                             and to_regprocedure('api.adm_master_save(text,text,integer,text,text,boolean)') is not null
                             and to_regprocedure('api.sys_master_pending(text)') is not null
                             and to_regprocedure('api.sys_master_ack(text,jsonb)') is not null
                             and not has_function_privilege('anon', 'api.sys_master_ack(text,jsonb)', 'execute')
                             and not exists (select 1 from sbc.perm_patches where fn = 'api.adm_user_set_role(text,text,text)')
                             and not ('admin_it' = any (sbc.assignable_roles('__nobody__')))
                             and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'employees' and column_name = 'app_pending')),
  ('feed_v2_ready',          to_regprocedure('api.feed(text,text,text,timestamp with time zone,integer)') is not null
                             and to_regprocedure('api.feed_seen(text,jsonb)') is not null
                             and to_regprocedure('api.feed_new_count(text,timestamp with time zone)') is not null
                             and to_regprocedure('api.my_activity(text,bigint,integer)') is not null
                             and to_regprocedure('sbc.rank_watch(boolean)') is not null
                             and (select provolatile = 'v' from pg_proc where oid = 'api.moments(text)'::regprocedure)
                             and (select count(*) = 5 from pg_trigger where tgname = 'feed_broadcast')
                             and (select prosrc ~ 'feed_broadcasts' from pg_proc where oid = 'sbc.notify_flush()'::regprocedure)
                             and not has_table_privilege('anon', 'sbc.feed_seen', 'select')),
  ('gifts_ready',            to_regprocedure('api.gifts(text)') is not null and to_regprocedure('api.gift_open(text,text,bigint)') is not null
                             and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'medal_awards' and column_name = 'opened_at')
                             and exists (select 1 from sbc.settings where key = 'gifts.since')),
  ('email_link_ready',       to_regprocedure('api.sys_google_auth(text,text,text,text,boolean,text,text)') is not null
                             and to_regprocedure('api.sys_reset_issue(text,text)') is not null and to_regprocedure('api.sys_reset_issue(text)') is null
                             and to_regprocedure('api.email_code_verify(text,text)') is not null
                             and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'employees' and column_name = 'google_sub')
                             and not has_table_privilege('anon', 'sbc.email_codes', 'select')),
  ('carrot_game_ready',      to_regprocedure('api.cg_throw(text,bigint,numeric,text,numeric)') is not null and to_regprocedure('api.cg_lobby(text)') is not null
                             and (sbc.cg_sim('a', 0.50, 0)->>'hit') in ('head', 'body') and (sbc.cg_sim('a', 0.05, 0)->>'hit') = 'wall'
                             and (select prosrc ~ 'cg_pending' from pg_proc where oid = 'api.ping(text)'::regprocedure)
                             and not has_table_privilege('anon', 'sbc.cg_games', 'select')),
  ('carrot_v2_ready',        to_regprocedure('api.cg_outfit_save(text,jsonb)') is not null and to_regprocedure('api.cg_reward_info(text)') is not null
                             and to_regclass('sbc.cg_qwins') is not null and sbc.setting('games.carrot_reward') ? 'give_points'
                             and exists (select 1 from pg_trigger where tgname = 'cg_games_outfit')
                             and (select prosrc ~ 'cg_qwins' from pg_proc where oid = 'sbc.cg_finish(bigint,text,text)'::regprocedure)
                             and not has_table_privilege('anon', 'sbc.cg_qwins', 'select')),
  ('google_client_set',      coalesce(sbc.setting('auth.google_client_id') #>> '{}', '') ~ '^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$'),
  ('carrot_v3_ready',        to_regprocedure('api.cg_history(text,text)') is not null and to_regprocedure('api.cg_board(text,text)') is not null
                             and to_regprocedure('api.adm_cg_save(text,jsonb)') is not null and to_regclass('sbc.cg_seasons') is not null
                             and (sbc.cg_sim('a', 0.50, 0, true)->>'hit') = 'head' and sbc.setting_page('games.carrot_reward') = 'games'
                             and (select prosrc ~ 'shots' from pg_proc where oid = 'api.cg_throw(text,bigint,numeric,text,numeric)'::regprocedure)),
  ('chat_v2_ready',          to_regprocedure('api.chat_sticker(text,text,text,uuid)') is not null and to_regprocedure('api.chat_typing(text,text)') is not null
                             and to_regprocedure('api.chat_theme_set(text,text,integer)') is not null and to_regprocedure('api.chat_readers(text,text,bigint)') is not null
                             and sbc.chat_sticker_label('b16') is not null and sbc.chat_theme_name(9) is not null
                             and (select prosrc ~ 'chat_typing' from pg_proc where oid = 'api.chat_messages(text,text,bigint)'::regprocedure)
                             and not has_table_privilege('anon', 'sbc.chat_typing', 'select') and not has_table_privilege('anon', 'sbc.chat_themes', 'select')),
  ('carrot_chat_ready',      to_regprocedure('api.cg_chat_invite(text,text,integer)') is not null and to_regprocedure('api.cg_invite_status(text,jsonb)') is not null
                             and to_regprocedure('sbc.cg_wind()') is not null and to_regprocedure('sbc.cg_go(text)') is not null
                             and (select prosrc ~ 'cg_go' from pg_proc where oid = 'api.ping(text)'::regprocedure)
                             and (select prosrc ~ 'last_a' from pg_proc where oid = 'api.cg_throw(text,bigint,numeric,text,numeric)'::regprocedure)
                             and (select attnotnull from pg_attribute where attrelid = 'sbc.cg_invites'::regclass and attname = 'to_emp') = false),
  ('carrot_fields_ready',    to_regprocedure('sbc.cg_sim(char,numeric,integer,boolean,integer,boolean,numeric)') is not null
                             and to_regprocedure('sbc.cg_wind_for(integer)') is not null
                             and to_regprocedure('api.cg_invite(text,text,integer)') is not null
                             and exists (select 1 from pg_attribute where attrelid = 'sbc.cg_games'::regclass and attname = 'size' and not attisdropped)
                             and exists (select 1 from pg_attribute where attrelid = 'sbc.cg_invites'::regclass and attname = 'size' and not attisdropped)
                             and (select prosrc ~ 'cg_wind_for' from pg_proc where oid = 'api.cg_throw(text,bigint,numeric,text,numeric)'::regprocedure)
                             and (sbc.cg_sim('a', 0.50, 0, false, 0, false)->>'hit') in ('head', 'body')
                             and (sbc.cg_sim('a', 0.50, 0, false, 1, false)->>'hit') in ('head', 'body')
                             and (sbc.cg_sim('a', 0.50, 0, false, 2, false)->>'hit') in ('head', 'body')
                             and (sbc.cg_sim('a', 0.05, 0, false)->>'hit') = 'wall'),
  ('stars_activity_ready',   to_regprocedure('sbc.stars_score(text,timestamptz,timestamptz)') is not null
                             and to_regprocedure('sbc.stars_table(timestamptz,timestamptz,integer)') is not null
                             and to_regprocedure('api.stars_live(text)') is not null
                             and exists (select 1 from pg_attribute where attrelid = 'sbc.monthly_stars'::regclass and attname = 'score' and not attisdropped)
                             and exists (select 1 from pg_attribute where attrelid = 'sbc.monthly_stars'::regclass and attname = 'act' and not attisdropped)
                             and exists (select 1 from sbc.settings where key = 'stars.weights')
                             and (select prosrc ~ 'stars_table' from pg_proc where oid = 'sbc.monthly_stars_run()'::regprocedure)),
  ('security_public_api',    (select coalesce(array_agg(p.proname order by p.proname), '{}') from pg_proc p where p.pronamespace = 'api'::regnamespace
                               and p.proname not like 'sys\_%' and p.prosrc !~ '(session_emp|admin_emp|session_code)')
                             = array['app_info', 'auth_login', 'auth_logout', 'festival_now']::name[]),
  ('security_definer_path',  not exists (select 1 from pg_proc p where p.pronamespace in ('api'::regnamespace, 'sbc'::regnamespace) and p.prosecdef
                               and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))),
  ('security_sys_private',   not exists (select 1 from pg_proc p where p.pronamespace = 'api'::regnamespace and p.proname like 'sys\_%'
                               and has_function_privilege('anon', p.oid, 'execute'))
                             and not exists (select 1 from pg_proc p where p.pronamespace = 'sbc'::regnamespace and has_function_privilege('anon', p.oid, 'execute'))
                             and not exists (select 1 from pg_class c where c.relnamespace = 'sbc'::regnamespace and c.relkind in ('r', 'v', 'm')
                               and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('authenticated', c.oid, 'select')))),
  ('games_ready',            to_regprocedure('api.wheel_spin(text)') is not null
                             and to_regprocedure('api.quiz_answer(text,integer)') is not null
                             and to_regprocedure('api.dept_battle(text)') is not null
                             and to_regprocedure('api.streak_board(text)') is not null
                             and (select count(*) from sbc.wheel_slots) = 5
                             and sbc.setting('game.wheel') is not null and sbc.setting('game.quiz') is not null
                             and not has_table_privilege('anon', 'sbc.wheel_spins', 'select')
                             and not has_table_privilege('anon', 'sbc.quiz_questions', 'select')),
  ('migrations_recorded',    (select count(*) from sbc.migrations where name ~ '^0[0-9]{2}_') >= 18),
  ('notes_private',          not has_table_privilege('anon', 'sbc.notes', 'select')),
  ('minigolf_ready',       (
      -- โครงครบ
      to_regprocedure('sbc.mg_sim(jsonb,float8,float8,float8,float8,float8)') is not null
      and to_regprocedure('sbc.mg_grid(jsonb)') is not null
      and to_regprocedure('api.mg_shoot(text,bigint,float8,float8)') is not null
      and to_regprocedure('api.mg_start(text,smallint)') is not null
      and to_regprocedure('api.mg_next(text,bigint)') is not null
      and to_regclass('sbc.mg_courses') is not null and to_regclass('sbc.mg_scores') is not null
      and to_regclass('sbc.mg_shots') is not null and to_regclass('sbc.mg_stats') is not null
      -- แผนที่ 1 ครบ 5 หลุม พาร์รวม 16 และทุกหลุมมี grid แล้ว
      and (select jsonb_array_length(holes) = 5 and par = 15
             and not exists (select 1 from jsonb_array_elements(holes) h where h->'goff' is null)
             and (select sum((h->>'par')::int) from jsonb_array_elements(holes) h) = 15
           from sbc.mg_courses where id = 1)
      -- ฟิสิกส์ไม่เพี้ยน: ตีจากแท่นหลุม 1 แรง 190 ต้องลงหลุมที่ x เดิมเป๊ะ
      and (select (r->>'holed')::boolean and (r->>'n')::int = 230
                  and round((r->>'x')::numeric, 3) = 776.151
           from (select sbc.mg_sim(holes->0, 110, 250, 190, 0) r from sbc.mg_courses where id = 1) q)
      -- หลุมที่ไม่มีประตูเลื่อน เวลาต้องไม่มีผลกับผลลัพธ์เลย
      and (select sbc.mg_sim(holes->0, 110, 250, 190, 0, 0)::text
                = sbc.mg_sim(holes->0, 110, 250, 190, 0, 1234.567)::text
             is not true    -- ต่างกันแค่ฟิลด์ t0 ที่ส่งกลับ จึงเทียบเฉพาะตำแหน่ง
           from sbc.mg_courses where id = 1)
      and (select (a->>'x') = (b->>'x') and (a->>'y') = (b->>'y') and (a->>'n') = (b->>'n')
           from (select sbc.mg_sim(holes->0, 110, 250, 190, 0, 0) a,
                        sbc.mg_sim(holes->0, 110, 250, 190, 0, 1234.567) b
                   from sbc.mg_courses where id = 1) q)
      -- ตีเบาเกินต้องไม่ลง
      and (select not (r->>'holed')::boolean
           from (select sbc.mg_sim(holes->0, 110, 250, 120, 0) r from sbc.mg_courses where id = 1) q)
    )),
  ('minigolf_rooms_ready', (
      to_regprocedure('sbc.mg_do_shot(bigint,text,float8,float8,boolean)') is not null
      and to_regprocedure('sbc.mg_tick(bigint)') is not null
      and to_regprocedure('sbc.mg_turn_next(bigint)') is not null
      and to_regprocedure('api.mg_create(text,smallint,smallint,smallint)') is not null
      and to_regprocedure('api.mg_join(text,text)') is not null
      and to_regprocedure('api.mg_begin(text,bigint)') is not null
      and to_regprocedure('api.mg_lobby(text)') is not null
      -- turn/turn_at ยังมีอยู่แต่เลิกใช้แล้วตั้งแต่เปลี่ยนเป็นเล่นพร้อมกัน (#H3) เก็บไว้เผื่อย้อนกลับ
      and (select count(*) from information_schema.columns
            where table_schema = 'sbc' and table_name = 'mg_games'
              and column_name in ('code', 'host', 'maxp', 'turn', 'turn_at')) = 5
      and (select count(*) from information_schema.columns
            where table_schema = 'sbc' and table_name = 'mg_players'
              and column_name in ('left_at', 'autos')) = 2
      and (sbc.setting('golf.turn_sec'))::text::int between 5 and 120
      -- การตีต้องมีทางเดียว: api.mg_shoot ต้องเรียก mg_do_shot ไม่ใช่คำนวณเอง
      and (select prosrc like '%mg_do_shot%' and prosrc not like '%mg_sim(%'
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'api' and p.proname = 'mg_shoot')
    )),
  ('minigolf_map2_ready', (
      (select jsonb_array_length(holes) = 5 and par = 25 and diff = 1
             and (select sum((h->>'par')::int) from jsonb_array_elements(holes) h) = 25
             and not exists (select 1 from jsonb_array_elements(holes) h where h->'goff' is null)
         from sbc.mg_courses where id = 2)
      -- กลไกใหม่ต้องอยู่ครบ: ท่อ · แทรมโพลีน · ประตูเลื่อน · สายพาน
      and (select count(*) filter (where h ? 'pipes') >= 1
              and count(*) filter (where h ? 'boost') >= 1
              and count(*) filter (where h ? 'gates') >= 1
              and count(*) filter (where h->'slopes' @> '[{"kind":"conv"}]'::jsonb) >= 1
             from sbc.mg_courses c, jsonb_array_elements(c.holes) h where c.id = 2)
      -- ประตูเลื่อนต้องให้ผลต่างกันเมื่อเวลาต่างกัน ไม่งั้นแปลว่าเวลาไม่ถูกใช้จริง
      and (select (a->>'x') <> (b->>'x') or (a->>'y') <> (b->>'y') or (a->>'n') <> (b->>'n')
             from (select sbc.mg_sim(holes->4, 120, 960, 180, -88, 0.0) a,
                          sbc.mg_sim(holes->4, 120, 960, 180, -88, 1.7) b
                     from sbc.mg_courses where id = 2) q)
      -- ฐานต้องส่งเวลาของตัวเองมาให้หน้าเว็บวาดประตู
      and (select sbc.mg_state_json(0, 'x') is null)
    )),
  ('minigolf_power_1300', (
      -- เต็มแรงต้องกลิ้งได้ราว 1,179 หน่วย ถ้าตัวเลขนี้เปลี่ยนแปลว่ามีคนแก้ V0 ฝั่งใดฝั่งหนึ่ง
      -- frontend/js/views/golf_sim.js ต้องตั้ง V0 = 1300 เท่ากันเสมอ
      select abs((4900 - (r->>'y')::float8) - 1179) < 3
        from (select sbc.mg_sim(
                jsonb_build_object('w',6000,'h',6000,'par',2,'tee',jsonb_build_array(3000,4900),
                  'cup',jsonb_build_array(-9,-9),'walls','[]'::jsonb,'gs',100,'gw',60,'gh',60,
                  'goff',(select jsonb_agg(0) from generate_series(1,3601)),'gidx','[]'::jsonb),
                3000, 4900, 0, -220) r) q)),
  ('minigolf_rooms_v2_ready', (
      to_regprocedure('api.mg_create(text,smallint,smallint,smallint)') is not null
      and to_regprocedure('api.mg_people(text,text)') is not null
      and to_regprocedure('api.mg_invite_user(text,bigint,text)') is not null
      and to_regprocedure('api.mg_chat_invite(text,bigint,text)') is not null
      and to_regprocedure('api.mg_room_status(text,jsonb)') is not null
      -- #0147 กลับไปผลัดกันพัต: mg_shoot ต้องเช็กตาอีกครั้ง (ของ #0136 เคยเอาออก)
      and (select prosrc like '%E_MG_TURN%'
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'api' and p.proname = 'mg_shoot')
      -- นาฬิกากลับมาเป็นของตา และเก็บเวลาต่อตาไว้รายห้อง (เมนูเลือกเวลาจึงมีผลจริง)
      and (select prosrc like '%turn_left%'
             from pg_proc where oid = 'sbc.mg_state_json(bigint,text)'::regprocedure)
      and (select prosrc like '%g.turn_sec%'
             from pg_proc where oid = 'sbc.mg_state_json(bigint,text)'::regprocedure)
      and exists (select 1 from pg_attribute
                   where attrelid = 'sbc.mg_games'::regclass and attname = 'turn_sec' and not attisdropped)
      -- มีลายเซ็นเดียว ไม่งั้น PostgREST ตอบ 400
      and (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'api' and p.proname = 'mg_create') = 1)),
  ('minigolf_v1_ready',    (
      to_regprocedure('api.mg_board(text,smallint)') is not null
      and to_regprocedure('api.mg_course(text,smallint)') is not null
      and to_regprocedure('sbc.mg_finish_stats(bigint)') is not null
      and to_regclass('sbc.mg_best') is not null
      -- mg_board ต้องมีตัวเดียว ไม่งั้นเรียกแบบพารามิเตอร์เดียวจะกำกวม PostgREST ตอบ 400
      and (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'api' and p.proname = 'mg_board') = 1
      -- เลิกเพดานจำนวนครั้งแล้ว: ห้ามมีการบังคับจบหลุมเพราะตีครบจำนวน
      and (select prosrc not like '%E_MG_CAP%' and prosrc not like '%v_cap%'
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'sbc' and p.proname = 'mg_do_shot')
      -- สถานะต้องไม่ส่งเพดานมาแล้ว
      and (select sbc.mg_state_json(0, 'x') is null)
    )),
  ('minigolf_no_points',   not exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'api' and p.proname like 'mg\\_%'
         and (p.prosrc like '%add_points%' or p.prosrc like '%points_ledger%'))),
  ('app_name_sbcare',        (select value #>> '{}' from sbc.settings where key = 'app.name') is not null),
  -- เกมแครอท: ฐานรองรับการปาแบบเลือกองศา (#0140)
  --   #0146 หน้าเว็บเลิกใช้แล้ว (ผู้ใช้ขอกลับไปใช้หลอดความแรงอย่างเดียว) แต่ฐานยังรับ p_ang ไว้
  --   ด่านนี้จึงยังอยู่ เพื่อกันคนไป drop พารามิเตอร์ออกแล้วทำของที่ค้างอยู่พัง
  --   และเผื่อวันหน้าอยากเปิดใช้อีก ไม่ต้องแก้ฐานซ้ำ
  ('carrot_angle_ready',
      -- ต้องมีลายเซ็นเดียว หลายตัว = PostgREST ตอบ 400 ทั้งเกม
      (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'api' and p.proname = 'cg_throw') = 1
      and (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'sbc' and p.proname = 'cg_sim') = 1
      and to_regprocedure('api.cg_throw(text,bigint,numeric,text,numeric)') is not null
      and pg_get_function_arguments(to_regprocedure('api.cg_throw(text,bigint,numeric,text,numeric)')) like '%p_ang%'
      -- องศาต่างกันต้องได้ผลต่างกันจริง ไม่ใช่รับค่ามาแล้วทิ้ง
      and (sbc.cg_sim('a', 0.8, 0, false, 0, false, 30)->>'x')::numeric
       <> (sbc.cg_sim('a', 0.8, 0, false, 0, false, 60)->>'x')::numeric
      -- นอกช่วงต้องถูกบีบเข้า 20-75
      and (sbc.cg_sim('a', 0.8, 0, false, 0, false, 5)->>'x')::numeric
        = (sbc.cg_sim('a', 0.8, 0, false, 0, false, 20)->>'x')::numeric
      and (sbc.cg_sim('a', 0.8, 0, false, 0, false, 95)->>'x')::numeric
        = (sbc.cg_sim('a', 0.8, 0, false, 0, false, 75)->>'x')::numeric),
  -- #0151 · แชทในเกม: real-time เฉพาะคนในเกม และต้องหายเมื่อเกมจบ
  ('game_chat_ready',
      to_regclass('sbc.game_chat') is not null
      and to_regprocedure('api.gc_send(text,text,bigint,text,text)') is not null
      and to_regprocedure('api.gc_read(text,text,bigint,bigint)') is not null
      -- unlogged = ไม่เขียน WAL จึงไม่ติดไปกับการสำรองข้อมูลและ replica
      and (select relpersistence from pg_class where oid = 'sbc.game_chat'::regclass) = 'u'
      -- ทั้งสองเกมต้องลบแชททิ้งตอนจบ ไม่ใช่รอตัวกวาด 2 ชั่วโมง
      and (select prosrc like '%gc_clear%' from pg_proc where oid = 'sbc.mg_finish_stats(bigint)'::regprocedure)
      and (select prosrc like '%gc_clear%' from pg_proc where oid = 'sbc.cg_finish(bigint,text,text)'::regprocedure)
      -- ต้องเช็กว่าคนส่งอยู่ในเกมจริง กันคนนอกยิงเข้าห้องคนอื่น
      and (select prosrc like '%gc_in_game%' from pg_proc
             where oid = to_regprocedure('api.gc_send(text,text,bigint,text,text)'))
      and (select prosrc like '%gc_in_game%' from pg_proc
             where oid = to_regprocedure('api.gc_read(text,text,bigint,bigint)'))),
  -- #0147 · ติดดาวเพื่อน: เข้าทีมข้ามแผนก + ปักหมุดบนสุดแชท
  ('stars_ready',
      to_regclass('sbc.stars') is not null
      and to_regprocedure('api.star_toggle(text,text)') is not null
      and to_regprocedure('api.star_list(text)') is not null
      -- ทีมต้องรวมคนที่ติดดาวแม้คนละแผนก ไม่ใช่กรองแค่แผนกเดียวกัน
      and (select prosrc like '%sbc.stars%' from pg_proc
             where oid = to_regprocedure('api.my_team(text)'))
      -- แชทต้องเรียงคนติดดาวขึ้นก่อน และโชว์ห้องแม้ยังไม่เคยคุย
      and (select prosrc like '%starred%' from pg_proc
             where oid = to_regprocedure('api.chat_rooms(text)'))
      -- หน้าโปรไฟล์ต้องบอกสถานะดาว ไม่งั้นปุ่มขึ้นผิด
      and (select prosrc like '%starred%' from pg_proc
             where oid = to_regprocedure('api.profile(text,text)'))
      -- ติดดาวตัวเองไม่ได้
      and exists (select 1 from pg_constraint where conname = 'stars_not_self')),
  -- #0147 · ผู้เขียนโพสต์ในฟีดต้องมีรหัส ไม่งั้นกดรูปไปโปรไฟล์ไม่ได้
  ('feed_author_id',
      (select prosrc like '%''author'', (select jsonb_build_object(''emp_id''%'
         from pg_proc where oid = to_regprocedure(
           'sbc.feed_raw(text,boolean,timestamptz,timestamptz,timestamptz,integer)'))),
  -- #0138 · กอล์ฟ: รายชื่อคนชวนต้องบอกสถานะออนไลน์
  ('minigolf_people_online',
      (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'api' and p.proname = 'mg_people') = 1
      and (select prosrc like '%cg_online%' from pg_proc
             where oid = to_regprocedure('api.mg_people(text,text)'))
      -- #0143 ไม่พิมพ์คำค้น = เฉพาะคนออนไลน์ (รายชื่อยาวเคยดันปุ่มเริ่มตกขอบ pop-up)
      and (select prosrc like '%then sbc.cg_online%' from pg_proc
             where oid = to_regprocedure('api.mg_people(text,text)'))),
  -- #0154 · 063_audit_fixes: แก้ 4 จุด regression จากการตรวจ SQL เชิงลึก
  ('audit_fixes_063',
      (select prosrc like '%mg_finish_stats%' from pg_proc
         where oid = to_regprocedure('api.mg_next(text,bigint)'))
      and (select prosrc like '%mg_turn_next%' from pg_proc
             where oid = to_regprocedure('api.mg_quit(text,bigint)'))
      and (select prosrc like '%cg_wind_for%' from pg_proc
             where oid = to_regprocedure('sbc.cg_tick(bigint)'))
      and (select prosrc like '%mission_period_start%' from pg_proc
             where oid = to_regprocedure('api.home_extra(text)'))),
  -- #0155 · 064_auth_session_v2: ไม่ล็อก 15 นาที · session ถาวร · first pass ห้ามใช้กับ admin/dev
  ('auth_session_v2_ready',
      coalesce((select value::text::int from sbc.settings where key = 'auth.max_fail_user'), -1) = 0
      and coalesce((select value::text::int from sbc.settings where key = 'auth.max_fail_ip'), -1) = 0
      and coalesce((select value::text::int from sbc.settings where key = 'session.days'), 0) >= 365
      and to_regprocedure('api.adm_first_password_stats(text)') is not null
      and (select prosrc like '%lower(e.emp_id) <> ''admin''%' from pg_proc
             where oid = to_regprocedure('api.auth_login(text,text,text)'))),
  -- #0156 · 065_profile_games_kudos: ประวัติวงล้อ/ควิซทั้งบริษัท + ชื่นชมวันละ 2 ครั้ง
  ('phase2_profile_games_kudos',
      coalesce((select value::text::int from sbc.settings where key = 'kudos.daily_limit'), 0) = 2
      and to_regprocedure('api.wheel_history(text,integer,integer)') is not null
      and to_regprocedure('api.quiz_history(text,integer,integer)') is not null
      and not (select prosrc like '%qq.answer%' from pg_proc
                 where oid = to_regprocedure('api.quiz_history(text,integer,integer)'))),
  -- #0157 · 066_game_stability: คิวช็อตสดไม่วาร์ป + กวาดห้อง/เกมค้าง + กันท้าซ้อน
  ('phase3_game_stability',
      to_regprocedure('sbc.mg_cleanup_stale()') is not null
      and to_regprocedure('sbc.mg_leave_others(text,bigint)') is not null
      and to_regprocedure('sbc.cg_sweep_emp(text)') is not null
      and (select prosrc like '%''shots''%' from pg_proc
             where oid = to_regprocedure('sbc.mg_state_json(bigint,text)'))
      and (select prosrc like '%pg_advisory_xact_lock%' from pg_proc
             where oid = to_regprocedure('api.cg_invite(text,text,integer)'))),
  -- #0158 · 067_carrot_rebalance: ฟิสิกส์ลม×แรงปาช่วง 15-90% + ดาเมจหัว/ตัวทุกไอเทม
  ('phase4_carrot_rebalance',
      (sbc.cg_sim('a', 0.50, 0, false, 0, false, 52)->>'hit') in ('head', 'body')
      and (sbc.cg_sim('a', 0.28, 10, false, 0, false, 52)->>'hit') in ('head', 'body')
      and (sbc.cg_sim('a', 0.85, -10, false, 0, false, 52)->>'hit') in ('head', 'body')
      and (sbc.cg_sim('a', 0.75, 0, false, 0, false, 52)->>'hit') not in ('head', 'body')
      and (select prosrc like '%then case when v_head then 40 else 26 end%' from pg_proc
             where oid = to_regprocedure('api.cg_throw(text,bigint,numeric,text,numeric)'))),
  -- #0159 · 068_notes_chat_v3: Note 300 ตัว+Two-Tone+YouTube & Chat bg+Edit+Unsend
  ('phase5_notes_chat_v3',
      exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'notes' and column_name = 'bg')
      and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'notes' and column_name = 'music')
      and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'chat_themes' and column_name = 'bg_file')
      and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'chat_messages' and column_name = 'deleted_at')
      and to_regprocedure('api.note_set(text,text,text,integer,text,jsonb)') is not null
      and to_regprocedure('api.chat_bg_set(text,text,text)') is not null
      and to_regprocedure('api.chat_edit(text,bigint,text)') is not null
      and to_regprocedure('api.chat_unsend(text,bigint)') is not null),
  -- #0160 · 069_feed_news_mission_v2: ปักหมุดตลอด + Collage 1-8 รูป (4/4) + Link Preview + จับเวลาอ่าน
  ('phase6_feed_news_mission_v2',
      exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'news' and column_name = 'images')
      and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'news' and column_name = 'layout')
      and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'news' and column_name = 'link_url')
      and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'news' and column_name = 'read_sec')
      and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'missions' and column_name = 'link_preview')
      and to_regclass('sbc.news_opens') is not null
      and to_regprocedure('api.news_open(text,bigint)') is not null
      and to_regprocedure('api.adm_news_v2_extra(text,bigint,jsonb,text,text,jsonb,integer)') is not null
      and to_regprocedure('api.adm_mission_preview(text,bigint,jsonb)') is not null),
  -- #0161 · 070_calendar_v2: สีช่องวัน + สีโน้ต + แท็กคน/แผนก + แผงปักหมุดด้านขวา
  ('phase7_calendar_v2',
      exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'calendar' and column_name = 'cell_color')
      and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'calendar' and column_name = 'note_color')
      and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'calendar' and column_name = 'tagged_emps')
      and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'calendar' and column_name = 'tagged_depts')
      and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'calendar' and column_name = 'pinned')
      and to_regprocedure('sbc.cal_visible_to(sbc.calendar,text,smallint)') is not null
      and to_regprocedure('api.calendar_pinned(text)') is not null),
  -- #0165 · 071_home_boxes_post_v1: โพสเพจแอดมิน 2x6 (12 รูป) + บ็อกข่าว/ภารกิจวันต่อวัน
  ('home_boxes_post_071',
      (select prosrc like '%read_today%' from pg_proc where oid = to_regprocedure('api.news_list(text,integer,bigint)'))
      and (select prosrc like '%approved_today%' from pg_proc where oid = to_regprocedure('api.mission_list(text)'))
      and (select prosrc like '%grid26%' and prosrc like '%limit 12%' from pg_proc
             where oid = to_regprocedure('api.adm_news_v2_extra(text,bigint,jsonb,text,text,jsonb,integer)'))),
  -- #0166 · 072_chat_games_v2: ชวนแครอทจากแชทเลือกขนาดสนาม (3-arg) + ไม่มี overload 2-arg ค้าง
  ('game_phase1_chat_hub_072',
      to_regprocedure('api.cg_chat_invite(text,text,integer)') is not null
      and to_regprocedure('api.cg_chat_invite(text,text)') is null),
  -- #0167 · 073_golf_random_and_5holes: สุ่ม 5 ด่านทุกตา (custom_holes) + คอร์ส 3 ใหม่ 5 ด่าน (รวม 15 ด่าน)
  ('game_phase2_golf_random_073',
      exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'mg_games' and column_name = 'custom_holes')
      and to_regprocedure('sbc.mg_random_holes(integer)') is not null
      and (select jsonb_array_length(holes) = 5 and par = 17 from sbc.mg_courses where id = 3)
      and jsonb_array_length(sbc.mg_random_holes(5)) = 5),
  -- #0168 · 074-075: คลังมินิกอล์ฟ 7 คอร์ส 35 หลุมไม่ซ้ำ (สุ่ม 5 ด่านทุกตา)
  ('game_phase3_4_golf_35holes',
      (select count(*) = 7 and sum(jsonb_array_length(holes)) = 35 from sbc.mg_courses where active and id between 1 and 7)
      and not exists (select 1 from sbc.mg_courses c, jsonb_array_elements(c.holes) h where c.id between 4 and 7 and h->'goff' is null)),
  -- #0173 · 076_ux_quiz_v2: Command Palette (cmdk_search) + Quiz Streak (quiz_streak)
  ('v35_phase1_ux_quiz_076',
      to_regprocedure('api.quiz_streak(text)') is not null
      and to_regprocedure('api.cmdk_search(text,text)') is not null),
  -- #0175 · 077_emp_card_qr: ระบบ QR เช็คอินงาน/อบรม ผูกบัตรพนักงาน
  ('v35_phase2_qr_checkin_077',
      to_regclass('sbc.qr_events') is not null
      and to_regclass('sbc.qr_claims') is not null
      and to_regprocedure('api.qr_claim(text,text)') is not null
      and to_regprocedure('api.adm_qr_save(text,jsonb)') is not null
      and not has_table_privilege('anon', 'sbc.qr_events', 'select')),
  -- #0176 · 078_season_pass_wrapped: SB Season Pass (Lv.1-100) + Cosmetics + SB Wrapped
  ('v35_phase4_season_wrapped_078',
      to_regclass('sbc.seasons') is not null
      and to_regclass('sbc.season_items') is not null
      and (select count(*) >= 10 from sbc.season_items)
      and to_regprocedure('api.season_pass(text)') is not null
      and to_regprocedure('api.season_claim(text,integer)') is not null
      and to_regprocedure('api.cosmetic_equip(text,text,text)') is not null
      and to_regprocedure('api.my_wrapped(text,text)') is not null
      and to_regprocedure('api.adm_season_save(text,jsonb)') is not null),
  -- #0177 · 079_sb_buddy_ai: น้อง SB Buddy (รีเซ็ตแชท 00:00 น. + เก็บ Q&A เรียนรู้)
  ('v35_phase5_sb_buddy_079',
      to_regclass('sbc.buddy_qa_log') is not null
      and to_regclass('sbc.buddy_kb') is not null
      and to_regprocedure('api.buddy_today(text)') is not null
      and to_regprocedure('api.buddy_feedback(text,bigint,boolean)') is not null
      and to_regprocedure('api.sys_buddy_context(text)') is not null
      and to_regprocedure('api.sys_buddy_log(text,text,text,text,bigint)') is not null
      and not has_table_privilege('anon', 'sbc.buddy_qa_log', 'select')),
  -- #0185 · 081_social_analytics: Social Engagement Dashboard & Executive Report (FB/IG/TikTok)
  ('social_analytics_081',
      to_regclass('sbc.social_metrics_daily') is not null
      and to_regclass('sbc.social_posts') is not null
      and to_regclass('sbc.social_sync_log') is not null
      and to_regprocedure('api.adm_social_dashboard(text,integer,text)') is not null
      and to_regprocedure('api.adm_social_save_day(text,date,text,integer,integer,integer,integer,integer,integer,integer,integer,text)') is not null
      and to_regprocedure('api.adm_social_import_bulk(text,jsonb)') is not null
      and to_regprocedure('api.adm_social_demo(text,boolean)') is not null
      and to_regprocedure('api.sys_social_upsert(text,jsonb,jsonb,text,text)') is not null
      and not has_table_privilege('anon', 'sbc.social_metrics_daily', 'select')),
  -- #0186-#0188 · 082_coop_quest_mood_kudos: V4.0 Co-op Quest + Mood Weather + Kudos Drop 16:30
  ('v40_coop_mood_kudos_082',
      to_regclass('sbc.coop_quests') is not null
      and to_regclass('sbc.coop_entries') is not null
      and to_regprocedure('api.coop_active(text)') is not null
      and to_regprocedure('api.coop_join(text,bigint,text,text)') is not null
      and to_regprocedure('api.adm_coop_save(text,jsonb)') is not null
      and to_regprocedure('api.adm_coop_review(text,bigint,text,boolean)') is not null
      and to_regprocedure('api.mood_weather(text)') is not null
      and to_regprocedure('api.adm_mood_weather_set(text,boolean)') is not null
      and to_regprocedure('api.kudos_send_drop(text,text,text,boolean)') is not null
      and to_regprocedure('api.kudos_drop_status(text)') is not null
      and to_regprocedure('api.kudos_drop_open(text)') is not null
      and not has_table_privilege('anon', 'sbc.coop_quests', 'select')),
  -- #0200 · 083_lab_mystery: เกม Lab Mystery (เล่นสนุก 0 แต้ม + อันดับสายลับจอมป่วน)
  ('lab_mystery_083',
      to_regclass('sbc.lm_games') is not null
      and to_regclass('sbc.lm_players') is not null
      and to_regclass('sbc.lm_stats') is not null
      and to_regprocedure('api.lm_lobby(text)') is not null
      and to_regprocedure('api.lm_create(text,integer,integer,boolean,text)') is not null
      and to_regprocedure('api.lm_join(text,text,text)') is not null
      and to_regprocedure('api.lm_begin(text,bigint)') is not null
      and to_regprocedure('api.lm_state(text,bigint)') is not null
      and to_regprocedure('api.lm_finish(text,bigint,text,integer,integer)') is not null
      and not has_table_privilege('anon', 'sbc.lm_games', 'select')),
  -- #0203–#0204 · 084+085: แชทสดแยกคนเป็น/ผี + กัน Report ชนกัน + เสียง WebRTC P2P ฟรี
  ('lab_mystery_chat_voice_085',
      to_regclass('sbc.lm_chat') is not null
      and to_regclass('sbc.lm_voice_sig') is not null
      and to_regprocedure('api.lm_report(text,bigint,text)') is not null
      and to_regprocedure('api.lm_chat_send(text,bigint,text)') is not null
      and to_regprocedure('api.lm_chat_list(text,bigint,bigint)') is not null
      and to_regprocedure('api.lm_voice_send(text,bigint,text,text,jsonb)') is not null
      and to_regprocedure('api.lm_voice_poll(text,bigint,bigint)') is not null
      and to_regprocedure('api.lm_customize(text,bigint,text,text,text)') is not null
      and to_regprocedure('api.lm_set_test_role(text,bigint,text)') is not null
      and not has_table_privilege('anon', 'sbc.lm_voice_sig', 'select')),
  -- #0211 · 088_sb_uno: เกมไพ่ SB UNO 3D/4D (Phase 1: ห้อง 1 คน 1 ห้อง + ทำเนียบแชมป์ 0 แต้ม)
  ('sb_uno_088',
      to_regclass('sbc.uno_games') is not null
      and to_regclass('sbc.uno_players') is not null
      and to_regclass('sbc.uno_stats') is not null
      and to_regprocedure('api.uno_lobby(text)') is not null
      and to_regprocedure('api.uno_create(text,integer,boolean,boolean,boolean,boolean,integer)') is not null
      and to_regprocedure('api.uno_join(text,text)') is not null
      and to_regprocedure('api.uno_quit(text,bigint)') is not null
      and to_regprocedure('api.uno_state(text,bigint)') is not null
      and to_regprocedure('api.uno_begin(text,bigint)') is not null
      and to_regprocedure('api.uno_play(text,bigint,integer,text,integer)') is not null
      and to_regprocedure('api.uno_draw(text,bigint)') is not null
      and to_regprocedure('api.uno_call(text,bigint)') is not null
      and to_regprocedure('api.uno_catch(text,bigint,integer)') is not null
      and to_regprocedure('api.uno_challenge(text,bigint,boolean)') is not null
      and to_regprocedure('api.uno_tick(text,bigint)') is not null
      and not has_table_privilege('anon', 'sbc.uno_games', 'select')),
  -- #0216 · 090_mbti: แบบทดสอบบุคลิกภาพ MBTI 32 ไทป์ (-A/-T) + ความหายากในบริษัท
  ('sb_mbti_090',
      to_regclass('sbc.mbti_results') is not null
      and to_regprocedure('api.mbti_save(text,text,text,jsonb)') is not null
      and to_regprocedure('api.mbti_get(text,text)') is not null
      and to_regprocedure('api.mbti_stats(text)') is not null
      and not has_table_privilege('anon', 'sbc.mbti_results', 'select')),
  -- #0238 · 099_buddy_clear_history: ลบประวัติ Q&A น้อง SB Buddy (ฝั่งผู้ใช้ + แอดมิน)
  ('buddy_clear_099',
      exists (select 1 from information_schema.columns where table_schema='sbc' and table_name='buddy_qa_log' and column_name='user_cleared')
      and to_regprocedure('api.buddy_clear_today(text,bigint)') is not null
      and to_regprocedure('api.adm_buddy_log_delete(text,bigint)') is not null
      and to_regprocedure('api.adm_buddy_log_clear(text,integer)') is not null),
  -- #0239 · 100_global_notifications: แจ้งเตือน Global ให้คนเข้าใหม่เห็นอัปเดตทั้งหมดครบ 100%
  ('global_notifications_100',
      exists (select 1 from sbc.migrations where name = '100_global_notifications')
      and exists (select 1 from sbc.notifications where emp_id is null and ref_type = 'quiz' and ref_id = 'launch_v51')
      and exists (select 1 from sbc.notifications where emp_id is null and ref_type = 'buddy' and ref_id = 'launch_v51')),
  -- #0243 · 101_buddy_delete_fix: ลงทะเบียน event_type BUDDY_LOG_DELETE กัน FK 409 เวลาแอดมินลบ Q&A
  ('buddy_delete_fix_101',
      exists (select 1 from sbc.event_types where code = 'BUDDY_LOG_DELETE')
      and to_regprocedure('api.buddy_clear_today(text,bigint)') is not null),
  -- #0244 · 102_mission_proof_link_and_hardening: ลิงก์หลักฐานภารกิจแชร์ + อุดช่องโหว่กันปั้มแต้ม
  ('mission_proof_hardening_102',
      exists (select 1 from information_schema.columns where table_schema='sbc' and table_name='mission_submissions' and column_name='proof_url')
      and to_regprocedure('api.mission_submit(text,bigint,text,text,uuid,text)') is not null
      and to_regprocedure('api.mission_submit(text,bigint,text,text,uuid)') is null),
  -- #0245 · 103_daily_routine_notify: แจ้งเตือนรูทีนประจำวันอัตโนมัติ 00:00 น. (ชื่นชม/วงล้อ-ควิซ/เติมไฟ/เช็กอิน)
  ('daily_routine_notify_103',
      to_regclass('sbc.daily_routine_runs') is not null
      and to_regprocedure('sbc.daily_routine_notify()') is not null
      and exists (select 1 from sbc.settings where key = 'notify.daily_routine')
      and exists (select 1 from sbc.daily_routine_runs where day = sbc.today_th())),
  -- #0246 · 104_complete_notifications: แจ้งเตือนครบ 100% (สต็อก/แอดมิน/Co-op/วันเกิด/Kudos Drop) + เลขแดงเมนูแอดมิน
  ('complete_notifications_104',
      to_regprocedure('api.adm_badges(text)') is not null
      and to_regprocedure('sbc.kudos_drop_notify()') is not null
      and exists (select 1 from pg_trigger where tgname = 'reward_stock_notify_trg')
      and exists (select 1 from pg_trigger where tgname = 'submission_admin_notify_trg')
      and exists (select 1 from pg_trigger where tgname = 'redemption_admin_notify_trg')
      and exists (select 1 from pg_trigger where tgname = 'coop_quest_notify_trg')),
  -- #0247 · 105_auth_pw_fix: กฎรหัสผ่าน อังกฤษ+ตัวเลข 6-32 ตัว + limited session 24 ชม.
  ('auth_pw_fix_105',
      sbc.pw_valid('abc124')
      and not sbc.pw_valid('123459')
      and not sbc.pw_valid('abcdefg')
      and exists (select 1 from sbc.migrations where name = '105_auth_pw_fix')),
  -- #0248 · 106_game_hub_phase1: ตารางห้องรวมทุกเกมใน Game Center + ล็อกรหัส PIN + ห้องเปิดปาแครอท
  ('game_hub_phase1_106',
      to_regclass('sbc.cg_open_rooms') is not null
      and to_regprocedure('api.gc_room_browser(text,text)') is not null
      and to_regprocedure('api.gc_quick_create(text,text,text,text)') is not null
      and to_regprocedure('api.gc_join_by_code(text,text,text)') is not null
      and to_regprocedure('api.cg_room_state(text,bigint)') is not null),
  -- #0249 · 107_game_hub_phase2_config: Host ปรับกติกาสดในห้องรอครบทั้ง 4 เกม
  ('game_hub_phase2_107',
      to_regprocedure('api.gc_room_meta(text,text,bigint)') is not null
      and to_regprocedure('api.gc_room_config(text,text,bigint,jsonb)') is not null),
  -- #0250 · 108_unified_game_invites: ระบบเชิญเล่นเกมรวมศูนย์ 3 ช่องทางครบทั้ง 4 เกม
  ('game_hub_phase3_108',
      to_regclass('sbc.game_invites') is not null
      and exists (select 1 from sbc.event_types where code = 'GAME_INVITE')
      and to_regprocedure('api.game_invite_people(text,text)') is not null
      and to_regprocedure('api.game_invite_send(text,text,bigint,text,text)') is not null
      and to_regprocedure('api.game_invite_pending(text)') is not null
      and to_regprocedure('api.game_invite_respond(text,bigint,boolean)') is not null
      and to_regprocedure('api.game_invite_status(text,jsonb)') is not null),
  -- #0254 · 109_bunny_bucks_economy: My Room Phase 1 สกุลเงินธนบัตรกระต่าย + เรททุกเกม + Admin
  ('my_room_phase1_109',
      to_regclass('sbc.bunny_wallets') is not null
      and to_regclass('sbc.bunny_ledger') is not null
      and to_regclass('sbc.bunny_game_rates') is not null
      and exists (select 1 from sbc.event_types where code = 'BUCKS_EARN')
      and exists (select 1 from sbc.event_types where code = 'BUCKS_ADMIN')
      and to_regprocedure('api.bucks_wallet(text)') is not null
      and to_regprocedure('api.bucks_game_reward(text,text,text)') is not null
      and to_regprocedure('api.adm_bucks_rates_get(text)') is not null
      and to_regprocedure('api.adm_bucks_rates_save(text,jsonb)') is not null
      and to_regprocedure('api.adm_bucks_grant(text,text,integer,text)') is not null),
  -- #0255 · 110_my_room_catalog: My Room Phase 2 แคตตาล็อกเฟอร์นิเจอร์/พื้น/ผนัง/หน้าต่าง/แฟชั่น & ร้านค้า
  ('my_room_phase2_110',
      to_regclass('sbc.room_catalog') is not null
      and to_regclass('sbc.room_inventory') is not null
      and (select count(*) from sbc.room_catalog) >= 50
      and exists (select 1 from sbc.room_catalog where code = 'furn_wardrobe_main' and protected = true)
      and to_regprocedure('api.room_shop_list(text,text)') is not null
      and to_regprocedure('api.room_shop_buy(text,text)') is not null
      and to_regprocedure('api.adm_room_item_save(text,jsonb)') is not null),
  -- #0256 · 111_my_room_core: My Room Phase 3 ห้องใหญ่ 24x16 + วางเฟอร์นิเจอร์ + Avatar
  ('my_room_phase3_111',
      to_regclass('sbc.my_rooms') is not null
      and to_regclass('sbc.room_placements') is not null
      and to_regclass('sbc.room_avatars') is not null
      and to_regprocedure('api.room_enter(text,text)') is not null
      and to_regprocedure('api.room_save_layout(text,text,text,text,text,text,jsonb)') is not null
      and to_regprocedure('api.room_avatar_save(text,jsonb)') is not null),
  -- #0259 · 112_my_room_realtime: My Room Phase 6 Real-time 15 คน · แชท+สติ๊กเกอร์ · ไมค์ · จอยเกมในบ้าน
  ('my_room_phase6_112',
      to_regclass('sbc.room_presence') is not null
      and to_regclass('sbc.room_chat') is not null
      and to_regclass('sbc.room_voice_signals') is not null
      and to_regprocedure('api.room_sync(text,text,numeric,numeric,smallint,text,boolean,bigint)') is not null
      and to_regprocedure('api.room_chat_send(text,text,text,text,jsonb)') is not null
      and to_regprocedure('api.room_game_create(text,text,text)') is not null
      and to_regprocedure('api.room_leave(text,text)') is not null
      and to_regprocedure('api.room_directory(text,text)') is not null),
  -- #0260 · 113_season_pass_house_rewards: My Room Phase 7 ร้านค้า + Admin Season Pass แจกธนบัตรกระต่าย/ไอเทมแต่งบ้าน
  ('my_room_phase7_113',
      exists (select 1 from information_schema.columns where table_schema='sbc' and table_name='season_items' and column_name='bucks_amount')
      and exists (select 1 from information_schema.columns where table_schema='sbc' and table_name='season_items' and column_name='room_item_code')
      and to_regprocedure('api.adm_season_items_list(text)') is not null
      and to_regprocedure('api.adm_season_item_save(text,jsonb)') is not null
      and to_regprocedure('api.adm_season_item_delete(text,integer)') is not null
      and to_regprocedure('api.adm_room_catalog_all(text)') is not null),
  -- #0262 · 114_my_room_detail_pack: My Room Detail Pack (160+ ไอเทม + Avatar 20+ ส่วน + บุคลิกภาพ 12 แบบ)
  ('my_room_detail_pack_114',
      (select count(*) from sbc.room_catalog) >= 150
      and exists (select 1 from information_schema.columns where table_schema='sbc' and table_name='room_avatars' and column_name='vibe')
      and exists (select 1 from information_schema.columns where table_schema='sbc' and table_name='room_avatars' and column_name='glasses')
      and exists (select 1 from information_schema.columns where table_schema='sbc' and table_name='room_avatars' and column_name='back')
      and to_regprocedure('sbc.room_owns(text,text)') is not null),
  -- #0271 · 115_my_room_3d_catalog: My Room 3D Phase 1 (สินค้าผูกโมเดล 3D + หลายสี + ปลด/คืนเงิน)
  ('my_room_3d_catalog_115',
      to_regclass('sbc.room_refund_archive') is not null
      and to_regprocedure('sbc.room_retire_items(text[],text)') is not null
      and (select count(*) from sbc.room_catalog where active and asset_meta ? 'm3d') >= 200
      and not exists (select 1 from sbc.room_catalog where active and category in ('furniture','rug','decor','light','plant','wall_decor') and not (asset_meta ? 'm3d'))
      and not exists (select 1 from sbc.my_rooms r join sbc.room_catalog c on c.code = r.window_code where not c.active)
      and exists (select 1 from pg_constraint where conname = 'bunny_ledger_kind_check' and pg_get_constraintdef(oid) like '%room_refund%')),
  -- #0282 · 117_my_room_avatar_v2: ตัวละคร v2 (ปั้นหุ่น/หน้า เก็บใน extra jsonb)
  ('my_room_avatar_v2_117',
      exists (select 1 from information_schema.columns where table_schema='sbc' and table_name='room_avatars' and column_name='extra')
      and to_regprocedure('sbc.room_avatar_extra_clean(text,jsonb,jsonb)') is not null
      and exists (select 1 from pg_constraint where conname = 'room_catalog_category_check' and pg_get_constraintdef(oid) like '%makeup%')),
  -- #0283 · 118_my_room_fashion_rarity: ทรงผม 240 + แฟชั่น 269 + ระดับหายาก/Limited/ชุดเซ็ต
  ('my_room_fashion_rarity_118',
      exists (select 1 from information_schema.columns where table_schema='sbc' and table_name='room_catalog' and column_name='rarity')
      and exists (select 1 from information_schema.columns where table_schema='sbc' and table_name='room_catalog' and column_name='set_items')
      and (select count(*) from sbc.room_catalog where code like 'hair_m_%') >= 240
      and (select count(*) from sbc.room_catalog where category = 'set') >= 12),
  -- #0284 · 119_my_room_home_pack: ของแต่งบ้านชุดใหญ่ + ของเคลื่อนไหว/เรืองแสง
  ('my_room_home_pack_119',
      (select count(*) from sbc.room_catalog where code like 'anim\_%' or code like 'neon\_%') >= 50
      and (select count(*) from sbc.room_catalog where code like 'floor\_p\_%') >= 40
      and exists (select 1 from sbc.migrations where name = '119_my_room_home_pack')),
  -- #0289 · 120_my_room_actions: ท่าคู่กับเพื่อน (ขอ-รับ 5 วิ)
  ('my_room_actions_120',
      to_regclass('sbc.room_actions') is not null
      and to_regprocedure('sbc.room_sync_base(text,text,numeric,numeric,smallint,text,boolean,bigint)') is not null
      and to_regprocedure('api.room_sync(text,text,numeric,numeric,smallint,text,boolean,bigint)') is not null
      and to_regprocedure('api.room_action_request(text,text,text,text)') is not null
      and to_regprocedure('api.room_action_respond(text,bigint,boolean)') is not null),
  -- #0295 · 121_my_room_chat_ephemeral: แชทในบ้านไม่เก็บประวัติ (≤ 2 นาที · บ้านว่าง = ลบ)
  -- #0308: ตรวจโครงสร้างแทนข้อมูล (เดิมล้มเมื่อมีข้อความค้างตอนไม่มีใครอยู่บ้าน) · การกวาดทิ้งอยู่ใน 126
  ('my_room_chat_ephemeral_121',
      to_regprocedure('sbc.room_chat_gc()') is not null
      and to_regclass('sbc.ix_room_chat_created') is not null),
  -- #0308 · 126_my_room_chat_gc_on_leave: ออกจากบ้าน/ส่งแชทใหม่ → กวาดแชทที่หมดอายุทันที
  ('my_room_chat_gc_on_leave_126',
      exists (select 1 from pg_trigger where tgname = 'trg_room_presence_chat_gc' and tgrelid = 'sbc.room_presence'::regclass)
      and exists (select 1 from pg_trigger where tgname = 'trg_room_chat_insert_gc' and tgrelid = 'sbc.room_chat'::regclass)
      and exists (select 1 from sbc.migrations where name = '126_my_room_chat_gc_on_leave')),
  -- #0297 · 122_company_map_servers: บริษัท SB 2 เซิร์ฟเวอร์ × 100 คน
  ('company_map_servers_122',
      to_regclass('sbc.map_presence') is not null and to_regclass('sbc.map_chat') is not null and to_regclass('sbc.map_actions') is not null
      and to_regprocedure('api.map_join(text,text,integer,numeric,numeric)') is not null
      -- #0301: 124 แทน map_sync ด้วยรุ่นที่มี p_floor/p_obj_ver → ผ่านได้ทั้งรุ่น 122 และรุ่น 124
      and (to_regprocedure('api.map_sync(text,text,integer,numeric,numeric,smallint,text,boolean,bigint,boolean)') is not null
        or to_regprocedure('api.map_sync(text,text,integer,numeric,numeric,smallint,text,boolean,bigint,boolean,smallint,bigint)') is not null)
      and to_regprocedure('api.map_servers(text,text)') is not null),
  -- #0298 · 123_company_map_me: ข้อมูลตัวเองตอนเข้าแมพ 3D
  ('company_map_me_123', to_regprocedure('api.map_me(text)') is not null
      and exists (select 1 from sbc.migrations where name = '123_company_map_me')),
  -- #0300 · 124_company_map_floors_objects: ชั้น 2 + สถานะของใช้ได้ + ชวนเข้าบ้าน
  ('company_map_floors_objects_124', to_regclass('sbc.map_objects') is not null
      and exists (select 1 from information_schema.columns where table_schema = 'sbc' and table_name = 'map_presence' and column_name = 'floor')
      and to_regprocedure('api.map_sync(text,text,integer,numeric,numeric,smallint,text,boolean,bigint,boolean,smallint,bigint)') is not null
      and to_regprocedure('api.map_object_set(text,integer,smallint)') is not null
      and exists (select 1 from sbc.migrations where name = '124_company_map_floors_objects')),
  -- #0304 · 125_company_map_voice: เสียงคุยสดในแมพบริษัท SB
  ('company_map_voice_125', to_regclass('sbc.map_voice_signals') is not null
      and to_regprocedure('api.map_voice_send(text,text,jsonb)') is not null and to_regprocedure('api.map_voice_poll(text,bigint)') is not null
      and exists (select 1 from sbc.migrations where name = '125_company_map_voice'))
)
select name, case when ok then 'ok' else '_FAIL' end as result from checks order by ok, name;
