-- ============================================================================
-- dooocs · 程序员末日时钟 (Programmer Doomsday Clock)
-- Supabase Postgres Schema + Whitelisted Atomic RPCs + Realtime + RLS
-- ============================================================================

create table if not exists public.clock_state (
  id smallint primary key default 1 check (id = 1),
  base_target_at timestamptz not null default '2029-10-24T00:00:00Z',
  offset_seconds bigint not null default 0,
  accelerate_count bigint not null default 0,
  extend_count bigint not null default 0,
  pull_plug_count bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.city_stats (
  city text primary key,
  region text not null default '',
  country text not null default 'CN',
  accelerate_votes bigint not null default 0,
  extend_votes bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.activity_feed (
  id bigint generated always as identity primary key,
  event_type text not null check (event_type in ('accelerate', 'extend', 'taunt', 'plug')),
  city text not null,
  message_zh text not null,
  message_en text not null,
  delta_label text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_feed_created_at on public.activity_feed (created_at desc);
create index if not exists idx_city_stats_accelerate on public.city_stats (accelerate_votes desc);
create index if not exists idx_city_stats_extend on public.city_stats (extend_votes desc);

create table if not exists public.daily_voter_quotas (
  voter_hash text not null,
  vote_date date not null default ((now() at time zone 'Asia/Shanghai')::date),
  votes_used smallint not null default 0 check (votes_used >= 0 and votes_used <= 10),
  updated_at timestamptz not null default now(),
  primary key (voter_hash, vote_date)
);

-- 开启 RLS：公共展示表对外仅允许只读 SELECT，每日配额表禁止直接读写
alter table public.clock_state enable row level security;
alter table public.city_stats enable row level security;
alter table public.activity_feed enable row level security;
alter table public.daily_voter_quotas enable row level security;

drop policy if exists "Public read clock_state" on public.clock_state;
create policy "Public read clock_state" on public.clock_state for select to anon, authenticated using (true);

drop policy if exists "Public read city_stats" on public.city_stats;
create policy "Public read city_stats" on public.city_stats for select to anon, authenticated using (true);

drop policy if exists "Public read activity_feed" on public.activity_feed;
create policy "Public read activity_feed" on public.activity_feed for select to anon, authenticated using (true);

revoke insert, update, delete, truncate on public.clock_state, public.city_stats, public.activity_feed from anon, authenticated;
revoke all on public.daily_voter_quotas from anon, authenticated;

-- 加入 Supabase Realtime 广播
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'clock_state'
  ) then
    alter publication supabase_realtime add table public.clock_state;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'activity_feed'
  ) then
    alter publication supabase_realtime add table public.activity_feed;
  end if;
end $$;

-- 清理旧签名函数
drop function if exists public.cast_clock_vote(text, bigint, text, text, text, text, text);
drop function if exists public.cast_clock_vote(text, text, text, text, integer);
drop function if exists public.record_preset_event(text, text, text, text, text);

-- 查询指定访客今日（北京时间）已用票数
create or replace function public.get_daily_vote_usage(p_voter_hash text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used integer;
begin
  if coalesce(btrim(p_voter_hash), '') = '' then
    return 0;
  end if;

  select votes_used into v_used
  from public.daily_voter_quotas
  where voter_hash = left(btrim(p_voter_hash), 64)
    and vote_date = (now() at time zone 'Asia/Shanghai')::date;

  return coalesce(v_used, 0);
end;
$$;

-- 数据库层内置白名单文案 + 每人每天最多 10 票强校验的原子投票函数
create or replace function public.cast_clock_vote(
  p_direction text,
  p_city text,
  p_region text,
  p_country text,
  p_variant integer default 0,
  p_voter_hash text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_delta bigint;
  v_safe_city text;
  v_voter_hash text;
  v_today date;
  v_votes_used integer;
  v_slot integer;
  v_msg_zh text;
  v_msg_en text;
  v_state public.clock_state;
  v_feed public.activity_feed;
begin
  if p_direction not in ('accelerate', 'extend') then
    raise exception 'Invalid vote direction';
  end if;

  v_voter_hash := left(btrim(coalesce(p_voter_hash, '')), 64);
  if v_voter_hash = '' then
    raise exception 'Missing voter hash';
  end if;

  v_today := (now() at time zone 'Asia/Shanghai')::date;

  insert into public.daily_voter_quotas (voter_hash, vote_date, votes_used, updated_at)
  values (v_voter_hash, v_today, 1, now())
  on conflict (voter_hash, vote_date) do update
  set
    votes_used = public.daily_voter_quotas.votes_used + 1,
    updated_at = now()
  where public.daily_voter_quotas.votes_used < 10
  returning votes_used into v_votes_used;

  if v_votes_used is null then
    raise exception 'DAILY_VOTE_LIMIT_REACHED';
  end if;

  v_safe_city := regexp_replace(left(btrim(coalesce(p_city, '')), 24), '[^\w\u4e00-\u9fa5\s''-]', '', 'g');
  if v_safe_city = '' then
    v_safe_city := '杭州';
  end if;

  v_slot := mod(abs(coalesce(p_variant, 0)), 4);
  v_delta := case when p_direction = 'accelerate' then -86400 else 86400 end;

  if p_direction = 'accelerate' then
    case v_slot
      when 0 then
        v_msg_zh := '给「加速」投了一票：刚看 AI 五分钟干完了一周的活（倒计时 -1 天）';
        v_msg_en := 'Voted to speed up: watched an agent finish a week''s sprint in 5 minutes (-1d)';
      when 1 then
        v_msg_zh := '给「加速」投了一票：公司今年初级开发岗位已经停招了（倒计时 -1 天）';
        v_msg_en := 'Voted to speed up: junior engineering hiring just froze across our org (-1d)';
      when 2 then
        v_msg_zh := '给「加速」投了一票：产品经理已经自己用 AI 搓出原型上线了（倒计时 -1 天）';
        v_msg_en := 'Voted to speed up: PM shipped a working prototype without filing a ticket (-1d)';
      else
        v_msg_zh := '给「加速」投了一票：一人配三个 Agent 顶掉了以前整个小组（倒计时 -1 天）';
        v_msg_en := 'Voted to speed up: one dev + three agents now covers a whole feature squad (-1d)';
    end case;
  else
    case v_slot
      when 0 then
        v_msg_zh := '给「减速」投了一票：复杂老系统放给 AI 改直接崩了，还得靠人（倒计时 +1 天）';
        v_msg_en := 'Voted to slow down: agent choked on our legacy monolith—humans still needed (+1d)';
      when 1 then
        v_msg_zh := '给「减速」投了一票：线上出了故障还得人类工程师背锅救火（倒计时 +1 天）';
        v_msg_en := 'Voted to slow down: AI can write code, but humans still run the Sev-1 bridge (+1d)';
      when 2 then
        v_msg_zh := '给「减速」投了一票：需求天天变、跨部门沟通 AI 根本搞不定（倒计时 +1 天）';
        v_msg_en := 'Voted to slow down: shifting specs and cross-team chaos keep our jobs safe (+1d)';
      else
        v_msg_zh := '给「减速」投了一票：写代码只占 20%，剩下 80% 排查与担责 AI 替不了（倒计时 +1 天）';
        v_msg_en := 'Voted to slow down: coding is 20% of the job—accountability is the other 80% (+1d)';
    end case;
  end if;

  update public.clock_state
  set
    offset_seconds = least(greatest(offset_seconds + v_delta, -77760000), 315360000),
    accelerate_count = accelerate_count + case when p_direction = 'accelerate' then 1 else 0 end,
    extend_count = extend_count + case when p_direction = 'extend' then 1 else 0 end,
    updated_at = now()
  where id = 1
  returning * into v_state;

  insert into public.city_stats (city, region, country, accelerate_votes, extend_votes, updated_at)
  values (
    v_safe_city,
    left(coalesce(p_region, ''), 16),
    left(coalesce(p_country, 'CN'), 8),
    case when p_direction = 'accelerate' then 1 else 0 end,
    case when p_direction = 'extend' then 1 else 0 end,
    now()
  )
  on conflict (city) do update
  set
    accelerate_votes = public.city_stats.accelerate_votes + excluded.accelerate_votes,
    extend_votes = public.city_stats.extend_votes + excluded.extend_votes,
    updated_at = now();

  insert into public.activity_feed (event_type, city, message_zh, message_en, delta_label)
  values (
    p_direction,
    v_safe_city,
    v_msg_zh,
    v_msg_en,
    case when p_direction = 'accelerate' then '-24h' else '+24h' end
  )
  returning * into v_feed;

  return jsonb_build_object(
    'clock', to_jsonb(v_state),
    'event', to_jsonb(v_feed),
    'daily_votes_used', v_votes_used
  );
end;
$$;

-- 数据库层严格枚举校验的预设打卡 / 拔电源函数
create or replace function public.record_preset_event(
  p_event_type text,
  p_city text,
  p_taunt_id text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_safe_city text;
  v_msg_zh text;
  v_msg_en text;
  v_badge text;
  v_feed public.activity_feed;
  v_plug_count bigint;
begin
  if p_event_type not in ('taunt', 'plug') then
    raise exception 'Invalid event type';
  end if;

  v_safe_city := regexp_replace(left(btrim(coalesce(p_city, '')), 24), '[^\w\u4e00-\u9fa5\s''-]', '', 'g');
  if v_safe_city = '' then
    v_safe_city := '杭州';
  end if;

  if p_event_type = 'plug' then
    v_msg_zh := '试图物理拔掉 AI 机房总电源 -> Error 403: 机房大爷已于昨日被具身机器人替换';
    v_msg_en := 'Tried pulling the plug on the GPU rack -> Error 403: Facility guard is now a robot';
    v_badge := '403';

    update public.clock_state
    set pull_plug_count = pull_plug_count + 1, updated_at = now()
    where id = 1
    returning pull_plug_count into v_plug_count;
  else
    v_badge := 'PING';
    case p_taunt_id
      when 'hc-zero', 'yellow-robe' then
        v_msg_zh := '「刚看了一眼招聘后台，今年初级程序员岗位 HC 直接归零了」';
        v_msg_en := '"Checked our careers page—entry-level engineering openings went straight to zero."';
      when 'squad-shrink', 'guard-exam' then
        v_msg_zh := '「以前三个人的开发排期，现在只留一个工位盯 Agent 跑流水线」';
        v_msg_en := '"What used to be a 3-dev squad is now one engineer babysitting agents."';
      when 'ai-90pct' then
        v_msg_zh := '「今天 90% 代码都是 AI 写的，我只负责在 PR 上签字背锅」';
        v_msg_en := '"AI wrote 90% of my PR today. My main job left is being legally blameable."';
      when 'boss-kpi' then
        v_msg_zh := '「老板刚问既然全员配了 AI，离职空出来的两个开发岗是不是不用补了」';
        v_msg_en := '"Leadership just asked if we really need to backfill those two open dev roles."';
      when 'shit-mountain' then
        v_msg_zh := '「把十年老项目丢给 AI，它看了三分钟直接放弃重构了，岗位稳住」';
        v_msg_en := '"Pointed the agent at our 10-year-old monolith. It gave up after three minutes."';
      when 'pm-chaos' then
        v_msg_zh := '「只要需求一天改三次、连文档都没有，这岗位 AI 就抢不走」';
        v_msg_en := '"Requirements changed three times since standup with zero docs. Job still safe."';
      when 'p0-alert' then
        v_msg_zh := '「Agent 自动合了一版核心代码，现在全组都在抢修线上故障」';
        v_msg_en := '"Someone shipped an unreviewed agent refactor to prod. Whole team is on a Sev-1."';
      when 'vibe-coding' then
        v_msg_zh := '「一整天没敲几行代码，全在点 Accept All，感觉自己像个人肉审批机」';
        v_msg_en := '"Barely typed code all day—just clicking Accept All like a human rubber stamp."';
      else
        raise exception 'Unknown tauntId';
    end case;

    select pull_plug_count into v_plug_count from public.clock_state where id = 1;
  end if;

  insert into public.activity_feed (event_type, city, message_zh, message_en, delta_label)
  values (p_event_type, v_safe_city, v_msg_zh, v_msg_en, v_badge)
  returning * into v_feed;

  return jsonb_build_object(
    'pull_plug_count', coalesce(v_plug_count, 0),
    'event', to_jsonb(v_feed)
  );
end;
$$;

grant execute on function public.get_daily_vote_usage(text) to anon, authenticated, service_role;
grant execute on function public.cast_clock_vote(text, text, text, text, integer, text) to anon, authenticated, service_role;
grant execute on function public.record_preset_event(text, text, text) to anon, authenticated, service_role;

insert into public.clock_state (id, base_target_at, offset_seconds, accelerate_count, extend_count, pull_plug_count)
values (1, '2029-10-24T00:00:00Z', 0, 0, 0, 0)
on conflict (id) do nothing;
