import type { NewSummary, Question, Summary } from "./types.ts";

export const LIMITS = { subject: 100, title: 200, body: 20000 } as const;

/** 앞뒤 공백을 정리하고 빈 칸·길이를 확인합니다. 오류가 없으면 errors 가 빈 배열입니다. */
export function checkSummary(input: NewSummary): { item: NewSummary; errors: string[] } {
  const item = {
    subject: input.subject.trim(),
    title: input.title.trim(),
    body: input.body.replace(/\s+$/, "").replace(/^\n+/, ""), // 앞의 빈 줄과 끝 공백만 정리
  };
  const errors: string[] = [];
  if (!item.subject) errors.push("과목을 입력하세요.");
  if (!item.title) errors.push("제목을 입력하세요.");
  if (!item.body.trim()) errors.push("내용을 입력하세요.");
  if (item.subject.length > LIMITS.subject) errors.push(`과목은 ${LIMITS.subject}자까지 쓸 수 있습니다.`);
  if (item.title.length > LIMITS.title) errors.push(`제목은 ${LIMITS.title}자까지 쓸 수 있습니다.`);
  if (item.body.length > LIMITS.body) errors.push(`내용은 ${LIMITS.body.toLocaleString()}자까지 쓸 수 있습니다. 두 항목으로 나눠 주세요.`);
  return { item, errors };
}

/** 검색어를 공백으로 나눕니다. 모든 단어가 들어간 항목만 찾습니다. */
export function splitTerms(query: string): string[] {
  return [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))].slice(0, 8);
}

const includesAll = (text: string, terms: string[]) => {
  const lower = text.toLowerCase();
  return terms.every((t) => lower.includes(t));
};

/** 데모 모드와 테스트에서 쓰는 검색 (Supabase 에서는 DB 함수가 같은 규칙으로 찾습니다) */
export function matchSummaries(all: Summary[], query: string, subject: string | null): Summary[] {
  const terms = splitTerms(query);
  const titleHits = (s: Summary) => terms.filter((t) => s.title.toLowerCase().includes(t)).length;
  // 같은 순위 안에서는 등록 순서를 유지합니다 (Array.prototype.sort 는 안정 정렬).
  return all
    .filter((s) => (!subject || s.subject === subject) && includesAll(`${s.title}\n${s.body}`, terms))
    .sort((a, b) => titleHits(b) - titleHits(a) || a.subject.localeCompare(b.subject, "ko"))
    .slice(0, terms.length ? 100 : 1000);
}

export function matchQuestions(all: Question[], query: string): Question[] {
  const terms = splitTerms(query);
  if (!terms.length) return [];
  return all
    .filter((q) => includesAll([q.body, q.passage ?? "", ...q.choices, q.explanation].join("\n"), terms))
    .slice(0, 30);
}

export type Piece = { text: string; hit: boolean };

/** 찾은 단어를 강조할 수 있게 글을 조각으로 나눕니다. */
export function highlight(text: string, terms: string[]): Piece[] {
  if (!terms.length) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const pieces: Piece[] = [];
  let i = 0;
  while (i < text.length) {
    let at = -1;
    let len = 0;
    for (const t of terms) {
      const j = lower.indexOf(t, i);
      if (j !== -1 && (at === -1 || j < at || (j === at && t.length > len))) {
        at = j;
        len = t.length;
      }
    }
    if (at === -1) break;
    if (at > i) pieces.push({ text: text.slice(i, at), hit: false });
    pieces.push({ text: text.slice(at, at + len), hit: true });
    i = at + len;
  }
  if (i < text.length) pieces.push({ text: text.slice(i), hit: false });
  return pieces;
}

/** 본문에서 처음 찾은 단어 주변만 잘라 미리보기로 씁니다. */
export function snippet(body: string, terms: string[], size = 140): string {
  const flat = body.replace(/\s+/g, " ").trim();
  const lower = flat.toLowerCase();
  const hits = terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0);
  const first = hits.length ? Math.min(...hits) : 0;
  const start = Math.max(0, first - Math.floor(size / 3));
  const end = Math.min(flat.length, start + size);
  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
}
