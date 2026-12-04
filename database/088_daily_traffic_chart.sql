-- FC Edinet v2.30.37 — keep every selected period at daily resolution.
-- Run once in Supabase SQL Editor after a database backup.

create or replace function public.admin_site_traffic_chart(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer := greatest(1, least(coalesce(p_days, 30), 365));
  v_start timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
  v_result jsonb;
begin
  if auth.uid() is null
    or coalesce(public.current_user_role() in ('editor'::public.user_role, 'admin'::public.user_role), false) is not true
  then
    raise exception 'Недостаточно прав для просмотра статистики сайта.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'granularity', 'day',
    'rows', coalesce(jsonb_agg(jsonb_build_object(
      'start', d.day::date::text,
      'end', d.day::date::text,
      'unique', coalesce(s.unique_visitors, 0),
      'pageviews', coalesce(s.pageviews, 0)
    ) order by d.day), '[]'::jsonb)
  ) into v_result
  from generate_series(
    (current_date - (v_days - 1))::timestamp,
    current_date::timestamp,
    interval '1 day'
  ) d(day)
  left join (
    select (visited_at at time zone 'Europe/Chisinau')::date as bucket,
           count(distinct visitor_hash)::bigint as unique_visitors,
           count(*)::bigint as pageviews
    from public.site_pageviews
    where identity_version = 'ip_v1' and visited_at >= v_start
    group by 1
  ) s on s.bucket = d.day::date;

  return coalesce(v_result, jsonb_build_object('granularity', 'day', 'rows', '[]'::jsonb));
end;
$$;

revoke all on function public.admin_site_traffic_chart(integer) from public, anon, authenticated;
grant execute on function public.admin_site_traffic_chart(integer) to authenticated;
