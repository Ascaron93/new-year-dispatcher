create table public.operation_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  seed bigint not null check (seed between 0 and 4294967295),
  player_name text not null check (char_length(player_name) between 2 and 24),
  game_version text not null,
  started_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null default (clock_timestamp() + interval '2 hours'),
  status text not null default 'active' check (status in ('active','published')),
  check (expires_at > started_at)
);

create table public.operation_results (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.operation_sessions(id) on delete cascade,
  player_name text not null check (char_length(player_name) between 2 and 24),
  score integer not null check (score between 0 and 11500),
  delivery_rate numeric not null check (delivery_rate between 0 and 1),
  correct_rate numeric not null check (correct_rate between 0 and delivery_rate),
  error_rate numeric not null check (error_rate between 0 and 1),
  resolved_incidents integer not null check (resolved_incidents between 0 and 50),
  remaining_budget integer not null check (remaining_budget between 0 and 500000),
  morale numeric not null check (morale between 0 and 100),
  infrastructure numeric not null check (infrastructure between 0 and 100),
  manager_title text not null,
  game_version text not null,
  created_at timestamptz not null default clock_timestamp()
);
create index operation_score_idx on public.operation_results (score desc, correct_rate desc, error_rate asc, created_at asc, id);
create index operation_player_idx on public.operation_results (lower(player_name), score desc, correct_rate desc, error_rate, created_at, id);
create index operation_session_expiry_idx on public.operation_sessions (expires_at) where status = 'active';

create table public.operation_rate_buckets (
  kind text not null,
  bucket text not null,
  window_start timestamptz not null,
  requests integer not null check (requests > 0),
  primary key (kind,bucket,window_start)
);
create index operation_rate_age_idx on public.operation_rate_buckets (window_start);

alter table public.operation_sessions enable row level security;
alter table public.operation_results enable row level security;
alter table public.operation_rate_buckets enable row level security;
revoke all on public.operation_sessions, public.operation_results, public.operation_rate_buckets from public, anon, authenticated;
grant select, insert, update, delete on public.operation_sessions, public.operation_results, public.operation_rate_buckets to service_role;

create function public.operation_allow(p_kind text, p_bucket text)
returns boolean language plpgsql set search_path = '' as $$
declare
  hour_start timestamptz := date_trunc('hour', clock_timestamp());
  count_now integer;
  limit_client integer;
  limit_global integer;
begin
  case p_kind
    when 'start' then limit_client := 16; limit_global := 400;
    when 'submit' then limit_client := 70; limit_global := 1500;
    when 'list' then limit_client := 300; limit_global := 8000;
    else return false;
  end case;
  insert into public.operation_rate_buckets(kind,bucket,window_start,requests)
    values (p_kind,p_bucket,hour_start,1)
    on conflict (kind,bucket,window_start) do update set requests = least(operation_rate_buckets.requests + 1,limit_client + 1)
    returning requests into count_now;
  if count_now > limit_client then return false; end if;
  insert into public.operation_rate_buckets(kind,bucket,window_start,requests)
    values (p_kind,'global',hour_start,1)
    on conflict (kind,bucket,window_start) do update set requests = least(operation_rate_buckets.requests + 1,limit_global + 1)
    returning requests into count_now;
  if count_now % 49 = 1 then
    delete from public.operation_rate_buckets where window_start < hour_start - interval '2 hours';
    delete from public.operation_sessions where status = 'active' and expires_at < hour_start - interval '1 day';
  end if;
  return count_now <= limit_global;
end
$$;

create function public.operation_start(p_name text, p_seed bigint, p_token_hash text, p_version text)
returns jsonb language plpgsql set search_path = '' as $$
declare new_session public.operation_sessions;
begin
  insert into public.operation_sessions(player_name,seed,token_hash,game_version)
    values (p_name,p_seed,p_token_hash,p_version) returning * into new_session;
  return jsonb_build_object('id',new_session.id,'seed',new_session.seed,'version',new_session.game_version,
    'startedAt',floor(extract(epoch from new_session.started_at) * 1000),
    'expiresAt',floor(extract(epoch from new_session.expires_at) * 1000));
end
$$;

create function public.operation_lookup(p_session uuid, p_token_hash text)
returns jsonb language sql set search_path = '' as $$
  select jsonb_build_object('seed',s.seed,'version',s.game_version,'published',r.id,
    'removed',s.status = 'published' and r.id is null,
    'expired',s.expires_at <= clock_timestamp(),'tooEarly',clock_timestamp() < s.started_at + interval '360 seconds')
  from public.operation_sessions s left join public.operation_results r on r.session_id = s.id
  where s.id = p_session and s.token_hash = p_token_hash
$$;

create function public.operation_submit(p_session uuid, p_token_hash text, p_version text, p_result jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare session_row public.operation_sessions; result_id uuid;
begin
  select * into session_row from public.operation_sessions
    where id = p_session and token_hash = p_token_hash for update;
  if not found then raise exception 'invalid session' using errcode = '22023'; end if;
  if session_row.status = 'published' then
    select id into result_id from public.operation_results where session_id = p_session;
    if result_id is null then raise exception 'result removed' using errcode = '22023'; end if;
    return result_id;
  end if;
  if session_row.expires_at <= clock_timestamp() or session_row.game_version <> p_version
    or clock_timestamp() < session_row.started_at + interval '360 seconds' then
    raise exception 'session cannot be submitted' using errcode = '22023';
  end if;
  insert into public.operation_results(session_id,player_name,score,delivery_rate,correct_rate,error_rate,
    resolved_incidents,remaining_budget,morale,infrastructure,manager_title,game_version)
  values (p_session,session_row.player_name,(p_result->>'score')::integer,(p_result->>'rate')::numeric,
    (p_result->>'correct')::numeric,(p_result->>'errorRate')::numeric,(p_result->>'resolved')::integer,
    (p_result->>'budget')::integer,(p_result->>'morale')::numeric,(p_result->>'integrity')::numeric,
    p_result->>'title',p_version) returning id into result_id;
  update public.operation_sessions set status = 'published' where id = p_session;
  return result_id;
end
$$;

create function public.operation_list(p_search text, p_best boolean, p_order text)
returns jsonb language sql set search_path = '' as $$
  with ordered as (
    select r.id,r.player_name,r.score,r.delivery_rate,r.correct_rate,r.error_rate,r.manager_title,r.created_at,
      row_number() over (partition by lower(r.player_name) order by r.score desc,r.correct_rate desc,r.error_rate,r.created_at,r.id) as best
    from public.operation_results r
  ),
  ranked as (
    select id,player_name,score,delivery_rate,correct_rate,error_rate,manager_title,created_at,
      row_number() over (order by score desc,correct_rate desc,error_rate,created_at,id) as place
    from ordered where not p_best or best = 1
  ),
  sliced as (
    select * from ranked where p_search = '' or strpos(lower(player_name),lower(p_search)) > 0 order by
      case when p_order = 'delivery' then delivery_rate end desc,
      case when p_order = 'quality' then error_rate end asc,
      case when p_order = 'recent' then created_at end desc, place
    limit 100
  )
  select jsonb_build_object('total',(select count(*) from public.operation_results),
    'entries',coalesce(jsonb_agg(to_jsonb(sliced) order by
      case when p_order = 'delivery' then delivery_rate end desc,
      case when p_order = 'quality' then error_rate end asc,
      case when p_order = 'recent' then created_at end desc, place),'[]'::jsonb))
  from sliced
$$;

revoke execute on function public.operation_allow(text,text), public.operation_start(text,bigint,text,text),
  public.operation_lookup(uuid,text), public.operation_submit(uuid,text,text,jsonb), public.operation_list(text,boolean,text)
  from public, anon, authenticated;
grant execute on function public.operation_allow(text,text), public.operation_start(text,bigint,text,text),
  public.operation_lookup(uuid,text), public.operation_submit(uuid,text,text,jsonb), public.operation_list(text,boolean,text)
  to service_role;
