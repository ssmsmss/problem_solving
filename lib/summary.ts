import type { NewSummary, Question, Summary } from "./types.ts";

export type Section = { title: string; body: string };

const HEADING = /^(#{1,4})\s+(.+?)\s*#*\s*$/;
export const MAX_BODY = 20000;

/**
 * 마크다운이나 일반 텍스트를 '#' 제목 기준으로 나눕니다.
 * 제목은 상위 제목과 이어 붙여 "정규화 > 제1정규형"처럼 만듭니다.
 * 첫 제목 앞의 글이나 제목이 없는 글은 fallbackTitle 항목이 됩니다.
 */
export function splitSections(text: string, fallbackTitle: string): Section[] {
  const lines = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
  const sections: Section[] = [];
  const path: string[] = [];
  let title = fallbackTitle.trim() || "요약";
  let buf: string[] = [];
  let inCode = false;

  const flush = () => {
    const body = buf.join("\n").replace(/^\n+|\s+$/g, "");
    if (body) sections.push({ title, body });
    buf = [];
  };

  for (const line of lines) {
    if (/^\s*```/.test(line)) inCode = !inCode;
    const m = inCode ? null : HEADING.exec(line);
    if (!m) {
      buf.push(line);
      continue;
    }
    flush();
    const level = m[1].length;
    path.length = Math.min(path.length, level - 1);
    while (path.length < level - 1) path.push("");
    path.push(m[2]);
    title = path.filter(Boolean).join(" > ");
  }
  flush();
  return sections;
}

/** 등록 전 확인: 같은 제목이 겹치면 번호를 붙이고, 너무 긴 항목은 오류로 알립니다. */
export function toSummaries(subject: string, source: string, sections: Section[]) {
  const errors: string[] = [];
  const summaries: NewSummary[] = [];
  const seen = new Map<string, number>();
  if (!subject.trim()) errors.push("과목을 입력하세요.");
  if (!source.trim()) errors.push("자료 이름을 입력하세요.");
  sections.forEach((s, i) => {
    const n = (seen.get(s.title) ?? 0) + 1;
    seen.set(s.title, n);
    const title = n > 1 ? `${s.title} (${n})` : s.title;
    if (s.body.length > MAX_BODY) {
      errors.push(`'${title}' 항목이 ${MAX_BODY.toLocaleString()}자를 넘습니다. 중간에 # 제목을 넣어 나눠 주세요.`);
      return;
    }
    summaries.push({ subject: subject.trim(), source: source.trim(), title, body: s.body, sortOrder: i });
  });
  return { summaries, errors };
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
  return all
    .filter((s) => (!subject || s.subject === subject) && includesAll(`${s.title}\n${s.body}`, terms))
    .sort(
      (a, b) =>
        titleHits(b) - titleHits(a) ||
        a.subject.localeCompare(b.subject, "ko") ||
        a.source.localeCompare(b.source, "ko") ||
        a.sortOrder - b.sortOrder,
    )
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
