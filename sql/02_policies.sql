-- 02_policies.sql
-- Turns on Row Level Security (RLS) and writes rules so each student
-- can read and change only their own rows.

-- 1. Hide all tables from the Data API by default, then grant back
--    only what logged-in users need. RLS then limits each row.
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;

grant select, insert, update, delete on public.profiles        to authenticated;
grant select, insert, update, delete on public.subjects        to authenticated;
grant select, insert, update, delete on public.tasks           to authenticated;
grant select, insert, update, delete on public.exams           to authenticated;
grant select, insert, update, delete on public.exam_topics     to authenticated;
grant select, insert, update, delete on public.study_sessions  to authenticated;
grant select, insert, update, delete on public.timetable_entries to authenticated;

-- 2. Turn on RLS. Without this, the rules below do nothing.
alter table public.profiles         enable row level security;
alter table public.subjects         enable row level security;
alter table public.tasks            enable row level security;
alter table public.exams            enable row level security;
alter table public.exam_topics      enable row level security;
alter table public.study_sessions   enable row level security;
alter table public.timetable_entries enable row level security;

-- 3. Profiles: a row belongs to the user whose id matches auth.uid().
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles_delete_own" on public.profiles
  for delete to authenticated using (id = auth.uid());

-- 4. All other tables: a row belongs to the user stored in user_id.
create policy "subjects_own" on public.subjects
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "tasks_own" on public.tasks
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "exams_own" on public.exams
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "exam_topics_own" on public.exam_topics
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "study_sessions_own" on public.study_sessions
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "timetable_entries_own" on public.timetable_entries
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());