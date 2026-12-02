import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { decodeText, parseTable, toQuestions } from "../lib/import.ts";
import { allocate, formatTime, summarize } from "../lib/quiz.ts";
import { SAMPLE_QUESTIONS } from "../lib/sample.ts";
import { demoStore } from "../lib/store-demo.ts";
import { SAMPLE_SUMMARIES } from "../lib/sample-summaries.ts";
import { highlight, matchQuestions, matchSummaries, snippet, splitSections, toSummaries } from "../lib/summary.ts";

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

test("요약 자료를 # 제목 기준으로 나눈다", () => {
  const text = "머리말\n# 정규화\n중복 제거\n## 제1정규형\n원자값\n```\n# 코드 안 제목은 무시\n```\n### 예시\n표\n# 반정규화\n성능 개선\n";
  const sections = splitSections(text, "1과목 요약");
  assert.deepEqual(
    sections.map((s) => s.title),
    ["1과목 요약", "정규화", "정규화 > 제1정규형", "정규화 > 제1정규형 > 예시", "반정규화"],
  );
  assert.equal(sections[2].body, "원자값\n```\n# 코드 안 제목은 무시\n```");
  assert.deepEqual(splitSections("제목 없는 글", "자료").map((s) => s.title), ["자료"]);
  // 제목만 있고 본문이 없는 항목은 만들지 않음
  assert.deepEqual(splitSections("# 빈 제목\n# 본문 있음\n내용", "x").map((s) => s.title), ["본문 있음"]);
});

test("요약 자료 등록 전 확인: 같은 제목에 번호를 붙이고 빈 과목은 막는다", () => {
  const ok = toSummaries(" 데이터 ", "요약", [{ title: "A", body: "1" }, { title: "A", body: "2" }]);
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.summaries.map((s) => [s.subject, s.title, s.sortOrder]), [["데이터", "A", 0], ["데이터", "A (2)", 1]]);
  assert.equal(toSummaries("", "요약", []).errors.length, 1);
  assert.equal(toSummaries("과목", "요약", [{ title: "긴 글", body: "가".repeat(20001) }]).errors.length, 1);
});

test("이론 검색: 모든 단어가 들어간 항목, 제목 일치 우선, 강조 표시", () => {
  const found = matchSummaries(SAMPLE_SUMMARIES, "3v", null);
  assert.equal(found[0].title, "빅데이터의 특징 > 3V");
  assert.ok(found.every((s) => `${s.title}${s.body}`.toLowerCase().includes("3v")));
  assert.equal(matchSummaries(SAMPLE_SUMMARIES, "범주화 30대", null).length, 1);
  assert.equal(matchSummaries(SAMPLE_SUMMARIES, "범주화 없는단어", null).length, 0);
  assert.equal(matchSummaries(SAMPLE_SUMMARIES, "", "데이터 분석").every((s) => s.subject === "데이터 분석"), true);
  assert.ok(matchQuestions(SAMPLE_QUESTIONS, "범주화").length >= 1);
  assert.deepEqual(highlight("Volume과 volume", ["vol"]), [
    { text: "Vol", hit: true },
    { text: "ume과 ", hit: false },
    { text: "vol", hit: true },
    { text: "ume", hit: false },
  ]);
  assert.equal(snippet("가".repeat(200) + "목표" + "나".repeat(200), ["목표"], 20).includes("목표"), true);
});

test("데모 모드 요약 자료: 같은 자료 이름으로 다시 올리면 교체된다", async () => {
  const mem = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
  };
  const s = demoStore();
  await s.replaceSummaries("과목", "자료", [{ subject: "과목", source: "자료", title: "가", body: "하나", sortOrder: 0 }]);
  await s.replaceSummaries("과목", "자료", [
    { subject: "과목", source: "자료", title: "나", body: "둘", sortOrder: 0 },
    { subject: "과목", source: "자료", title: "다", body: "셋", sortOrder: 1 },
  ]);
  assert.deepEqual(await s.summarySources(), [{ subject: "과목", source: "자료", count: 2 }]);
  assert.deepEqual((await s.searchSummaries("", null)).map((x) => x.title), ["나", "다"]);
  await s.deleteSummaries("과목", "자료");
  assert.deepEqual(await s.summarySources(), []);
  // 올린 자료가 없으면 예시 자료를 보여 줌
  assert.equal((await s.searchSummaries("", null)).length, SAMPLE_SUMMARIES.length);
  delete (globalThis as any).localStorage;
});
