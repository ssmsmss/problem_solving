import type {
  Answer,
  MockResult,
  Mode,
  NewQuestion,
  NewSummary,
  Question,
  SubjectCount,
  SubjectStat,
  Summary,
  SummarySource,
  WrongItem,
} from "./types.ts";
import { demoStore } from "./store-demo.ts";
import { supabaseStore } from "./store-supabase.ts";
import { supabase } from "./supabase.ts";

export interface Store {
  subjectCounts(): Promise<SubjectCount[]>;
  randomQuestions(subject: string | null, limit: number): Promise<Question[]>;
  saveAttempt(answer: Answer, mode: Mode): Promise<void>;
  submitMock(questions: Question[], answers: Answer[], durationSec: number): Promise<void>;
  wrongNotes(): Promise<WrongItem[]>;
  subjectStats(): Promise<SubjectStat[]>;
  mockResults(): Promise<MockResult[]>;
  resetProgress(): Promise<void>;
  importQuestions(questions: NewQuestion[]): Promise<number>;
  bookmarkIds(): Promise<string[]>;
  setBookmark(questionId: string, on: boolean): Promise<void>;
  bookmarkedQuestions(): Promise<Question[]>;
  /** 빈 문자열은 메모 없음 */
  getMemo(questionId: string): Promise<string>;
  saveMemo(questionId: string, body: string): Promise<void>;
  getExtra(questionId: string): Promise<string>;
  saveExtra(questionId: string, body: string): Promise<void>;
  /** 빈 검색어는 전체 목록 (과목 필터만 적용) */
  searchSummaries(query: string, subject: string | null): Promise<Summary[]>;
  searchQuestions(query: string): Promise<Question[]>;
  summarySources(): Promise<SummarySource[]>;
  /** 같은 과목·자료 이름의 기존 항목을 지우고 새로 저장 */
  replaceSummaries(subject: string, source: string, items: NewSummary[]): Promise<number>;
  deleteSummaries(subject: string, source: string): Promise<void>;
}

export const store: Store = supabase ? supabaseStore(supabase) : demoStore();
