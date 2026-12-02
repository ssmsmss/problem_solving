// 요약 자료 내용을 이루는 블록 (글, 표, 상자, 이미지). 화면과 저장소, 테스트가 함께 씁니다.

export type BoxKind = "tip" | "key" | "warn";
export const BOX_LABEL: Record<BoxKind, string> = { tip: "TIP", key: "핵심", warn: "주의" };

export type TextBlock = { type: "text"; text: string };
/** rows[0] 은 머리글 줄입니다. 모든 행의 칸 수는 같습니다. */
export type TableBlock = { type: "table"; rows: string[][] };
export type BoxBlock = { type: "box"; kind: BoxKind; title: string; text: string };
/** path 는 Storage 보관함 안의 파일 이름입니다. */
export type ImageBlock = { type: "image"; path: string; caption: string };
export type Block = TextBlock | TableBlock | BoxBlock | ImageBlock;

export const BLOCK_LIMITS = {
  blocks: 60,
  images: 5,
  text: 20000, // 글·상자 한 블록
  rows: 100,
  cols: 8,
  cell: 1000,
  caption: 200,
  boxTitle: 200,
  body: 60000, // 검색용으로 합친 글 전체
} as const;

export const newTable = (): TableBlock => ({ type: "table", rows: [["", ""], ["", ""]] });

/** 검색과 미리보기에 쓰는 글. 표는 칸을 ' | ' 로, 행을 줄바꿈으로 잇습니다. */
export function blocksToText(blocks: Block[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case "text":
          return b.text;
        case "table":
          return b.rows.map((r) => r.join(" | ")).join("\n");
        case "box":
          return [`[${BOX_LABEL[b.kind]}] ${b.title}`.trim(), b.text].filter(Boolean).join("\n");
        case "image":
          return b.caption ? `[그림] ${b.caption}` : "";
      }
    })
    .map((t) => t.trim())
    .filter(Boolean)
    .join("\n\n");
}

export const imagePaths = (blocks: Block[]) => blocks.flatMap((b) => (b.type === "image" ? [b.path] : []));

export function blockStats(blocks: Block[]) {
  return {
    images: blocks.filter((b) => b.type === "image").length,
    tables: blocks.filter((b) => b.type === "table").length,
  };
}

const trimEnd = (s: string) => s.replace(/\s+$/, "").replace(/^\n+/, "");

/**
 * 저장 전 정리: 빈 글·빈 상자 블록과 표의 빈 줄을 빼고, 칸 수를 맞춥니다.
 * 이미지 블록은 path 가 있어야 합니다 (올리기 전 이미지는 화면에서 먼저 올린 뒤 부릅니다).
 */
export function cleanBlocks(blocks: Block[]): Block[] {
  const out: Block[] = [];
  for (const b of blocks) {
    if (b.type === "text") {
      const text = trimEnd(b.text);
      if (text.trim()) out.push({ type: "text", text });
    } else if (b.type === "box") {
      const title = b.title.trim();
      const text = trimEnd(b.text);
      if (title || text.trim()) out.push({ type: "box", kind: b.kind, title, text });
    } else if (b.type === "table") {
      const rows = b.rows.map((r) => r.map((c) => c.trim()));
      // 머리글 아래의 완전히 빈 줄과 오른쪽 끝의 완전히 빈 열을 뺍니다.
      const kept = rows.filter((r, i) => i === 0 || r.some(Boolean));
      let cols = Math.max(...kept.map((r) => r.length));
      while (cols > 1 && kept.every((r) => !r[cols - 1])) cols -= 1;
      const fixed = kept.map((r) => Array.from({ length: cols }, (_, i) => r[i] ?? ""));
      if (fixed.some((r) => r.some(Boolean))) out.push({ type: "table", rows: fixed });
    } else {
      out.push({ type: "image", path: b.path, caption: b.caption.trim() });
    }
  }
  return out;
}

/** cleanBlocks 뒤의 블록을 확인해 오류 문장 목록을 돌려줍니다. */
export function checkBlocks(blocks: Block[]): string[] {
  const errors: string[] = [];
  const L = BLOCK_LIMITS;
  if (!blocks.length) errors.push("내용 블록을 하나 이상 넣어 주세요.");
  if (blocks.length > L.blocks) errors.push(`블록은 ${L.blocks}개까지 넣을 수 있습니다.`);
  const { images } = blockStats(blocks);
  if (images > L.images) errors.push(`이미지는 한 항목에 ${L.images}장까지 넣을 수 있습니다.`);
  blocks.forEach((b, i) => {
    const n = `${i + 1}번째 블록`;
    if ((b.type === "text" || b.type === "box") && b.text.length > L.text) {
      errors.push(`${n}: 글은 ${L.text.toLocaleString()}자까지 쓸 수 있습니다.`);
    }
    if (b.type === "box" && b.title.length > L.boxTitle) errors.push(`${n}: 상자 제목이 너무 깁니다.`);
    if (b.type === "table") {
      if (b.rows.length > L.rows) errors.push(`${n}: 표는 ${L.rows}줄까지 넣을 수 있습니다.`);
      if (b.rows[0].length > L.cols) errors.push(`${n}: 표는 ${L.cols}열까지 넣을 수 있습니다.`);
      if (b.rows.some((r) => r.some((c) => c.length > L.cell))) {
        errors.push(`${n}: 표 한 칸은 ${L.cell.toLocaleString()}자까지 쓸 수 있습니다.`);
      }
    }
    if (b.type === "image") {
      if (!b.path) errors.push(`${n}: 이미지를 올리지 못했습니다. 다시 선택해 주세요.`);
      if (b.caption.length > L.caption) errors.push(`${n}: 이미지 설명은 ${L.caption}자까지 쓸 수 있습니다.`);
    }
  });
  if (blocksToText(blocks).length > L.body) errors.push("내용이 너무 깁니다. 두 항목으로 나눠 주세요.");
  return errors;
}

/** 엑셀·한글·워드에서 복사한 표(탭으로 칸, 줄바꿈으로 행 구분)를 칸 배열로 바꿉니다. */
export function parseClipboardTable(text: string): string[][] | null {
  const src = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  if (!src.includes("\t") && !src.includes("\n")) return null;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let i = 0;
  let quoted = false;
  // 엑셀은 칸 안 줄바꿈이 있으면 그 칸을 큰따옴표로 감쌉니다.
  while (i < src.length) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i += 2;
        continue;
      }
      if (ch === '"') {
        quoted = false;
        i += 1;
        continue;
      }
      cell += ch;
      i += 1;
      continue;
    }
    if (ch === '"' && cell === "") {
      quoted = true;
      i += 1;
      continue;
    }
    if (ch === "\t") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
    i += 1;
  }
  row.push(cell);
  rows.push(row);
  const cols = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => Array.from({ length: cols }, (_, j) => (r[j] ?? "").trim()));
}

/** (row, col) 칸부터 붙여넣은 표를 채웁니다. 모자라는 행·열은 늘립니다. */
export function pasteIntoTable(rows: string[][], row: number, col: number, data: string[][]): string[][] {
  const height = Math.max(rows.length, row + data.length);
  const width = Math.min(BLOCK_LIMITS.cols, Math.max(rows[0]?.length ?? 0, col + (data[0]?.length ?? 0)));
  const out = Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => rows[r]?.[c] ?? ""));
  data.forEach((line, r) =>
    line.forEach((value, c) => {
      if (col + c < width) out[row + r][col + c] = value;
    }),
  );
  return out;
}

/** 저장된 JSON 을 블록으로 읽습니다. 모르는 형식은 빼고, 비어 있으면 body 글 하나로 만듭니다. */
export function readBlocks(raw: unknown, fallbackBody: string): Block[] {
  const list = Array.isArray(raw) ? raw : [];
  const blocks: Block[] = [];
  for (const b of list) {
    if (!b || typeof b !== "object") continue;
    const x = b as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    if (x.type === "text") blocks.push({ type: "text", text: str(x.text) });
    else if (x.type === "box") {
      const kind = x.kind === "key" || x.kind === "warn" ? x.kind : "tip";
      blocks.push({ type: "box", kind, title: str(x.title), text: str(x.text) });
    } else if (x.type === "table" && Array.isArray(x.rows) && x.rows.length) {
      const rows = (x.rows as unknown[]).map((r) => (Array.isArray(r) ? r.map(str) : []));
      const cols = Math.max(1, ...rows.map((r) => r.length));
      blocks.push({ type: "table", rows: rows.map((r) => Array.from({ length: cols }, (_, i) => r[i] ?? "")) });
    } else if (x.type === "image" && str(x.path)) {
      blocks.push({ type: "image", path: str(x.path), caption: str(x.caption) });
    }
  }
  if (!blocks.length && fallbackBody.trim()) blocks.push({ type: "text", text: fallbackBody });
  return blocks;
}
