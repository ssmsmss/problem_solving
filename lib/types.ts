export type Question = {
  id: string;
  subject: string;
  passage: string | null;
  body: string;
  choices: string[];
  answer: number; // 1~4
  explanation: string;
};

export type NewQuestion = Omit<Question, "id">;
export type Mode = "practice" | "wrong" | "mock" | "bookmark";
export type Answer = { questionId: string; selected: number | null };
export type SubjectCount = { subject: string; count: number };
export type SubjectStat = { subject: string; total: number; correct: number };
export type WrongItem = Question & { selected: number | null; wrongCount: number; lastAt: string };
export type MockResult = {
  id: string;
  total: number;
  correct: number;
  durationSec: number;
  bySubject: SubjectStat[];
  createdAt: string;
};

/** 요약 자료(이론 정리)의 한 항목 */
export type Summary = {
  id: string;
  subject: string;
  title: string;
  body: string; // 일반 텍스트, 줄바꿈 그대로 표시
};
export type NewSummary = Omit<Summary, "id">;
