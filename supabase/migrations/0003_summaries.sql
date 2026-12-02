-- 요약 자료(이론) 저장과 검색
-- 0001, 0002 를 실행한 뒤 SQL Editor 에서 한 번 실행합니다.

-- 자료 하나를 '#' 제목 기준으로 나눈 항목들. 같은 과목·자료 이름으로 다시 올리면 통째로 교체합니다.
create table public.summaries (
  id         uuid primary key default gen_random_uuid(),
  subject    text not null check (length(trim(subject)) > 0),
  source     text not null check (length(trim(source)) > 0),
  title      text not null check (length(trim(title)) > 0),
  body       text not null check (length(body) between 1 and 20000),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index summaries_source_idx on public.summaries (subject, source, sort_order);

alter table public.summaries enable row level security;

create policy "로그인 사용자는 요약 자료 조회" on public.summaries
  for select to authenticated using (true);
create policy "관리자만 요약 자료 등록" on public.summaries
  for insert to authenticated with check (public.is_admin());
create policy "관리자만 요약 자료 수정" on public.summaries
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "관리자만 요약 자료 삭제" on public.summaries
  for delete to authenticated using (public.is_admin());

-- 등록된 자료 목록 (관리 화면용)
create view public.summary_sources with (security_invoker = true) as
  select subject, source, count(*)::int as count
    from public.summaries
   group by subject, source;

-- 검색어를 공백으로 나눈 단어 목록 (소문자, 중복 제거, 최대 8개)
create function public.search_terms(p_query text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(t), '{}')
    from (select distinct t
            from unnest(regexp_split_to_array(lower(trim(coalesce(p_query, ''))), '\s+')) t
           where t <> ''
           limit 8) x
$$;

-- 모든 단어가 제목이나 본문에 들어간 항목. 제목에서 찾은 단어가 많을수록 앞에 둡니다.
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
            s.subject, s.source, s.sort_order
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

-- 같은 과목·자료 이름의 항목을 지우고 새로 저장 (한 트랜잭션)
create function public.replace_summaries(p_subject text, p_source text, p_items jsonb)
returns int
language plpgsql set search_path = '' as $$
declare
  n int;
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 2000 then
    raise exception 'items must be an array of up to 2000 items';
  end if;

  delete from public.summaries where subject = p_subject and source = p_source;

  insert into public.summaries (subject, source, title, body, sort_order)
  select p_subject, p_source, i ->> 'title', i ->> 'body', coalesce((i ->> 'sort_order')::int, 0)
    from jsonb_array_elements(p_items) i;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on public.summaries, public.summary_sources from anon, authenticated;
grant select, insert, update, delete on public.summaries to authenticated;
grant select on public.summary_sources to authenticated;

revoke execute on function public.search_terms(text), public.search_summaries(text, text),
                          public.search_questions(text), public.replace_summaries(text, text, jsonb)
  from public, anon;
grant execute on function public.search_terms(text), public.search_summaries(text, text),
                          public.search_questions(text), public.replace_summaries(text, text, jsonb)
  to authenticated;
