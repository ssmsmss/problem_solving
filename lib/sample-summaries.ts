import { splitSections } from "./summary.ts";
import type { Summary } from "./types.ts";

// 데모 모드에서 보여 주는 예시 요약 자료입니다. (직접 작성한 짧은 정리이며 교재 내용이 아닙니다.)
const sources: [subject: string, source: string, text: string][] = [
  [
    "데이터 이해",
    "예시 요약",
    `# DIKW 피라미드
데이터(Data) → 정보(Information) → 지식(Knowledge) → 지혜(Wisdom) 순으로 의미가 깊어집니다.
- 데이터: 가공하지 않은 사실 (예: A 카페 커피 4,000원)
- 정보: 데이터를 비교·가공해 얻은 의미 (예: A 카페가 더 싸다)
- 지식: 정보를 바탕으로 한 판단 (예: A 카페에서 사야겠다)
- 지혜: 지식을 넓혀 얻은 통찰 (예: 다른 상품도 A 카페가 쌀 것이다)

# 빅데이터의 특징
## 3V
규모(Volume), 다양성(Variety), 속도(Velocity)
## 5V
3V에 정확성(Veracity), 가치(Value)를 더합니다.

# 데이터 유형
- 정형 데이터: 행과 열이 정해진 데이터 (관계형 DB 테이블, 스프레드시트)
- 반정형 데이터: 구조 정보를 함께 담은 데이터 (JSON, XML, 로그)
- 비정형 데이터: 형태가 정해지지 않은 데이터 (사진, 음성, 자유 글)

# 비식별화 기법
- 가명처리: 이름 등을 다른 값으로 바꿈
- 총계처리: 개별 값 대신 합계나 평균을 씀
- 데이터 삭제: 식별 가능한 항목을 지움
- 범주화: 값을 구간으로 바꿈 (37세 → 30대)
- 데이터 마스킹: 일부를 가림 (홍길동 → 홍*동)`,
  ],
  [
    "데이터 분석 기획",
    "예시 요약",
    `# 분석 주제 유형
분석 대상(What)과 분석 방법(How)을 아는지에 따라 네 가지로 나눕니다.
- 대상 앎 + 방법 앎: 최적화(Optimization)
- 대상 앎 + 방법 모름: 솔루션(Solution)
- 대상 모름 + 방법 앎: 통찰(Insight)
- 대상 모름 + 방법 모름: 발견(Discovery)

# 분석 접근 방식
- 하향식(Top-down): 문제가 주어지고 해법을 찾음. 문제 탐색 → 정의 → 해결 방안 → 타당성 검토
- 상향식(Bottom-up): 문제를 모를 때 데이터를 먼저 보며 인사이트를 찾음. 비지도 학습을 주로 활용`,
  ],
  [
    "데이터 분석",
    "예시 요약",
    `# 기술 통계
## 대표값
평균, 중앙값, 최빈값. 이상값이 있으면 중앙값이 평균보다 안정적입니다.
## 산포도
분산, 표준편차, 범위, 사분위수 범위(IQR = Q3 - Q1)

# 상관 분석
- 피어슨 상관계수: 두 연속형 변수의 선형 관계, -1 ~ 1
- 스피어만 상관계수: 순위 기반, 비선형 단조 관계에도 사용

# 군집 분석
- 계층적 군집: 가까운 개체부터 묶어 나감 (덴드로그램)
- K-평균 군집: K개 중심을 정하고 가까운 중심에 배정한 뒤 중심을 다시 계산`,
  ],
];

export const SAMPLE_SUMMARIES: Summary[] = sources.flatMap(([subject, source, text]) =>
  splitSections(text, source).map((s, i) => ({
    id: `sample-summary-${subject}-${i}`,
    subject,
    source,
    title: s.title,
    body: s.body,
    sortOrder: i,
  })),
);
