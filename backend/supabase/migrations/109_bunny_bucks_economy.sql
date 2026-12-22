-- =====================================================================
-- 109_bunny_bucks_economy.sql — 💵 My Room Phase 1: เศรษฐกิจธนบัตรกระต่าย (SB Bunny Bucks)
--   แยกขาดจากแต้มบริษัท (sbc.point_ledger) 100% — ใช้ซื้อเฟอร์นิเจอร์/แฟชั่นใน My House เท่านั้น
--   1. ตาราง sbc.bunny_wallets, sbc.bunny_ledger, sbc.bunny_game_rates
--   2. Event Types: BUCKS_EARN, BUCKS_SPEND, BUCKS_ADMIN
--   3. ฟังก์ชันกลาง sbc.grant_game_bucks() พร้อม Win Streak Multiplier & Daily Cap
--   4. Auto-Trigger ตอนจบเกมครบทั้ง 4 เกม (uno · golf · labmystery · carrot)
--   5. APIs: bucks_wallet, bucks_game_reward, adm_bucks_rates_get, adm_bucks_rates_save, adm_bucks_grant
-- =====================================================================

create table if not exists sbc.bunny_wallets (
  emp_id       text primary key references sbc.employees(emp_id) on update cascade on delete cascade,
  balance      int not null default 0 check (balance >= 0),
  total_earned int not null default 0,
  total_spent  int not null default 0,
  win_streak   int not null default 0,
  last_game_at timestamptz,
  updated_at   timestamptz not null default now()
);

create table if not exists sbc.bunny_ledger (
  id            bigint generated always as identity primary key,
  emp_id        text not null references sbc.employees(emp_id) on update cascade on delete cascade,
  amount        int  not null,
  balance_after int  not null,
  kind          text not null check (kind in ('game_win', 'game_play', 'streak_bonus', 'shop_buy', 'season_pass', 'admin_grant', 'welcome_bonus')),
  game_kind     text,
  ref_id        text,
  streak        int  not null default 0,
  mult          numeric(4,2) not null default 1.00,
  note          text,
  created_at    timestamptz not null default now()
);
create index if not exists ix_bunny_ledger_emp on sbc.bunny_ledger (emp_id, created_at desc);
create index if not exists ix_bunny_ledger_ref on sbc.bunny_ledger (emp_id, game_kind, ref_id) where ref_id is not null;

create table if not exists sbc.bunny_game_rates (
  game_kind       text primary key check (game_kind in ('uno', 'golf', 'labmystery', 'carrot')),
  label_th        text not null,
  label_en        text not null,
  win_bucks       int  not null default 100 check (win_bucks between 0 and 10000),
  play_bucks      int  not null default 25  check (play_bucks between 0 and 10000),
  streak_step_pct int  not null default 25  check (streak_step_pct between 0 and 200),
  streak_max_mult numeric(4,2) not null default 2.00 check (streak_max_mult between 1.00 and 5.00),
  daily_cap       int  not null default 1500 check (daily_cap between -1 and 100000),
  enabled         boolean not null default true,
  updated_at      timestamptz not null default now()
);

revoke all on table sbc.bunny_wallets, sbc.bunny_ledger, sbc.bunny_game_rates from public, anon, authenticated;
grant all on table sbc.bunny_wallets, sbc.bunny_ledger, sbc.bunny_game_rates to service_role;

insert into sbc.bunny_game_rates (game_kind, label_th, label_en, win_bucks, play_bucks, streak_step_pct, streak_max_mult, daily_cap, enabled) values
  ('uno',        '🃏 SB UNO 4D',        '🃏 SB UNO 4D',        100, 25, 25, 2.00, 1500, true),
  ('golf',       '⛳ มินิกอล์ฟ SB',      '⛳ Mini Golf SB',      90, 20, 25, 2.00, 1500, true),
  ('labmystery', '🕵️ Lab Mystery 3.5D', '🕵️ Lab Mystery 3.5D', 120, 30, 25, 2.00, 1500, true),
  ('carrot',     '🥕 กระต่ายปาแครอท',    '🥕 Carrot Toss',       80, 20, 25, 2.00, 1500, true)
on conflict (game_kind) do nothing;

insert into sbc.event_types (code, category, label_th, label_en, to_sheet) values
  ('BUCKS_EARN',  'games', 'รับธนบัตรกระต่าย',       'Earned Bunny Bucks',  false),
  ('BUCKS_SPEND', 'games', 'ใช้ธนบัตรกระต่ายซื้อของ', 'Spent Bunny Bucks',   false),
  ('BUCKS_ADMIN', 'admin', 'แอดมินปรับธนบัตรกระต่าย', 'Admin Bunny Bucks',   false)
on conflict (code) do nothing;

insert into sbc.messages (code, th, en) values
  ('E_BUCKS_LOW', 'ธนบัตรกระต่ายไม่เพียงพอ', 'Not enough Bunny Bucks')
on conflict (code) do update set th = excluded.th, en = excluded.en;

-- ── Helper กลาง: จ่ายธนบัตรกระต่ายหลังจบเกม (Server-Authoritative + Win Streak + Daily Cap) ──
create or replace function sbc.grant_game_bucks(
  p_emp  text,
  p_game text,
  p_won  boolean,
  p_ref  text
)
returns jsonb language plpgsql volatile set search_path = pg_catalog, sbc as $$
declare
  v_rate    sbc.bunny_game_rates%rowtype;
  v_w       sbc.bunny_wallets%rowtype;
  v_streak  int := 0;
  v_mult    numeric(4,2) := 1.00;
  v_base    int := 0;
  v_earn    int := 0;
  v_today   int := 0;
  v_day_st  timestamptz := (date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok');
  v_bal     int := 0;
begin
  if p_emp is null or p_emp = '' then return null; end if;
  if not exists (select 1 from sbc.employees where emp_id = p_emp and status = 'active') then return null; end if;

  select * into v_rate from sbc.bunny_game_rates where game_kind = p_game;
  if not found or not v_rate.enabled then return null; end if;

  -- ป้องกันจ่ายซ้ำสำหรับแมตช์เดียวกัน
  if p_ref is not null and exists (
    select 1 from sbc.bunny_ledger
     where emp_id = p_emp and game_kind = p_game and ref_id = p_ref
  ) then
    return null;
  end if;

  insert into sbc.bunny_wallets (emp_id) values (p_emp) on conflict (emp_id) do nothing;
  select * into v_w from sbc.bunny_wallets where emp_id = p_emp for update;

  if p_won then
    v_streak := coalesce(v_w.win_streak, 0) + 1;
    v_mult := least(v_rate.streak_max_mult, 1.00 + ((greatest(0, v_streak - 1) * v_rate.streak_step_pct)::numeric / 100.0));
    v_base := v_rate.win_bucks;
  else
    v_streak := 0;
    v_mult := 1.00;
    v_base := v_rate.play_bucks;
  end if;

  v_earn := round(v_base * v_mult)::int;

  -- ตรวจเพดานต่อวัน (daily_cap >= 0; -1 = ไม่จำกัด)
  if v_rate.daily_cap >= 0 and v_earn > 0 then
    select coalesce(sum(amount), 0)::int into v_today
      from sbc.bunny_ledger
     where emp_id = p_emp and game_kind = p_game and amount > 0 and created_at >= v_day_st;
    v_earn := greatest(0, least(v_earn, v_rate.daily_cap - v_today));
  end if;

  v_bal := v_w.balance + v_earn;
  update sbc.bunny_wallets
     set balance      = v_bal,
         total_earned = total_earned + v_earn,
         win_streak   = v_streak,
         last_game_at = now(),
         updated_at   = now()
   where emp_id = p_emp;

  if v_earn > 0 then
    insert into sbc.bunny_ledger (emp_id, amount, balance_after, kind, game_kind, ref_id, streak, mult, note)
    values (
      p_emp, v_earn, v_bal,
      case when p_won then 'game_win' else 'game_play' end,
      p_game, p_ref, v_streak, v_mult,
      case when p_won and v_streak >= 2 then 'ชนะติดกัน ' || v_streak || ' ตา (×' || trim(trailing '0' from trim(trailing '.' from v_mult::text)) || ')'
           when p_won then 'ชนะเกม ' || v_rate.label_th
           else 'ร่วมเล่นเกม ' || v_rate.label_th end
    );
    perform sbc.log_event(p_emp, 'BUCKS_EARN', p_game, coalesce(p_ref, ''), null,
      jsonb_build_object('amount', v_earn, 'won', p_won, 'streak', v_streak, 'mult', v_mult));
  end if;

  return jsonb_build_object('earned', v_earn, 'won', p_won, 'streak', v_streak, 'mult', v_mult, 'balance', v_bal);
end $$;

-- ── Auto-Triggers จ่ายธนบัตรกระต่ายตอนจบเกมครบทั้ง 4 เกม ────────────────────────────────
create or replace function sbc.bucks_on_uno_done()
returns trigger language plpgsql security definer set search_path = pg_catalog, sbc as $$
declare p record;
begin
  if new.status = 'done' and old.status is distinct from 'done' and new.winner_slot is not null then
    for p in select emp_id, slot from sbc.uno_players where game_id = new.id and not is_bot and emp_id is not null loop
      perform sbc.grant_game_bucks(p.emp_id, 'uno', (p.slot = new.winner_slot), new.id::text);
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists trg_bucks_uno_done on sbc.uno_games;
create trigger trg_bucks_uno_done after update of status on sbc.uno_games
  for each row execute function sbc.bucks_on_uno_done();

create or replace function sbc.bucks_on_lm_done()
returns trigger language plpgsql security definer set search_path = pg_catalog, sbc as $$
declare p record;
begin
  if new.status = 'done' and old.status is distinct from 'done' and new.winner is not null then
    for p in select emp_id, role from sbc.lm_players where game_id = new.id and not is_bot and emp_id is not null loop
      perform sbc.grant_game_bucks(p.emp_id, 'labmystery', (p.role = new.winner), new.id::text);
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists trg_bucks_lm_done on sbc.lm_games;
create trigger trg_bucks_lm_done after update of status on sbc.lm_games
  for each row execute function sbc.bucks_on_lm_done();

create or replace function sbc.bucks_on_cg_done()
returns trigger language plpgsql security definer set search_path = pg_catalog, sbc as $$
declare v_wa boolean; v_wb boolean;
begin
  if new.status = 'done' and old.status is distinct from 'done' and new.winner is not null then
    v_wa := (new.winner = 'a' or new.winner = new.a);
    v_wb := (new.winner = 'b' or new.winner = new.b);
    perform sbc.grant_game_bucks(new.a, 'carrot', v_wa, new.id::text);
    if new.b is distinct from new.a then
      perform sbc.grant_game_bucks(new.b, 'carrot', v_wb, new.id::text);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_bucks_cg_done on sbc.cg_games;
create trigger trg_bucks_cg_done after update of status on sbc.cg_games
  for each row execute function sbc.bucks_on_cg_done();

create or replace function sbc.bucks_on_mg_done()
returns trigger language plpgsql security definer set search_path = pg_catalog, sbc as $$
declare p record; v_min int; v_cnt int;
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    select count(*)::int, min(total) into v_cnt, v_min
      from sbc.mg_players where game = new.id and left_at is null;
    if v_cnt > 0 then
      for p in select emp, total from sbc.mg_players where game = new.id and left_at is null loop
        perform sbc.grant_game_bucks(
          p.emp, 'golf',
          case when new.mode = 'room' and v_cnt >= 2 then (p.total = v_min) else (p.total <= 0) end,
          new.id::text
        );
      end loop;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_bucks_mg_done on sbc.mg_games;
create trigger trg_bucks_mg_done after update of status on sbc.mg_games
  for each row execute function sbc.bucks_on_mg_done();

-- ── API 1: กระเป๋าธนบัตรกระต่ายของฉัน ───────────────────────────────────────────────────
create or replace function api.bucks_wallet(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp    text;
  v_w      sbc.bunny_wallets%rowtype;
  v_ledger jsonb;
  v_rates  jsonb;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;

  insert into sbc.bunny_wallets (emp_id) values (v_emp) on conflict (emp_id) do nothing;
  select * into v_w from sbc.bunny_wallets where emp_id = v_emp;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) into v_ledger
  from (
    select id, amount, balance_after, kind, game_kind, streak, mult, note, created_at
      from sbc.bunny_ledger
     where emp_id = v_emp
     order by created_at desc limit 20
  ) t;

  select coalesce(jsonb_agg(row_to_json(r)::jsonb), '[]'::jsonb) into v_rates
  from (
    select game_kind, label_th, label_en, win_bucks, play_bucks, streak_step_pct, streak_max_mult, daily_cap, enabled
      from sbc.bunny_game_rates
     order by game_kind
  ) r;

  return sbc.ok(jsonb_build_object(
    'balance', v_w.balance,
    'total_earned', v_w.total_earned,
    'total_spent', v_w.total_spent,
    'win_streak', v_w.win_streak,
    'ledger', v_ledger,
    'rates', v_rates
  ));
end $$;

-- ── API 2: ดึงยอดธนบัตรกระต่ายที่เพิ่งได้จากแมตช์ที่จบ (สำหรับโชว์แบนเนอร์จบเกม) ──────────────
create or replace function api.bucks_game_reward(p_token text, p_game text, p_ref text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_emp text;
  v_row record;
  v_bal int := 0;
begin
  v_emp := sbc.session_emp(p_token);
  if v_emp is null then return sbc.err(sbc.session_code(p_token)); end if;
  select coalesce(balance, 0) into v_bal from sbc.bunny_wallets where emp_id = v_emp;
  select amount, kind, streak, mult, note into v_row
    from sbc.bunny_ledger
   where emp_id = v_emp and game_kind = lower(btrim(coalesce(p_game, ''))) and ref_id = p_ref
   order by id desc limit 1;
  if not found then
    return sbc.ok(jsonb_build_object('earned', 0, 'balance', v_bal));
  end if;
  return sbc.ok(jsonb_build_object(
    'earned', v_row.amount, 'kind', v_row.kind, 'streak', v_row.streak,
    'mult', v_row.mult, 'note', v_row.note, 'balance', v_bal
  ));
end $$;

-- ── API 3: Admin ดึง/แก้ไขเรทธนบัตรกระต่ายทุกเกม + แจกโบนัส ────────────────────────────────
create or replace function api.adm_bucks_rates_get(p_token text)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, sbc as $$
declare
  v_adm text;
  v_rates jsonb;
  v_stats jsonb;
begin
  v_adm := sbc.admin_emp(p_token, 'games.manage');
  if v_adm is null then return sbc.err('E_FORBIDDEN'); end if;

  select coalesce(jsonb_agg(row_to_json(r)::jsonb), '[]'::jsonb) into v_rates
  from (
    select game_kind, label_th, label_en, win_bucks, play_bucks, streak_step_pct, streak_max_mult, daily_cap, enabled
      from sbc.bunny_game_rates
     order by case game_kind when 'uno' then 1 when 'golf' then 2 when 'labmystery' then 3 else 4 end
  ) r;

  select jsonb_build_object(
    'wallets',      (select count(*)::int from sbc.bunny_wallets where total_earned > 0 or balance > 0),
    'circulation',  (select coalesce(sum(balance), 0)::bigint from sbc.bunny_wallets),
    'earned_today', (select coalesce(sum(amount), 0)::bigint from sbc.bunny_ledger
                      where amount > 0 and created_at >= (date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok'))
  ) into v_stats;

  return sbc.ok(jsonb_build_object('rates', v_rates, 'stats', v_stats));
end $$;

create or replace function api.adm_bucks_rates_save(p_token text, p_rates jsonb)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_adm text;
  item  jsonb;
  v_gk  text;
begin
  v_adm := sbc.admin_emp(p_token, 'games.manage');
  if v_adm is null then return sbc.err('E_FORBIDDEN'); end if;
  if jsonb_typeof(p_rates) is distinct from 'array' then return sbc.err('E_INVALID'); end if;

  for item in select * from jsonb_array_elements(p_rates) loop
    v_gk := lower(btrim(coalesce(item->>'game_kind', '')));
    if v_gk in ('uno', 'golf', 'labmystery', 'carrot') then
      update sbc.bunny_game_rates
         set win_bucks       = least(10000, greatest(0, coalesce((item->>'win_bucks')::int, win_bucks))),
             play_bucks      = least(10000, greatest(0, coalesce((item->>'play_bucks')::int, play_bucks))),
             streak_step_pct = least(200, greatest(0, coalesce((item->>'streak_step_pct')::int, streak_step_pct))),
             streak_max_mult = least(5.00, greatest(1.00, coalesce((item->>'streak_max_mult')::numeric, streak_max_mult))),
             daily_cap       = least(100000, greatest(-1, coalesce((item->>'daily_cap')::int, daily_cap))),
             enabled         = coalesce((item->>'enabled')::boolean, enabled),
             updated_at      = now()
       where game_kind = v_gk;
    end if;
  end loop;

  perform sbc.log_event(v_adm, 'BUCKS_ADMIN', 'bunny_game_rates', 'rates', null, jsonb_build_object('count', jsonb_array_length(p_rates)));
  return sbc.ok(jsonb_build_object('saved', true));
end $$;

create or replace function api.adm_bucks_grant(p_token text, p_emp text, p_amount int, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, sbc as $$
declare
  v_adm  text;
  v_emp  text := btrim(coalesce(p_emp, ''));
  v_w    sbc.bunny_wallets%rowtype;
  v_bal  int;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 120), '');
begin
  v_adm := sbc.admin_emp(p_token, 'games.manage');
  if v_adm is null then return sbc.err('E_FORBIDDEN'); end if;
  if p_amount is null or p_amount = 0 or abs(p_amount) > 100000 then return sbc.err('E_INVALID'); end if;
  if not exists (select 1 from sbc.employees where emp_id = v_emp and status = 'active') then return sbc.err('E_NOT_FOUND'); end if;

  insert into sbc.bunny_wallets (emp_id) values (v_emp) on conflict (emp_id) do nothing;
  select * into v_w from sbc.bunny_wallets where emp_id = v_emp for update;
  v_bal := greatest(0, v_w.balance + p_amount);

  update sbc.bunny_wallets
     set balance      = v_bal,
         total_earned = total_earned + greatest(0, p_amount),
         updated_at   = now()
   where emp_id = v_emp;

  insert into sbc.bunny_ledger (emp_id, amount, balance_after, kind, note)
  values (v_emp, p_amount, v_bal, 'admin_grant', coalesce(v_note, 'โบนัสธนบัตรกระต่ายจากแอดมิน'));

  perform sbc.log_event(v_adm, 'BUCKS_ADMIN', 'emp', v_emp, null, jsonb_build_object('amount', p_amount, 'note', v_note));
  return sbc.ok(jsonb_build_object('emp_id', v_emp, 'balance', v_bal));
end $$;

grant execute on function api.bucks_wallet(text) to anon, authenticated, service_role;
grant execute on function api.bucks_game_reward(text, text, text) to anon, authenticated, service_role;
grant execute on function api.adm_bucks_rates_get(text) to anon, authenticated, service_role;
grant execute on function api.adm_bucks_rates_save(text, jsonb) to anon, authenticated, service_role;
grant execute on function api.adm_bucks_grant(text, text, int, text) to anon, authenticated, service_role;

insert into sbc.migrations(name) values ('109_bunny_bucks_economy') on conflict do nothing;
notify pgrst, 'reload schema';
