alter table public.operation_sessions
  alter column expires_at set default (clock_timestamp() + interval '7 days');

create or replace function public.operation_submit(p_session uuid, p_token_hash text, p_version text, p_result jsonb)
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
    or (session_row.game_version = '2027.1' and clock_timestamp() < session_row.started_at + interval '360 seconds') then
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

create index operation_version_score_idx on public.operation_results
  (game_version,score desc,correct_rate desc,error_rate,created_at,id);

create function public.operation_list(p_search text, p_best boolean, p_order text, p_version text)
returns jsonb language sql set search_path = '' as $$
  with ordered as (
    select r.id,r.player_name,r.score,r.delivery_rate,r.correct_rate,r.error_rate,r.manager_title,r.created_at,
      row_number() over (partition by lower(r.player_name) order by r.score desc,r.correct_rate desc,r.error_rate,r.created_at,r.id) as best
    from public.operation_results r
    where p_version is null or r.game_version = p_version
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
  select jsonb_build_object('total',(select count(*) from ordered),
    'entries',coalesce(jsonb_agg(to_jsonb(sliced) order by
      case when p_order = 'delivery' then delivery_rate end desc,
      case when p_order = 'quality' then error_rate end asc,
      case when p_order = 'recent' then created_at end desc, place),'[]'::jsonb))
  from sliced
$$;

create or replace function public.operation_list(p_search text, p_best boolean, p_order text)
returns jsonb language sql set search_path = '' as $$
  select public.operation_list(p_search,p_best,p_order,'2027.1')
$$;

revoke execute on function public.operation_list(text,boolean,text,text) from public, anon, authenticated;
grant execute on function public.operation_list(text,boolean,text,text) to service_role;
