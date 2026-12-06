create table public.quiz_write_limits (
  action text primary key,
  window_start timestamptz not null,
  request_count integer not null check (request_count > 0)
);

alter table public.quiz_write_limits enable row level security;
revoke all on public.quiz_write_limits from public, anon, authenticated;
grant select, insert, update on public.quiz_write_limits to service_role;

create function public.consume_quiz_write_slot(p_action text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_window timestamptz := date_trunc('minute', statement_timestamp());
  max_requests integer := case p_action
    when 'quiz' then 120
    when 'feedback' then 120
    when 'nickname' then 120
    when 'log' then 3000
  end;
begin
  if max_requests is null then
    return false;
  end if;

  insert into public.quiz_write_limits as limits (action, window_start, request_count)
  values (p_action, current_window, 1)
  on conflict (action) do update
  set window_start = excluded.window_start,
      request_count = case
        when limits.window_start < excluded.window_start then 1
        else limits.request_count + 1
      end
  where limits.window_start < excluded.window_start
     or (limits.window_start = excluded.window_start and limits.request_count < max_requests);

  return found;
end;
$$;

revoke execute on function public.consume_quiz_write_slot(text) from public, anon, authenticated;
grant execute on function public.consume_quiz_write_slot(text) to service_role;
