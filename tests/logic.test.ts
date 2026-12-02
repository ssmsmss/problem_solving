import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { decodeText, parseTable, toQuestions } from "../lib/import.ts";
import { allocate, formatTime, summarize } from "../lib/quiz.ts";
import { SAMPLE_QUESTIONS } from "../lib/sample.ts";
import { demoStore } from "../lib/store-demo.ts";
import { SAMPLE_SUMMARIES } from "../lib/sample-summaries.ts";
import { checkSummary, highlight, matchQuestions, matchSummaries, snippet } from "../lib/summary.ts";
import { blocksToText, cleanBlocks, parseClipboardTable, pasteIntoTable, readBlocks } from "../lib/blocks.ts";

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

const text = (t: string) => ({ type: "text" as const, text: t });

test("요약 자료 입력 확인: 공백 정리, 빈 블록 제거, 빈 칸과 제한", () => {
  const ok = checkSummary({
    subject: " 데이터 이해 ",
    title: " DIKW ",
    blocks: [text("\n\n첫 줄\n  둘째 줄  \n\n"), text("   "), { type: "box", kind: "tip", title: "", text: "" }],
  });
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.item, { subject: "데이터 이해", title: "DIKW", blocks: [text("첫 줄\n  둘째 줄")] });
  assert.deepEqual(checkSummary({ subject: "", title: "", blocks: [text(" ")] }).errors, [
    "과목을 입력하세요.",
    "제목을 입력하세요.",
    "내용 블록을 하나 이상 넣어 주세요.",
  ]);
  assert.equal(checkSummary({ subject: "가", title: "나", blocks: [text("다".repeat(20001))] }).errors.length, 1);
  const six = Array.from({ length: 6 }, (_, i) => ({ type: "image" as const, path: `p${i}`, caption: "" }));
  assert.ok(checkSummary({ subject: "가", title: "나", blocks: six }).errors.some((e) => e.includes("5장")));
});

test("표 블록: 빈 줄·빈 열 정리, 검색용 글, 엑셀 붙여넣기", () => {
  const cleaned = cleanBlocks([
    { type: "table", rows: [["구분", "OLTP", ""], ["목적", " 실시간 처리 ", ""], ["", "", ""]] },
    { type: "table", rows: [["", ""], ["", ""]] },
  ]);
  assert.deepEqual(cleaned, [{ type: "table", rows: [["구분", "OLTP"], ["목적", "실시간 처리"]] }]);
  assert.equal(
    blocksToText([
      text("소개"),
      ...cleaned,
      { type: "box", kind: "key", title: "DW 특징", text: "주제지향·통합" },
      { type: "image", path: "a.png", caption: "DIKW 도식" },
    ]),
    "소개\n\n구분 | OLTP\n목적 | 실시간 처리\n\n[핵심] DW 특징\n주제지향·통합\n\n[그림] DIKW 도식",
  );
  // 엑셀은 칸 안 줄바꿈이 있으면 큰따옴표로 감쌉니다.
  const data = parseClipboardTable('구분\tOLTP\tOLAP\r\n목적\t"실시간\n거래"\t분석\r\n')!;
  assert.deepEqual(data, [["구분", "OLTP", "OLAP"], ["목적", "실시간\n거래", "분석"]]);
  assert.equal(parseClipboardTable("한 칸"), null);
  assert.deepEqual(pasteIntoTable([["a", "b"], ["", ""]], 1, 1, [["x", "y"], ["z", "w"]]), [
    ["a", "b", ""],
    ["", "x", "y"],
    ["", "z", "w"],
  ]);
  // 저장된 JSON 이 비었거나 이상하면 body 글 하나로 읽음
  assert.deepEqual(readBlocks(null, "예전 글"), [text("예전 글")]);
  assert.deepEqual(readBlocks([{ type: "video" }, { type: "box", kind: "?", title: "t" }], ""), [
    { type: "box", kind: "tip", title: "t", text: "" },
  ]);
});

test("이론 검색: 모든 단어가 들어간 항목, 제목 일치 우선, 표 안 글자도 검색, 강조 표시", () => {
  const found = matchSummaries(SAMPLE_SUMMARIES, "3v", null);
  assert.deepEqual(found.map((s) => s.title), ["빅데이터의 특징 (3V, 5V)"]);
  assert.deepEqual(matchSummaries(SAMPLE_SUMMARIES, "범주화 30대", null).map((s) => s.title), ["비식별화 기법"]);
  assert.deepEqual(matchSummaries(SAMPLE_SUMMARIES, "json 로그", null).map((s) => s.title), ["데이터 유형"]);
  assert.equal(matchSummaries(SAMPLE_SUMMARIES, "범주화 없는단어", null).length, 0);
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

test("데모 모드 요약 자료: 예시 고치기·지우기, 추가, 이전 형식 읽기", async () => {
  const mem = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
  };
  const s = demoStore();
  assert.equal(s.imagesEnabled, false);
  assert.equal((await s.searchSummaries("", null)).length, SAMPLE_SUMMARIES.length);
  const added = await s.addSummary({
    subject: "데이터베이스",
    title: "OLTP와 OLAP",
    blocks: [{ type: "table", rows: [["구분", "OLTP", "OLAP"], ["목적", "거래 처리", "다차원 분석"]] }],
  });
  assert.equal(added.body, "구분 | OLTP | OLAP\n목적 | 거래 처리 | 다차원 분석");
  const first = SAMPLE_SUMMARIES[0];
  await s.updateSummary(first.id, { subject: first.subject, title: "DIKW 정리", blocks: [text("고친 내용")] });
  await s.deleteSummary(SAMPLE_SUMMARIES[1].id);
  const reopened = demoStore();
  const all = await reopened.searchSummaries("", null);
  assert.equal(all.length, SAMPLE_SUMMARIES.length);
  assert.equal(all.find((x) => x.id === first.id)?.body, "고친 내용");
  assert.equal(all.some((x) => x.id === SAMPLE_SUMMARIES[1].id), false);
  assert.deepEqual((await reopened.searchSummaries("다차원", null)).map((x) => x.id), [added.id]);
  await assert.rejects(reopened.updateSummary("없는-id", { subject: "a", title: "b", blocks: [text("c")] }));
  // 이전 버전이 저장한 항목(blocks 없음)도 글 블록으로 읽음
  mem.set("quiz-demo-v1", JSON.stringify({ summaries: [{ id: "old", subject: "a", title: "b", body: "옛 글" }] }));
  assert.deepEqual((await demoStore().searchSummaries("", null))[0].blocks, [text("옛 글")]);
  delete (globalThis as any).localStorage;
});
