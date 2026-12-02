import type { Block } from "./blocks.ts";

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

/** 요약 자료(이론 정리)의 한 항목. 내용은 글·표·상자·이미지 블록을 순서대로 쌓은 것입니다. */
export type Summary = {
  id: string;
  subject: string;
  title: string;
  blocks: Block[];
  body: string; // 검색·미리보기용으로 블록 글을 합친 것 (blocksToText)
};
export type NewSummary = { subject: string; title: string; blocks: Block[] };
