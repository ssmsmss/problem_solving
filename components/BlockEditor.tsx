"use client";

import { useRef, type ClipboardEvent } from "react";
import {
  BLOCK_LIMITS,
  BOX_LABEL,
  newTable,
  parseClipboardTable,
  pasteIntoTable,
  type BoxBlock,
  type BoxKind,
  type ImageBlock,
  type TableBlock,
  type TextBlock,
} from "@/lib/blocks";

/** 편집 중인 이미지는 아직 올리지 않은 파일(file)과 미리보기 주소(preview)를 가질 수 있습니다. */
export type EditImage = ImageBlock & { file?: Blob; preview?: string };
export type EditBlock = (TextBlock | TableBlock | BoxBlock | EditImage) & { key: string };

let seq = 0;
export const withKey = <T extends object>(b: T): T & { key: string } => ({ ...b, key: `b${Date.now()}-${seq++}` });

const LABEL = { text: "글", table: "표", box: "상자", image: "이미지" } as const;

type Props = {
  blocks: EditBlock[];
  onChange: (blocks: EditBlock[]) => void;
  /** 이미 올린 이미지의 주소 (path → url) */
  urls: Record<string, string>;
  imagesEnabled: boolean;
  /** 이미지 파일을 받아 줄인 뒤 편집 블록으로 넣습니다. */
  onAddImages: (files: File[]) => void;
};

export function BlockEditor({ blocks, onChange, urls, imagesEnabled, onAddImages }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const imageCount = blocks.filter((b) => b.type === "image").length;
  const canAddImage = imagesEnabled && imageCount < BLOCK_LIMITS.images;

  const update = (key: string, patch: Partial<EditBlock>) =>
    onChange(blocks.map((b) => (b.key === key ? ({ ...b, ...patch } as EditBlock) : b)));
  const move = (i: number, step: number) => {
    const j = i + step;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const remove = (i: number) => {
    const b = blocks[i];
    const filled =
      (b.type === "text" && b.text.trim()) ||
      (b.type === "box" && (b.title.trim() || b.text.trim())) ||
      (b.type === "table" && b.rows.some((r) => r.some((c) => c.trim())));
    if (filled && !window.confirm(`이 ${LABEL[b.type]} 블록을 뺄까요?`)) return;
    if (b.type === "image" && b.preview) URL.revokeObjectURL(b.preview);
    onChange(blocks.filter((_, k) => k !== i));
  };
  const add = (b: TextBlock | TableBlock | BoxBlock) => onChange([...blocks, withKey(b)]);

  // 캡처한 이미지를 Ctrl+V 로 붙여넣으면 이미지 블록으로 넣습니다.
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    if (e.defaultPrevented) return;
    const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    e.preventDefault();
    if (canAddImage) onAddImages(files);
  };

  return (
    <div className="block-editor stack" onPaste={onPaste}>
      {blocks.map((b, i) => (
        <section key={b.key} className={`block-card ${b.type}`} aria-label={`${i + 1}번째 블록: ${LABEL[b.type]}`}>
          <div className="block-head">
            <span className="tag">{LABEL[b.type]}</span>
            <div className="block-tools">
              <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="위로">
                ▲
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => move(i, 1)}
                disabled={i === blocks.length - 1}
                aria-label="아래로"
              >
                ▼
              </button>
              <button type="button" className="icon-btn" onClick={() => remove(i)} aria-label="블록 빼기">
                ✕
              </button>
            </div>
          </div>
          {b.type === "text" && (
            <textarea
              rows={5}
              aria-label="글"
              value={b.text}
              onChange={(e) => update(b.key, { text: e.target.value })}
            />
          )}
          {b.type === "box" && (
            <div className="stack-sm">
              <div className="box-kinds" role="radiogroup" aria-label="상자 종류">
                {(Object.keys(BOX_LABEL) as BoxKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={b.kind === k}
                    className={`chip box-chip ${k}`}
                    onClick={() => update(b.key, { kind: k })}
                  >
                    {BOX_LABEL[k]}
                  </button>
                ))}
              </div>
              <input
                aria-label="상자 제목"
                placeholder="상자 제목 (예: 반정형 데이터가 헷갈린다면)"
                value={b.title}
                onChange={(e) => update(b.key, { title: e.target.value })}
              />
              <textarea
                rows={3}
                aria-label="상자 내용"
                placeholder="상자 내용"
                value={b.text}
                onChange={(e) => update(b.key, { text: e.target.value })}
              />
            </div>
          )}
          {b.type === "table" && <TableEditor block={b} onRows={(rows) => update(b.key, { rows })} />}
          {b.type === "image" && (
            <div className="image-edit">
              {b.preview || urls[b.path] ? (
                // eslint-disable-next-line @next/next/no-img-element -- 미리보기용 임시 주소
                <img src={b.preview || urls[b.path]} alt={b.caption || "이미지 미리보기"} />
              ) : (
                <p className="muted small">이미지를 불러오는 중입니다.</p>
              )}
              <input
                aria-label="이미지 설명"
                placeholder="이미지 설명 (선택, 검색에도 쓰입니다)"
                maxLength={BLOCK_LIMITS.caption}
                value={b.caption}
                onChange={(e) => update(b.key, { caption: e.target.value })}
              />
              {b.file && <p className="muted small">저장할 때 올립니다.</p>}
            </div>
          )}
        </section>
      ))}

      <div className="block-add">
        <span className="muted small">블록 추가</span>
        <button type="button" className="btn" onClick={() => add({ type: "text", text: "" })}>
          + 글
        </button>
        <button type="button" className="btn" onClick={() => add(newTable())}>
          + 표
        </button>
        <button type="button" className="btn" onClick={() => add({ type: "box", kind: "tip", title: "", text: "" })}>
          + 상자
        </button>
        <button type="button" className="btn" disabled={!canAddImage} onClick={() => fileRef.current?.click()}>
          + 이미지
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length) onAddImages(files);
          }}
        />
      </div>
      <p className="muted small">
        {imagesEnabled
          ? `이미지는 ${BLOCK_LIMITS.images}장까지 (${imageCount}/${BLOCK_LIMITS.images}). 캡처한 이미지는 이 영역에서 Ctrl+V로 붙여넣을 수 있습니다.`
          : "이미지는 Supabase를 연결한 뒤 넣을 수 있습니다. (데모 모드)"}
      </p>
    </div>
  );
}

function TableEditor({ block, onRows }: { block: TableBlock; onRows: (rows: string[][]) => void }) {
  const { rows } = block;
  const cols = rows[0]?.length ?? 0;
  const setCell = (r: number, c: number, value: string) =>
    onRows(rows.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? value : v)) : row)));

  // 엑셀·한글 표를 복사해 칸에 붙여넣으면 그 칸부터 한 번에 채웁니다.
  const onPaste = (r: number, c: number) => (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if ([...e.clipboardData.files].some((f) => f.type.startsWith("image/"))) return;
    const data = parseClipboardTable(e.clipboardData.getData("text/plain"));
    if (!data || (data.length === 1 && data[0].length === 1)) return;
    e.preventDefault();
    onRows(pasteIntoTable(rows, r, c, data).slice(0, BLOCK_LIMITS.rows));
  };

  return (
    <div className="stack-sm">
      <div className="table-edit-wrap">
        <table className="table-edit">
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className={r === 0 ? "head" : undefined}>
                {row.map((cell, c) => (
                  <td key={c}>
                    <textarea
                      rows={1}
                      aria-label={r === 0 ? `머리글 ${c + 1}열` : `${r}행 ${c + 1}열`}
                      placeholder={r === 0 ? "머리글" : ""}
                      value={cell}
                      onChange={(e) => setCell(r, c, e.target.value)}
                      onPaste={onPaste(r, c)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="actions table-tools">
        <span className="muted small hint-left">첫 줄은 머리글입니다. 엑셀·한글 표를 복사해 칸에 붙여넣으면 한 번에 채워집니다.</span>
        <button
          type="button"
          className="btn"
          disabled={rows.length >= BLOCK_LIMITS.rows}
          onClick={() => onRows([...rows, Array(cols).fill("")])}
        >
          + 행
        </button>
        <button
          type="button"
          className="btn"
          disabled={cols >= BLOCK_LIMITS.cols}
          onClick={() => onRows(rows.map((row) => [...row, ""]))}
        >
          + 열
        </button>
        <button type="button" className="btn ghost" disabled={rows.length <= 2} onClick={() => onRows(rows.slice(0, -1))}>
          마지막 행 빼기
        </button>
        <button
          type="button"
          className="btn ghost"
          disabled={cols <= 1}
          onClick={() => onRows(rows.map((row) => row.slice(0, -1)))}
        >
          마지막 열 빼기
        </button>
      </div>
    </div>
  );
}
