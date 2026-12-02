-- 요약 자료 블록(글·표·상자·이미지)과 이미지 보관함
-- 0003 을 실행한 뒤 SQL Editor 에서 한 번 실행합니다.

-- 1. 내용 블록 칸 추가. 이미 등록한 항목은 내용 전체를 글 블록 하나로 옮깁니다.
--    body 는 검색·미리보기용 글(블록 글을 합친 것)로 계속 씁니다.
alter table public.summaries add column blocks jsonb not null default '[]'::jsonb;

alter table public.summaries disable trigger summaries_touch; -- 옮기는 동안 수정 시각을 바꾸지 않음
update public.summaries
   set blocks = jsonb_build_array(jsonb_build_object('type', 'text', 'text', body))
 where blocks = '[]'::jsonb;
alter table public.summaries enable trigger summaries_touch;

-- 이미지만 있는 항목도 있을 수 있어 body 의 '빈 글 금지'를 풀고 길이 상한만 둡니다.
alter table public.summaries drop constraint summaries_body_check;
alter table public.summaries add constraint summaries_body_check check (length(body) <= 60000);

create function public.summary_image_count(p_blocks jsonb) returns int
language sql immutable set search_path = '' as $$
  select count(*)::int from jsonb_array_elements(p_blocks) b where b ->> 'type' = 'image'
$$;

alter table public.summaries add constraint summaries_blocks_check check (
  jsonb_typeof(blocks) = 'array'
  and jsonb_array_length(blocks) between 1 and 60
  and public.summary_image_count(blocks) <= 5
);

revoke execute on function public.summary_image_count(jsonb) from public, anon;
grant execute on function public.summary_image_count(jsonb) to authenticated;

-- 2. 이미지 보관함 (비공개). 로그인 사용자는 보기만, 관리자는 올리기·지우기.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('summary-images', 'summary-images', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy "로그인 사용자는 요약 이미지 조회" on storage.objects
  for select to authenticated using (bucket_id = 'summary-images');
create policy "관리자만 요약 이미지 등록" on storage.objects
  for insert to authenticated with check (bucket_id = 'summary-images' and public.is_admin());
create policy "관리자만 요약 이미지 수정" on storage.objects
  for update to authenticated
  using (bucket_id = 'summary-images' and public.is_admin())
  with check (bucket_id = 'summary-images' and public.is_admin());
create policy "관리자만 요약 이미지 삭제" on storage.objects
  for delete to authenticated using (bucket_id = 'summary-images' and public.is_admin());
