import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { decodeText, parseTable, toQuestions } from "../lib/import.ts";
import { allocate, formatTime, summarize } from "../lib/quiz.ts";
import { SAMPLE_QUESTIONS } from "../lib/sample.ts";
import { demoStore } from "../lib/store-demo.ts";
import { SAMPLE_SUMMARIES } from "../lib/sample-summaries.ts";
import { checkSummary, highlight, matchQuestions, matchSummaries, snippet } from "../lib/summary.ts";

test("문항 배분은 요청 수와 보유 수를 넘지 않는다", () => {
  const counts = [{ subject: "가", count: 5 }, { subject: "나", count: 5 }, { subject: "다", count: 10 }];
  for (const n of [1, 7, 10, 20, 99]) {
    const out = allocate(counts, n);
    assert.equal(out.reduce((s, c) => s + c.count, 0), Math.min(n, 20));
    for (const c of out) assert.ok(c.count <= counts.find((x) => x.subject === c.subject)!.count);
  }
});

test("채점과 시간 표시", () => {
  const qs = SAMPLE_QUESTIONS.slice(0, 2);
  const stats = summarize(qs, [{ questionId: qs[0].id, selected: qs[0].answer }, { questionId: qs[1].id, selected: null }]);
  assert.deepEqual(stats, [{ subject: qs[0].subject, total: 2, correct: 1 }]);
  assert.equal(formatTime(125), "02:05");
});

test("CSV 양식 파일을 읽는다", () => {
  const buf = readFileSync(new URL("../public/question-template.csv", import.meta.url));
  const { questions, errors } = toQuestions(parseTable(decodeText(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer)));
  assert.deepEqual(errors, []);
  assert.equal(questions[0].passage, "2, 4, 9");
  assert.equal(questions[0].answer, 2);
});

test("엑셀 붙여넣기: 줄바꿈, 따옴표, 원문자 정답, 잘못된 행", () => {
  const head = "과목\t문제\t지문\t보기1\t보기2\t보기3\t보기4\t정답\t해설";
  const text = `${head}\r\nA\t"첫 줄\n둘째 줄"\t\t"예" 라고 답\tb\tc\td\t③\t\r\nA\t문제2\t\ta\tb\tc\td\t5\t\r\n`;
  const { questions, errors } = toQuestions(parseTable(text));
  assert.equal(questions.length, 1);
  assert.equal(questions[0].body, "첫 줄\n둘째 줄");
  assert.equal(questions[0].choices[0], '"예" 라고 답');
  assert.equal(questions[0].answer, 3);
  assert.equal(errors.length, 1);
});

test("EUC-KR CSV 도 읽는다", () => {
  const bytes = new Uint8Array([0xb0, 0xfa, 0xb8, 0xf1]); // "과목"
  assert.equal(decodeText(bytes.buffer), "과목");
});

test("오답은 다시 맞히면 사라진다", async () => {
  const store = demoStore();
  const q = SAMPLE_QUESTIONS[0];
  const wrong = q.answer === 1 ? 2 : 1;
  await store.saveAttempt({ questionId: q.id, selected: wrong }, "practice");
  await store.saveAttempt({ questionId: q.id, selected: wrong }, "practice");
  assert.equal((await store.wrongNotes())[0].wrongCount, 2);
  await store.saveAttempt({ questionId: q.id, selected: q.answer }, "wrong");
  assert.equal((await store.wrongNotes()).length, 0);
  assert.deepEqual(await store.subjectStats(), [{ subject: q.subject, total: 3, correct: 1 }]);
});

test("북마크, 메모, 추가 해설은 기록을 초기화해도 남는다", async () => {
  const mem = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
  };
  const store = demoStore();
  const [a, b] = SAMPLE_QUESTIONS;
  await store.setBookmark(a.id, true);
  await store.setBookmark(b.id, true);
  await store.setBookmark(a.id, true);
  assert.deepEqual((await store.bookmarkedQuestions()).map((q) => q.id), [a.id, b.id]);
  await store.saveMemo(a.id, "메모");
  await store.saveExtra(a.id, "보충");
  await store.saveAttempt({ questionId: a.id, selected: a.answer }, "bookmark");
  await store.resetProgress();
  const reopened = demoStore();
  assert.equal(await reopened.getMemo(a.id), "메모");
  assert.equal(await reopened.getExtra(a.id), "보충");
  assert.equal((await reopened.bookmarkIds()).length, 2);
  assert.deepEqual(await reopened.subjectStats(), []);
  await reopened.setBookmark(a.id, false);
  await reopened.saveMemo(a.id, "  ");
  assert.deepEqual(await reopened.bookmarkIds(), [b.id]);
  assert.equal(await reopened.getMemo(a.id), "");
  delete (globalThis as any).localStorage;
});

test("요약 자료 입력 확인: 공백 정리, 빈 칸과 길이 제한", () => {
  const ok = checkSummary({ subject: " 데이터 이해 ", title: " DIKW ", body: "\n\n첫 줄\n  둘째 줄  \n\n" });
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.item, { subject: "데이터 이해", title: "DIKW", body: "첫 줄\n  둘째 줄" });
  assert.equal(checkSummary({ subject: "", title: "", body: "  " }).errors.length, 3);
  assert.equal(checkSummary({ subject: "가", title: "나", body: "다".repeat(20001) }).errors.length, 1);
});

test("이론 검색: 모든 단어가 들어간 항목, 제목 일치 우선, 강조 표시", () => {
  const found = matchSummaries(SAMPLE_SUMMARIES, "3v", null);
  assert.deepEqual(found.map((s) => s.title), ["빅데이터의 특징 (3V, 5V)"]);
  assert.deepEqual(matchSummaries(SAMPLE_SUMMARIES, "범주화 30대", null).map((s) => s.title), ["비식별화 기법"]);
  assert.equal(matchSummaries(SAMPLE_SUMMARIES, "범주화 없는단어", null).length, 0);
  // 제목에 든 항목이 본문에만 든 항목보다 앞
  assert.equal(matchSummaries(SAMPLE_SUMMARIES, "데이터", null)[0].title.includes("데이터"), true);
  const byPart = matchSummaries(SAMPLE_SUMMARIES, "", "데이터 분석");
  assert.deepEqual(byPart.map((s) => s.title), ["기술 통계", "상관 분석", "군집 분석"]);
  assert.ok(matchQuestions(SAMPLE_QUESTIONS, "범주화").length >= 1);
  assert.deepEqual(highlight("Volume과 volume", ["vol"]), [
    { text: "Vol", hit: true },
    { text: "ume과 ", hit: false },
    { text: "vol", hit: true },
    { text: "ume", hit: false },
  ]);
  assert.equal(snippet("가".repeat(200) + "목표" + "나".repeat(200), ["목표"], 20).includes("목표"), true);
});

test("데모 모드 요약 자료: 예시 자료도 고치고 지울 수 있고, 추가한 항목은 끝에 붙는다", async () => {
  const mem = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
  };
  const s = demoStore();
  assert.equal((await s.searchSummaries("", null)).length, SAMPLE_SUMMARIES.length);
  const added = await s.addSummary({ subject: "데이터베이스", title: "정규화", body: "중복을 줄인다" });
  const first = SAMPLE_SUMMARIES[0];
  await s.updateSummary(first.id, { subject: first.subject, title: "DIKW 정리", body: "고친 내용" });
  await s.deleteSummary(SAMPLE_SUMMARIES[1].id);
  const reopened = demoStore();
  const all = await reopened.searchSummaries("", null);
  assert.equal(all.length, SAMPLE_SUMMARIES.length);
  assert.equal(all.find((x) => x.id === first.id)?.title, "DIKW 정리");
  assert.equal(all.some((x) => x.id === SAMPLE_SUMMARIES[1].id), false);
  assert.deepEqual((await reopened.searchSummaries("정규화", null)).map((x) => x.id), [added.id]);
  await assert.rejects(reopened.updateSummary("없는-id", { subject: "a", title: "b", body: "c" }));
  delete (globalThis as any).localStorage;
});
