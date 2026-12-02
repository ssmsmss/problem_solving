-- 요약 자료(이론) 저장과 검색
-- 0001, 0002 를 실행한 뒤 SQL Editor 에서 한 번 실행합니다.

-- 과목·제목·내용으로 된 이론 정리 항목. 관리자가 화면에서 한 항목씩 추가·수정·삭제합니다.
create table public.summaries (
  id         uuid primary key default gen_random_uuid(),
  subject    text not null check (length(trim(subject)) between 1 and 100),
  title      text not null check (length(trim(title)) between 1 and 200),
  body       text not null check (length(trim(body)) > 0 and length(body) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index summaries_subject_idx on public.summaries (subject, created_at);

-- touch_updated_at() 은 0002 에서 만든 함수입니다.
create trigger summaries_touch before update on public.summaries
  for each row execute function public.touch_updated_at();

alter table public.summaries enable row level security;

create policy "로그인 사용자는 요약 자료 조회" on public.summaries
  for select to authenticated using (true);
create policy "관리자만 요약 자료 등록" on public.summaries
  for insert to authenticated with check (public.is_admin());
create policy "관리자만 요약 자료 수정" on public.summaries
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "관리자만 요약 자료 삭제" on public.summaries
  for delete to authenticated using (public.is_admin());

-- 검색어를 공백으로 나눈 단어 목록 (소문자, 중복 제거, 최대 8개)
create function public.search_terms(p_query text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(t), '{}')
    from (select distinct t
            from unnest(regexp_split_to_array(lower(trim(coalesce(p_query, ''))), '\s+')) t
           where t <> ''
           limit 8) x
$$;

-- 모든 단어가 제목이나 내용에 들어간 항목. 제목에서 찾은 단어가 많을수록 앞에 둡니다.
-- 검색어가 비면 전체 목록(최대 1000개)을 과목, 등록 순서로 돌려줍니다.
-- 한국어 부분 일치를 위해 position()으로 찾습니다. 자료가 수만 건을 넘으면 pg_trgm 색인을 검토합니다.
create function public.search_summaries(p_query text default '', p_subject text default null)
returns setof public.summaries
language sql stable set search_path = '' as $$
  with q as (select public.search_terms(p_query) as terms)
  select s.*
    from public.summaries s, q
   where (p_subject is null or s.subject = p_subject)
     and not exists (
       select 1 from unnest(q.terms) t
        where position(t in lower(s.title || chr(10) || s.body)) = 0)
   order by (select count(*) from unnest(q.terms) t where position(t in lower(s.title)) > 0) desc,
            s.subject, s.created_at, s.id
   limit case when cardinality(public.search_terms(p_query)) = 0 then 1000 else 100 end
$$;

-- 문제, 지문, 보기, 해설에서 찾기
create function public.search_questions(p_query text)
returns setof public.questions
language sql stable set search_path = '' as $$
  with q as (select public.search_terms(p_query) as terms)
  select x.*
    from public.questions x, q
   where cardinality(q.terms) > 0
     and not exists (
       select 1 from unnest(q.terms) t
        where position(t in lower(x.body || chr(10) || coalesce(x.passage, '') || chr(10)
                                  || array_to_string(x.choices, chr(10)) || chr(10) || x.explanation)) = 0)
   order by x.subject, x.created_at
   limit 30
$$;

revoke all on public.summaries from anon, authenticated;
grant select, insert, update, delete on public.summaries to authenticated;

revoke execute on function public.search_terms(text), public.search_summaries(text, text),
                          public.search_questions(text)
  from public, anon;
grant execute on function public.search_terms(text), public.search_summaries(text, text),
                          public.search_questions(text)
  to authenticated;
