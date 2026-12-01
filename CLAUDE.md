# 풀이노트: 작업 인수인계

사용자와는 한국어로 대화합니다.

## 목표
4지선다 문제풀이 웹 앱. Vercel 배포, 데이터는 Supabase, 유지관리는 GitHub.
화면 구성과 풀이 흐름은 https://www.sqldpass.com/learn/adsp 를 참고했습니다. 해당 사이트의 문제, 로고, 디자인은 복사하지 않습니다.

## 사용자 요구사항
- 문제는 사용자가 가진 자료를 사용 (아직 전달받지 않음)
- 문제 풀기(즉시 채점, 해설), 오답노트, 모의고사, 학습 통계
- 링크로 바로 사용
- 북마크, 북마크 문제풀이, 문제별 메모(사라지지 않아야 함), 해설 보완 작성 → 구현함
- 문제를 PDF로 한 번에 업로드하고 싶음 (아래 "다음 작업")

## 현재 상태
- Next.js(App Router, 클라이언트 컴포넌트 위주) + supabase-js. 화면, DB 스키마, CSV/엑셀 등록까지 작성함
- Supabase 환경 변수가 없으면 데모 모드 (lib/store-demo.ts)
- 0002 마이그레이션: bookmarks, memos, extra_explanations. 추가 해설은 "관리자 작성, 모두 조회"로 구현 (사용자에게 다르게 원하는지 확인 가능)
- 메모와 추가 해설이 있는 문제는 `on delete restrict`로 삭제 차단
- 홈 화면 설치용 manifest와 아이콘 추가 (오프라인 미지원)
- GitHub 저장소(ssmsmss/problem_solving) 최상위에 업로드함. Vercel 배포, Supabase 프로젝트 연결은 아직 안 함
- 설치와 설정 순서는 README.md 참고

## 검증 범위
- 확인: `tests/logic.test.ts` 7개 통과
- 확인: 마이그레이션 SQL(0001, 0002)의 채점, RLS, 권한을 auth 스키마를 흉내 낸 로컬 Postgres 16에서 시험
- 확인: 데모 모드 화면 흐름을 next/link, next/navigation 대체 코드와 esbuild로 묶어 브라우저에서 시험
- 확인: `npm ci`, `npm test`, `npm run typecheck`, `npm run build` 통과 (Node 22, Next.js 16.4.6). package-lock.json 커밋, CI는 `npm ci` 사용
- **미확인: Supabase 연결, Vercel 배포**

## 다음 작업
1. Vercel 배포, Supabase 설정 (계정 작업은 사용자 확인 후 진행)
2. PDF 일괄 업로드 (보류: 현재 사용자에게 PDF 없음. 설계만 제안했고 확정 전. 실제 PDF 샘플과 업로드 빈도를 먼저 확인)
   - PDF를 브라우저에서 Supabase Storage 비공개 버킷으로 직접 업로드, 작업 상태 기록
   - 서버에서 5~10쪽 단위(1쪽 겹침)로 나눠 Claude API로 구조화 추출
   - 임시 테이블에 저장, 보기 4개/정답 누락/번호 빠짐/중복 검사
   - 관리자가 원본과 비교해 검수한 문제만 `questions`에 게시
   - 정답이 PDF에 없으면 추측하지 않고 빈칸, 별도 정답표는 과목+번호로 연결
   - 그림, 표, 수식 문제는 '확인 필요' 표시 (이미지 표시는 현재 미지원)
   - PDF가 몇 개뿐이면 개발 대신 CSV로 변환해 등록하는 대안도 제안함

## 규칙
- secret/service_role 키와 API 키는 커밋하지 않고, `NEXT_PUBLIC_` 변수에 넣지 않음
- DB 변경은 새 마이그레이션 파일로 추가 (0001을 이미 실행한 뒤에는 수정하지 않음)
- 새 테이블에는 RLS 정책과 명시적 GRANT를 함께 작성
- 커밋과 푸시는 사용자가 요청할 때만
