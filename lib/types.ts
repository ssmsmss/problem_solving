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

/** 요약 자료의 한 항목 (# 제목 하나) */
export type Summary = {
  id: string;
  subject: string;
  source: string; // 자료 이름. 같은 과목·자료 이름으로 다시 올리면 통째로 교체
  title: string;
  body: string;
  sortOrder: number;
};
export type NewSummary = Omit<Summary, "id">;
export type SummarySource = { subject: string; source: string; count: number };
