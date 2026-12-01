-- 북마크, 문제별 메모, 추가 해설
-- 0001_init.sql 을 실행한 뒤 SQL Editor 에서 한 번 실행합니다.

alter table public.attempts drop constraint attempts_mode_check;
alter table public.attempts add constraint attempts_mode_check
  check (mode in ('practice', 'wrong', 'mock', 'bookmark'));

create table public.bookmarks (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index bookmarks_question_idx on public.bookmarks (question_id);

-- on delete restrict: 메모가 있는 문제는 삭제되지 않습니다.
create table public.memos (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete restrict,
  body        text not null check (length(body) between 1 and 10000),
  updated_at  timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index memos_question_idx on public.memos (question_id);

-- 원본 해설(questions.explanation)은 그대로 두고 보완 내용을 따로 저장
create table public.extra_explanations (
  question_id uuid primary key references public.questions (id) on delete restrict,
  body        text not null check (length(body) between 1 and 10000),
  updated_at  timestamptz not null default now()
);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger memos_touch before update on public.memos
  for each row execute function public.touch_updated_at();
create trigger extra_explanations_touch before update on public.extra_explanations
  for each row execute function public.touch_updated_at();

alter table public.bookmarks          enable row level security;
alter table public.memos              enable row level security;
alter table public.extra_explanations enable row level security;

create policy "본인 북마크 조회" on public.bookmarks
  for select to authenticated using (user_id = (select auth.uid()));
create policy "본인 북마크 저장" on public.bookmarks
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "본인 북마크 삭제" on public.bookmarks
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "본인 메모" on public.memos
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "로그인 사용자는 추가 해설 조회" on public.extra_explanations
  for select to authenticated using (true);
create policy "관리자만 추가 해설 등록" on public.extra_explanations
  for insert to authenticated with check (public.is_admin());
create policy "관리자만 추가 해설 수정" on public.extra_explanations
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "관리자만 추가 해설 삭제" on public.extra_explanations
  for delete to authenticated using (public.is_admin());

revoke all on public.bookmarks, public.memos, public.extra_explanations from anon, authenticated;
grant select, insert, delete on public.bookmarks to authenticated;
grant select, insert, update, delete on public.memos, public.extra_explanations to authenticated;
revoke execute on function public.touch_updated_at() from public, anon;
