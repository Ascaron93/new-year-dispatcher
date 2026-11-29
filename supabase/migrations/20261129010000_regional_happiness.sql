create table public.operation_happiness_results (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.operation_sessions(id) on delete cascade,
  player_name text not null,
  happiness integer not null check (happiness between 0 and 1620),
  game_version text not null,
  created_at timestamptz not null default clock_timestamp()
);

create index operation_happiness_rank_idx on public.operation_happiness_results
  (game_version, happiness desc, created_at, id);

alter table public.operation_happiness_results enable row level security;
revoke all on public.operation_happiness_results from public, anon, authenticated;
grant select, insert, update, delete on public.operation_happiness_results to service_role;

create function public.operation_happiness_lookup(p_session uuid, p_token_hash text)
returns jsonb language sql set search_path = '' as $$
  select jsonb_build_object('version',s.game_version,'published',r.id,
    'removed',s.status = 'published' and r.id is null,
    'expired',s.expires_at <= clock_timestamp())
  from public.operation_sessions s
  left join public.operation_happiness_results r on r.session_id = s.id
  where s.id = p_session and s.token_hash = p_token_hash
$$;

create function public.operation_happiness_submit(p_session uuid, p_token_hash text, p_version text, p_happiness integer)
returns uuid language plpgsql set search_path = '' as $$
declare
  session_row public.operation_sessions;
  result_id uuid;
begin
  select * into session_row from public.operation_sessions
    where id = p_session and token_hash = p_token_hash for update;
  if not found or session_row.game_version <> p_version or p_version in ('2027.1', '2027.2') then
    raise exception 'invalid session' using errcode = '22023';
  end if;
  if session_row.status = 'published' then
    select id into result_id from public.operation_happiness_results where session_id = p_session;
    if result_id is null then raise exception 'result removed' using errcode = '22023'; end if;
    return result_id;
  end if;
  if session_row.expires_at <= clock_timestamp() then
    raise exception 'session expired' using errcode = '22023';
  end if;
  insert into public.operation_happiness_results(session_id,player_name,happiness,game_version)
    values (p_session,session_row.player_name,p_happiness,p_version)
    returning id into result_id;
  update public.operation_sessions set status = 'published' where id = p_session;
  return result_id;
end
$$;

create function public.operation_happiness_list(p_search text, p_version text)
returns jsonb language sql set search_path = '' as $$
  with ranked as (
    select id, player_name, happiness, created_at, rank() over (order by happiness desc) as place
    from public.operation_happiness_results
    where game_version = p_version
  ),
  sliced as (
    select * from ranked where p_search = '' or strpos(lower(player_name),lower(p_search)) > 0
    order by place, created_at, id limit 100
  )
  select jsonb_build_object('total',(select count(*) from ranked),
    'entries',coalesce(jsonb_agg(to_jsonb(sliced) order by place, created_at, id),'[]'::jsonb))
  from sliced
$$;

revoke execute on function public.operation_happiness_lookup(uuid,text),
  public.operation_happiness_submit(uuid,text,text,integer),
  public.operation_happiness_list(text,text) from public, anon, authenticated;
grant execute on function public.operation_happiness_lookup(uuid,text),
  public.operation_happiness_submit(uuid,text,text,integer),
  public.operation_happiness_list(text,text) to service_role;
