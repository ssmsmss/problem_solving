import type { NewQuestion } from "./types.ts";

/** 쉼표(CSV) 또는 탭(엑셀 복사) 구분 텍스트를 행/열로 나눕니다. */
export function parseTable(text: string): string[][] {
  const src = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const delimiter = src.split("\n", 1)[0].includes("\t") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let i = 0;
  while (i < src.length) {
    let field: string | null = null;
    if (src[i] === '"') {
      let value = "";
      let j = i + 1;
      while (j < src.length) {
        if (src[j] === '"') {
          if (src[j + 1] === '"') {
            value += '"';
            j += 2;
            continue;
          }
          // 닫는 따옴표 뒤가 구분자일 때만 인용 필드로 인정
          const next = src[j + 1];
          if (next === undefined || next === delimiter || next === "\n") {
            field = value;
            i = j + 1;
          }
          break;
        }
        value += src[j];
        j += 1;
      }
    }
    if (field === null) {
      let j = i;
      while (j < src.length && src[j] !== delimiter && src[j] !== "\n") j += 1;
      field = src.slice(i, j);
      i = j;
    }
    row.push(field);
    if (src[i] === delimiter) {
      i += 1;
      if (i === src.length) row.push("");
    } else {
      if (src[i] === "\n") i += 1;
      rows.push(row);
      row = [];
    }
  }
  if (row.length) rows.push(row);
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

export const COLUMNS = ["과목", "문제", "지문", "보기1", "보기2", "보기3", "보기4", "정답", "해설"] as const;
const OPTIONAL = new Set<string>(["지문", "해설"]);
const CIRCLED: Record<string, number> = { "①": 1, "②": 2, "③": 3, "④": 4 };

export function toQuestions(rows: string[][]): { questions: NewQuestion[]; errors: string[] } {
  if (rows.length < 2) {
    return { questions: [], errors: ["첫 줄에 열 이름, 둘째 줄부터 문제를 넣어 주세요."] };
  }
  const header = rows[0].map((h) => h.replace(/\s/g, ""));
  const missing = COLUMNS.filter((c) => !OPTIONAL.has(c) && !header.includes(c));
  if (missing.length) {
    return { questions: [], errors: [`첫 줄에 다음 열 이름이 필요합니다: ${missing.join(", ")}`] };
  }

  const questions = new Map<string, NewQuestion>();
  const errors: string[] = [];
  rows.slice(1).forEach((row, index) => {
    const get = (name: string) => (row[header.indexOf(name)] ?? "").trim();
    const line = `${index + 2}번째 행`;
    const subject = get("과목");
    const body = get("문제");
    const choices = [1, 2, 3, 4].map((n) => get(`보기${n}`));
    const raw = get("정답");
    const answer = CIRCLED[raw] ?? Number(raw.replace(/번$/, ""));
    if (!subject || !body) return errors.push(`${line}: 과목 또는 문제가 비어 있습니다.`);
    if (choices.some((c) => !c)) return errors.push(`${line}: 보기 4개를 모두 채워 주세요.`);
    if (![1, 2, 3, 4].includes(answer)) return errors.push(`${line}: 정답은 1~4 중 하나여야 합니다. (입력값: ${raw || "없음"})`);
    const passage = get("지문") || null;
    const key = JSON.stringify([subject, passage, body, choices]);
    questions.set(key, { subject, passage, body, choices, answer, explanation: get("해설") });
  });
  return { questions: [...questions.values()], errors };
}

/** 엑셀에서 저장한 CSV 는 UTF-8 이 아닐 수 있어 EUC-KR(CP949)로 다시 읽습니다. */
export function decodeText(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("euc-kr").decode(buffer);
  }
}
