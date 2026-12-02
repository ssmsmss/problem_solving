import { shuffle, summarize } from "./quiz.ts";
import { SAMPLE_SUMMARIES } from "./sample-summaries.ts";
import { SAMPLE_QUESTIONS } from "./sample.ts";
import { readBlocks } from "./blocks.ts";
import { matchQuestions, matchSummaries, withBody } from "./summary.ts";
import type { Store } from "./store.ts";
import type { Answer, MockResult, Mode, Question, SubjectStat, Summary, WrongItem } from "./types.ts";

type Saved = {
  questions: Question[];
  attempts: (Answer & { mode: Mode; at: string })[];
  mocks: MockResult[];
  bookmarks: string[]; // 최근에 추가한 것이 앞
  memos: Record<string, string>;
  extras: Record<string, string>;
  summaries?: Summary[]; // 아직 고친 적이 없으면 비어 있고 예시 자료를 보여 줌
};

const KEY = "quiz-demo-v1";
const empty = (): Saved => ({ questions: [], attempts: [], mocks: [], bookmarks: [], memos: {}, extras: {} });

/** Supabase 설정 전에 화면을 확인하기 위한 브라우저 저장소 구현 */
export function demoStore(): Store {
  let memory = empty();
  const load = (): Saved => {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? { ...empty(), ...JSON.parse(raw) } : memory;
    } catch {
      return memory;
    }
  };
  const save = (data: Saved): boolean => {
    memory = data;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch {
      return false; // 저장이 막힌 환경에서는 메모리에만 보관
    }
  };
  const putText = (field: "memos" | "extras", questionId: string, body: string) => {
    const data = load();
    const texts = { ...data[field] };
    if (body.trim() === "") delete texts[questionId];
    else texts[questionId] = body;
    if (!save({ ...data, [field]: texts })) throw new Error("브라우저 저장 공간에 쓸 수 없습니다.");
  };
  // 직접 올린 문제가 있으면 예시 문제 대신 사용
  const bank = (data = load()) => (data.questions.length ? data.questions : SAMPLE_QUESTIONS);

  // 처음 고칠 때 예시 자료를 복사해 두고, 그 뒤로는 저장된 목록을 씁니다.
  // 이전 버전에서 저장한 항목(blocks 없음)은 글 블록 하나로 읽습니다.
  const notes = (data = load()): Summary[] =>
    (data.summaries ?? SAMPLE_SUMMARIES).map((s) => ({ ...s, blocks: readBlocks(s.blocks, s.body ?? "") }));
  const saveNotes = (data: Saved, summaries: Summary[]) => {
    if (!save({ ...data, summaries })) throw new Error("브라우저 저장 공간에 쓸 수 없습니다.");
  };
  const findNote = (list: Summary[], id: string) => {
    const i = list.findIndex((s) => s.id === id);
    if (i === -1) throw new Error("항목을 찾지 못했습니다. 이미 삭제되었는지 확인하세요.");
    return i;
  };

  return {
    async searchSummaries(query, subject) {
      return matchSummaries(notes(), query, subject);
    },
    async searchQuestions(query) {
      return matchQuestions(bank(), query);
    },
    async addSummary(item) {
      const data = load();
      const added = { ...withBody(item), id: `local-summary-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
      saveNotes(data, [...notes(data), added]);
      return added;
    },
    async updateSummary(id, item) {
      const data = load();
      const list = [...notes(data)];
      list[findNote(list, id)] = { ...withBody(item), id };
      saveNotes(data, list);
    },
    // 브라우저 저장 공간이 작아 데모 모드에서는 이미지를 쓰지 않습니다.
    imagesEnabled: false,
    async uploadImage() {
      throw new Error("이미지는 Supabase를 연결한 뒤 올릴 수 있습니다.");
    },
    async deleteImages() {},
    async imageUrls() {
      return {};
    },
    async deleteSummary(id) {
      const data = load();
      const list = notes(data);
      findNote(list, id);
      saveNotes(data, list.filter((s) => s.id !== id));
    },
    async bookmarkIds() {
      return load().bookmarks;
    },
    async setBookmark(questionId, on) {
      const data = load();
      const rest = data.bookmarks.filter((id) => id !== questionId);
      save({ ...data, bookmarks: on ? [questionId, ...rest] : rest });
    },
    async bookmarkedQuestions() {
      const data = load();
      const byId = new Map(bank(data).map((q) => [q.id, q]));
      return data.bookmarks.flatMap((id) => byId.get(id) ?? []);
    },
    async getMemo(questionId) {
      return load().memos[questionId] ?? "";
    },
    async saveMemo(questionId, body) {
      putText("memos", questionId, body);
    },
    async getExtra(questionId) {
      return load().extras[questionId] ?? "";
    },
    async saveExtra(questionId, body) {
      putText("extras", questionId, body);
    },
    async subjectCounts() {
      const counts = new Map<string, number>();
      for (const q of bank()) counts.set(q.subject, (counts.get(q.subject) ?? 0) + 1);
      return [...counts].map(([subject, count]) => ({ subject, count })).sort((a, b) => a.subject.localeCompare(b.subject, "ko"));
    },
    async randomQuestions(subject, limit) {
      return shuffle(bank().filter((q) => !subject || q.subject === subject)).slice(0, limit);
    },
    async saveAttempt(answer, mode) {
      const data = load();
      data.attempts.push({ ...answer, mode, at: new Date().toISOString() });
      save(data);
    },
    async submitMock(questions, answers, durationSec) {
      const data = load();
      const at = new Date().toISOString();
      data.attempts.push(...answers.map((a) => ({ ...a, mode: "mock" as const, at })));
      const bySubject = summarize(questions, answers);
      data.mocks.unshift({
        id: `${Date.now()}`,
        total: questions.length,
        correct: bySubject.reduce((sum, s) => sum + s.correct, 0),
        durationSec,
        bySubject,
        createdAt: at,
      });
      data.mocks = data.mocks.slice(0, 20);
      save(data);
    },
    async wrongNotes() {
      const data = load();
      const byId = new Map(bank(data).map((q) => [q.id, q]));
      const notes = new Map<string, WrongItem>();
      const wrongCounts = new Map<string, number>();
      for (const a of data.attempts) {
        const q = byId.get(a.questionId);
        if (!q) continue;
        if (a.selected === q.answer) {
          notes.delete(q.id);
        } else {
          const wrongCount = (wrongCounts.get(q.id) ?? 0) + 1;
          wrongCounts.set(q.id, wrongCount);
          notes.delete(q.id);
          notes.set(q.id, { ...q, selected: a.selected, wrongCount, lastAt: a.at });
        }
      }
      return [...notes.values()].reverse();
    },
    async subjectStats() {
      const data = load();
      const byId = new Map(bank(data).map((q) => [q.id, q]));
      const stats = new Map<string, SubjectStat>();
      for (const a of data.attempts) {
        const q = byId.get(a.questionId);
        if (!q) continue;
        const s = stats.get(q.subject) ?? { subject: q.subject, total: 0, correct: 0 };
        s.total += 1;
        if (a.selected === q.answer) s.correct += 1;
        stats.set(q.subject, s);
      }
      return [...stats.values()].sort((a, b) => a.subject.localeCompare(b.subject, "ko"));
    },
    async mockResults() {
      return load().mocks;
    },
    async resetProgress() {
      save({ ...load(), attempts: [], mocks: [] });
    },
    async importQuestions(questions) {
      const data = load();
      const key = (q: Omit<Question, "id">) => JSON.stringify([q.subject, q.passage, q.body, q.choices]);
      const map = new Map(data.questions.map((q) => [key(q), q]));
      questions.forEach((q, i) => {
        map.set(key(q), { ...q, id: map.get(key(q))?.id ?? `local-${Date.now()}-${i}` });
      });
      save({ ...data, questions: [...map.values()] });
      return questions.length;
    },
  };
}
