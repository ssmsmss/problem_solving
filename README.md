# 풀이노트

4지선다 문제풀이 웹 앱입니다. Next.js로 만들고, Vercel에 배포하며, 데이터는 Supabase, 코드는 GitHub에서 관리합니다.

| 화면 | 기능 |
|---|---|
| 문제 풀기 | 과목별 또는 전체 랜덤 10문제, 즉시 채점과 해설, 숫자키·Enter 단축키 |
| 모의고사 | 문항 수와 제한 시간 선택, 시간 종료 시 자동 제출, 과목별 점수 |
| 오답노트 | 가장 최근에 틀린 문제 모음, 다시 맞히면 목록에서 제외 |
| 북마크 | 표시한 문제만 모아 과목별로 다시 풀기 |
| 메모와 추가 해설 | 채점 후 표시. 메모는 본인만 보며 자동 저장, 추가 해설은 관리자가 작성하고 모두 조회 |
| 학습 통계 | 과목별 정답률, 보완할 과목, 모의고사 기록 |
| 이론 검색 | 요약 자료와 문제·해설에서 키워드 검색, 찾은 단어 강조 |
| 문제 등록 | CSV 파일 또는 엑셀 복사·붙여넣기 (관리자) |
| 요약 자료 등록 | 과목·제목과 글·표·상자·이미지 블록으로 한 항목씩 추가, 수정, 삭제 (관리자) |

Supabase 설정값이 없으면 **데모 모드**로 동작합니다. 예시 문제 15개를 사용하고, 기록은 브라우저에만 저장됩니다.

## 1. GitHub에 올리기

1. GitHub에서 빈 저장소를 만듭니다. 문제나 설정을 공개하고 싶지 않다면 Private을 선택합니다.
2. 압축을 푼 폴더에서 실행합니다.

```bash
git init
git add .
git commit -m "첫 버전"
git branch -M main
git remote add origin https://github.com/<계정>/<저장소>.git
git push -u origin main
```

`.github` 폴더처럼 점(.)으로 시작하는 파일도 함께 올라가야 합니다. 웹 화면에서 끌어다 올리면 빠질 수 있으니 git 명령이나 GitHub Desktop을 권장합니다.

## 2. Vercel에 배포하기 (화면 초안 확인)

1. [vercel.com](https://vercel.com)에서 **Add New > Project**를 누르고 위 저장소를 가져옵니다.
2. 설정을 바꾸지 않고 **Deploy**를 누릅니다.
3. 발급된 주소에서 데모 모드로 화면을 확인합니다.

## 3. Supabase 연결하기

1. [supabase.com](https://supabase.com)에서 프로젝트를 만듭니다.
2. **SQL Editor**에서 `supabase/migrations/` 폴더의 파일을 번호 순서대로(`0001` → `0002` → `0003` → `0004`) 실행합니다. 각 파일은 한 번만 실행합니다. 이미 실행한 파일은 건너뛰고 새 번호만 실행합니다.
3. **Project Settings > API Keys**에서 Project URL과 **publishable** 키를 복사합니다.
4. Vercel 프로젝트의 **Settings > Environment Variables**에 추가한 뒤 **Redeploy**합니다.

| 이름 | 값 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable 키 (`sb_publishable_...`) |

> secret(`sb_secret_...`) 또는 service_role 키는 넣지 마세요. 브라우저에 공개됩니다.

5. Supabase **Authentication > URL Configuration**에서 Site URL을 Vercel 주소로 바꾸고, Redirect URLs에 `https://<주소>/login`을 추가합니다.
6. 이메일 확인 설정: Supabase 기본 메일 발송은 제한이 큽니다. 혼자 또는 소수가 쓴다면 **Authentication**의 Email 설정에서 *Confirm email*을 끄고, 여러 사람에게 확인 메일을 보내려면 SMTP를 따로 연결하세요.

## 4. 관리자 지정과 문제 등록

1. 배포된 사이트에서 회원가입합니다.
2. Supabase SQL Editor에서 본인 이메일로 실행합니다.

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'you@example.com';
```

3. 사이트를 새로고침하면 **문제 등록** 메뉴가 보입니다.
4. 엑셀에서 아래 열 이름을 첫 줄에 두고 복사해 붙여넣거나, CSV 파일을 선택합니다. 양식은 `public/question-template.csv`입니다.

| 과목 | 문제 | 지문 | 보기1 | 보기2 | 보기3 | 보기4 | 정답 | 해설 |
|---|---|---|---|---|---|---|---|---|
| 필수 | 필수 | 선택 | 필수 | 필수 | 필수 | 필수 | 1~4 | 선택 |

- 과목·문제·지문·보기가 모두 같은 문제를 다시 올리면 정답과 해설만 갱신됩니다.
- 문제나 보기 내용을 고쳐서 다시 올리면 **새 문제로 추가**됩니다. 오타 수정과 삭제는 Supabase **Table Editor**의 `questions` 표에서 하세요.
- 이미지가 들어가는 문제는 아직 지원하지 않습니다.

## 요약 자료 등록과 이론 검색

1. 관리자 계정으로 **요약 자료 등록** 메뉴를 엽니다.
2. **과목**과 **제목**을 적고, 내용은 아래 블록을 원본 순서대로 쌓습니다. 블록마다 ▲▼로 순서를 바꾸고 ✕로 뺍니다.

| 블록 | 입력 | 보기 |
|---|---|---|
| 글 | 일반 텍스트 | 줄바꿈 그대로 |
| 표 | 칸에 직접 입력하거나, 엑셀·한글 표를 복사해 칸에 붙여넣기. 첫 줄은 머리글 | 파란 머리글 줄의 표. 휴대폰에서 넓으면 표만 좌우로 밀림 |
| 상자 | 종류(TIP·핵심·주의), 제목, 내용 | 색 테두리 상자 |
| 이미지 | 파일 선택, 또는 캡처 후 편집 영역에서 Ctrl+V. 설명은 선택 | 제자리에 크게, 누르면 화면 가득 보기(좌우 넘김·원본 크기) |

- 이미지는 한 항목에 5장까지이며, 올릴 때 긴 변 2000px 이하로 줄입니다. Supabase를 연결해야 쓸 수 있습니다(데모 모드에서는 꺼짐).
- 항목을 지우거나 수정하면서 뺀 이미지는 보관함에서도 지웁니다.
- 글·표·상자 내용과 이미지 설명은 검색에 걸립니다. 이미지 안의 글자는 검색되지 않으니, 중요한 단어는 이미지 설명에 적어 두세요.
- 표 칸 병합은 지원하지 않습니다. 묶인 칸은 같은 값을 칸마다 적습니다.
- **이론 검색** 화면에서는 요약 자료와 문제·지문·보기·해설을 함께 찾습니다. 여러 단어를 띄어 쓰면 모두 들어간 항목만 보여 줍니다.

## 메모와 추가 해설 보관

- Supabase를 연결해야 DB에 보관됩니다. 데모 모드에서는 브라우저 데이터를 지우면 사라집니다.
- 메모나 추가 해설이 있는 문제는 삭제되지 않습니다. 꼭 지워야 하면 해당 `memos`, `extra_explanations` 행을 먼저 지웁니다.
- 학습 기록 초기화는 북마크, 메모, 추가 해설을 지우지 않습니다.
- 계정을 삭제하면 그 계정의 메모와 북마크가, Supabase 프로젝트를 삭제하면 전부 사라집니다. 중요한 내용은 `memos`, `extra_explanations` 표를 CSV로 내보내 백업하세요.
- 저장하지 못한 입력은 브라우저에 임시 보관했다가 같은 문제를 다시 열면 복구합니다.

## 휴대폰에 앱으로 설치

Vercel에 배포한 주소를 휴대폰에서 열고 설치합니다.

- iPhone(Safari): 공유 버튼 > **홈 화면에 추가**
- Android(Chrome): 메뉴 > **홈 화면에 추가** 또는 **앱 설치**

인터넷 연결이 필요하며 오프라인 풀이는 지원하지 않습니다.

## 공개 범위

로그인한 사용자는 누구나 모든 문제와 정답을 읽을 수 있습니다. 정해진 사람만 쓰게 하려면 필요한 계정을 만든 뒤 Supabase 인증 설정에서 **신규 가입 허용**을 끄세요. 풀이 기록과 오답노트는 본인만 볼 수 있습니다.

## 유지관리 흐름

1. 새 브랜치에서 수정하고 GitHub에 올립니다.
2. Pull Request를 만들면 GitHub Actions가 테스트와 빌드를 확인하고, Vercel이 미리보기 주소를 만듭니다.
3. 확인 후 `main`에 병합하면 자동으로 배포됩니다.

미리보기에도 같은 환경 변수를 쓰면 **운영 데이터베이스를 함께 사용**합니다. 분리하려면 Supabase 프로젝트를 하나 더 만들어 Vercel의 Preview 환경 변수에 넣으세요.

DB 구조를 바꿀 때는 기존 파일을 고치지 말고 `supabase/migrations/0002_설명.sql`을 추가해 SQL Editor에서 실행합니다.

`package-lock.json`은 커밋되어 있고 CI는 `npm ci`로 항상 같은 버전을 설치합니다. 패키지를 바꾸면 `npm install` 후 바뀐 lock 파일도 함께 커밋하세요.

## 내 컴퓨터에서 실행

Node.js 22 이상이 필요합니다.

```bash
npm install
cp .env.example .env.local   # Supabase 값을 넣거나 비워 두면 데모 모드
npm run dev                  # http://localhost:3000
npm test
npm run build
```

## 폴더 구조

```
app/                 화면 (홈, solve, mock, wrong, bookmarks, stats, theory, login, admin, admin/summaries)
components/          메뉴, 문제 카드, 풀이 진행 등 공통 부품
lib/                 채점·배분 로직, 파일 읽기, 데이터 저장(Supabase/데모)
supabase/migrations/ 데이터베이스 구조와 접근 권한
public/              CSV 양식
tests/               로직 테스트
```
