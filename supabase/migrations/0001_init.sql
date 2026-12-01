-- 문제풀이 앱 초기 스키마
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 한 번 실행합니다.

create table public.questions (
  id           uuid primary key default gen_random_uuid(),
  subject      text not null check (length(trim(subject)) > 0),
  passage      text,
  body         text not null check (length(trim(body)) > 0),
  choices      text[] not null check (array_length(choices, 1) = 4),
  answer       smallint not null check (answer between 1 and 4),
  explanation  text not null default '',
  created_at   timestamptz not null default now(),
  -- 같은 문제를 다시 올리면 새로 추가하지 않고 갱신하기 위한 키
  content_hash text generated always as (
    md5(subject || chr(31) || coalesce(passage, '') || chr(31) || body || chr(31)
        || choices[1] || chr(31) || choices[2] || chr(31) || choices[3] || chr(31) || choices[4])
  ) stored unique
);
create index questions_subject_idx on public.questions (subject);

create table public.attempts (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  selected    smallint check (selected between 1 and 4),   -- null = 미응답
  is_correct  boolean not null default false,              -- 트리거가 채점
  mode        text not null check (mode in ('practice', 'wrong', 'mock')),
  created_at  timestamptz not null default now()
);
create index attempts_user_question_idx on public.attempts (user_id, question_id, created_at desc);
create index attempts_question_idx on public.attempts (question_id);

create table public.mock_results (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  total        int not null,
  correct      int not null,
  duration_sec int not null,
  by_subject   jsonb not null,
  created_at   timestamptz not null default now()
);
create index mock_results_user_idx on public.mock_results (user_id, created_at desc);

-- 문제를 올릴 수 있는 관리자 목록 (SQL Editor 에서만 추가)
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

-- 정답 여부는 클라이언트 값을 믿지 않고 DB 에서 계산
create function public.grade_attempt() returns trigger
language plpgsql set search_path = '' as $$
begin
  select coalesce(new.selected = q.answer, false) into new.is_correct
    from public.questions q where q.id = new.question_id;
  new.is_correct := coalesce(new.is_correct, false);
  return new;
end $$;

create trigger attempts_grade before insert on public.attempts
  for each row execute function public.grade_attempt();

-- 행 수준 보안 (RLS)
alter table public.questions    enable row level security;
alter table public.attempts     enable row level security;
alter table public.mock_results enable row level security;
alter table public.admins       enable row level security;

create policy "로그인 사용자는 문제 조회" on public.questions
  for select to authenticated using (true);
create policy "관리자만 문제 등록" on public.questions
  for insert to authenticated with check (public.is_admin());
create policy "관리자만 문제 수정" on public.questions
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "관리자만 문제 삭제" on public.questions
  for delete to authenticated using (public.is_admin());

create policy "본인 풀이 조회" on public.attempts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "본인 풀이 저장" on public.attempts
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "본인 풀이 삭제" on public.attempts
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "본인 모의고사 조회" on public.mock_results
  for select to authenticated using (user_id = (select auth.uid()));
create policy "본인 모의고사 저장" on public.mock_results
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "본인 모의고사 삭제" on public.mock_results
  for delete to authenticated using (user_id = (select auth.uid()));

-- 조회용 뷰 (security_invoker: 조회하는 사람의 RLS 적용)
create view public.subject_counts with (security_invoker = true) as
  select subject, count(*)::int as count from public.questions group by subject;

create view public.subject_stats with (security_invoker = true) as
  select q.subject,
         count(*)::int as total,
         (count(*) filter (where a.is_correct))::int as correct
    from public.attempts a
    join public.questions q on q.id = a.question_id
   where a.user_id = auth.uid()
   group by q.subject;

-- 오답노트: 가장 최근 풀이가 틀린 문제. 다시 맞히면 목록에서 빠집니다.
create view public.wrong_notes with (security_invoker = true) as
  with latest as (
    select distinct on (question_id) question_id, selected, is_correct, created_at
      from public.attempts
     where user_id = auth.uid()
     order by question_id, created_at desc, id desc
  ), counts as (
    select question_id, (count(*) filter (where not is_correct))::int as wrong_count
      from public.attempts
     where user_id = auth.uid()
     group by question_id
  )
  select q.id, q.subject, q.passage, q.body, q.choices, q.answer, q.explanation,
         l.selected, l.created_at as last_at, c.wrong_count
    from latest l
    join counts c using (question_id)
    join public.questions q on q.id = l.question_id
   where not l.is_correct;

create function public.random_questions(p_subject text default null, p_limit int default 10)
returns setof public.questions
language sql volatile set search_path = '' as $$
  select * from public.questions
   where p_subject is null or subject = p_subject
   order by random()
   limit least(greatest(p_limit, 1), 200)
$$;

-- 모의고사 제출: 풀이 기록과 결과를 한 번에 저장
create function public.submit_mock(p_answers jsonb, p_duration_sec int)
returns public.mock_results
language plpgsql set search_path = '' as $$
declare
  result public.mock_results;
begin
  if auth.uid() is null then
    raise exception 'login required';
  end if;
  if jsonb_typeof(p_answers) is distinct from 'array'
     or jsonb_array_length(p_answers) not between 1 and 200 then
    raise exception 'answers must be an array of 1 to 200 items';
  end if;

  insert into public.attempts (question_id, selected, mode)
  select (a ->> 'question_id')::uuid, (a ->> 'selected')::smallint, 'mock'
    from jsonb_array_elements(p_answers) a;

  with graded as (
    select q.subject, coalesce((a ->> 'selected')::smallint = q.answer, false) as ok
      from jsonb_array_elements(p_answers) a
      join public.questions q on q.id = (a ->> 'question_id')::uuid
  ), per as (
    select subject, count(*)::int as total, (count(*) filter (where ok))::int as correct
      from graded group by subject
  )
  insert into public.mock_results (total, correct, duration_sec, by_subject)
  select sum(total), sum(correct), greatest(p_duration_sec, 0),
         jsonb_agg(jsonb_build_object('subject', subject, 'total', total, 'correct', correct)
                   order by subject)
    from per
  returning * into result;

  return result;
end $$;

-- Data API 권한: 새 Supabase 프로젝트는 명시적인 GRANT 가 필요합니다.
revoke all on public.questions, public.attempts, public.mock_results, public.admins,
              public.subject_counts, public.subject_stats, public.wrong_notes
  from anon, authenticated;
grant select, insert, update, delete on public.questions to authenticated;
grant select, insert, delete on public.attempts, public.mock_results to authenticated;
grant select on public.subject_counts, public.subject_stats, public.wrong_notes to authenticated;

revoke execute on function public.is_admin(), public.random_questions(text, int),
                          public.submit_mock(jsonb, int), public.grade_attempt()
  from public, anon;
grant execute on function public.is_admin(), public.random_questions(text, int),
                          public.submit_mock(jsonb, int)
  to authenticated;
