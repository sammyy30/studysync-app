-- 01_schema.sql
-- Creates the StudySync tables.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  course text,
  theme text not null default 'light' check (theme in ('light', 'dark')),
  reminders_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  color text not null default '#4f46e5',
  created_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  task_type text not null default 'assignment'
    check (task_type in ('assignment', 'exam', 'revision', 'project', 'other')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  due_date date,
  due_time time,
  estimated_minutes integer check (estimated_minutes is null or estimated_minutes > 0),
  notes text,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  exam_date date not null,
  exam_time time,
  venue text,
  notes text,
  created_at timestamptz not null default now()
);

create table public.exam_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exam_id uuid not null references public.exams(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  target_date date,
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'completed')),
  created_at timestamptz not null default now()
);

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  started_at timestamptz not null,
  ended_at timestamptz,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at)
);

create table public.timetable_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  day_of_week smallint not null check (day_of_week between 1 and 7),
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);

create index subjects_user_idx on public.subjects(user_id);
create index tasks_user_idx on public.tasks(user_id);
create index exams_user_idx on public.exams(user_id);
create index exam_topics_user_idx on public.exam_topics(user_id);
create index exam_topics_exam_idx on public.exam_topics(exam_id);
create index study_sessions_user_idx on public.study_sessions(user_id);
create index timetable_entries_user_idx on public.timetable_entries(user_id);