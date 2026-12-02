"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BlockEditor, withKey, type EditBlock } from "@/components/BlockEditor";
import { Gate } from "@/components/Gate";
import { useAuth } from "@/components/Providers";
import { useImageUrls } from "@/components/SummaryBlocks";
import { errorText, LoadState, useLoad } from "@/components/useLoad";
import { BLOCK_LIMITS, blockStats, imagePaths, type Block } from "@/lib/blocks";
import { prepareImage } from "@/lib/image-prep";
import { store } from "@/lib/store";
import { checkSummary, LIMITS } from "@/lib/summary";
import type { Summary } from "@/lib/types";

const blankBlocks = (): EditBlock[] => [withKey({ type: "text" as const, text: "" })];

/** 편집 블록에서 저장용 블록을 만듭니다. 아직 올리지 않은 이미지는 uploaded 의 경로를 씁니다. */
function toBlocks(blocks: EditBlock[], uploaded: Map<string, string> = new Map()): Block[] {
  return blocks.map((b): Block => {
    if (b.type === "image") return { type: "image", path: uploaded.get(b.key) ?? b.path, caption: b.caption };
    if (b.type === "text") return { type: "text", text: b.text };
    if (b.type === "box") return { type: "box", kind: b.kind, title: b.title, text: b.text };
    return { type: "table", rows: b.rows };
  });
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function SummaryAdmin() {
  const { isAdmin } = useAuth();
  const list = useLoad(() => store.searchSummaries("", null));
  const [subject, setSubject] = useState("");
  const [title, setTitle] = useState("");
  const [blocks, setBlocks] = useState<EditBlock[]>(blankBlocks);
  const [editing, setEditing] = useState<Summary | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("");
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const { urls } = useImageUrls(editing ? imagePaths(editing.blocks) : []);

  // 화면을 떠날 때 미리보기용 임시 주소를 정리합니다.
  useEffect(
    () => () => blocksRef.current.forEach((b) => b.type === "image" && b.preview && URL.revokeObjectURL(b.preview)),
    [],
  );

  if (!isAdmin) return <p className="panel">관리자 계정만 요약 자료를 등록할 수 있습니다.</p>;

  const items = list.data ?? [];
  const subjects = [...new Set(items.map((s) => s.subject))].sort((a, b) => a.localeCompare(b, "ko"));
  const active = subjects.includes(filter) ? filter : "";
  const shown = items.filter((s) => !active || s.subject === active);
  const dirty = editing
    ? subject !== editing.subject || title !== editing.title || !sameJson(toBlocks(blocks), editing.blocks)
    : title !== "" || !sameJson(toBlocks(blocks), toBlocks(blankBlocks()));

  const changeBlocks = (next: EditBlock[]) => {
    setBlocks(next);
    setErrors([]);
    setMessage("");
  };

  const dropPreviews = (list: EditBlock[]) =>
    list.forEach((b) => b.type === "image" && b.preview && URL.revokeObjectURL(b.preview));

  // 저장하거나 취소한 뒤에는 과목만 남겨 같은 과목으로 이어서 추가하기 쉽게 합니다.
  const reset = () => {
    dropPreviews(blocks);
    setTitle("");
    setBlocks(blankBlocks());
    setEditing(null);
    setErrors([]);
  };

  const addImages = async (files: File[]) => {
    const room = BLOCK_LIMITS.images - blocksRef.current.filter((b) => b.type === "image").length;
    const picked = files.slice(0, Math.max(0, room));
    const notes: string[] = [];
    if (files.length > picked.length) notes.push(`이미지는 ${BLOCK_LIMITS.images}장까지라 ${files.length - picked.length}장은 넣지 않았습니다.`);
    const added: EditBlock[] = [];
    for (const f of picked) {
      try {
        const file = await prepareImage(f);
        added.push(withKey({ type: "image" as const, path: "", caption: "", file, preview: URL.createObjectURL(file) }));
      } catch (e) {
        notes.push(`${f.name || "붙여넣은 이미지"}: ${errorText(e)}`);
      }
    }
    if (added.length) setBlocks([...blocksRef.current, ...added]);
    setErrors(notes);
  };

  const save = async () => {
    // 올리기 전에 먼저 확인합니다. 아직 올리지 않은 이미지는 임시 경로로 셉니다.
    const pending = new Map(blocks.flatMap((b) => (b.type === "image" && b.file ? [[b.key, "pending"] as const] : [])));
    const precheck = checkSummary({ subject, title, blocks: toBlocks(blocks, pending) });
    if (precheck.errors.length) {
      setErrors(precheck.errors);
      return;
    }
    setBusy(true);
    setMessage("");
    const uploaded = new Map<string, string>();
    try {
      for (const b of blocks) {
        if (b.type === "image" && b.file) uploaded.set(b.key, await store.uploadImage(b.file));
      }
      const { item } = checkSummary({ subject, title, blocks: toBlocks(blocks, uploaded) });
      if (editing) {
        await store.updateSummary(editing.id, item);
        // 빠진 이미지 파일을 보관함에서 지웁니다. 실패해도 항목 저장은 끝난 상태입니다.
        const kept = new Set(imagePaths(item.blocks));
        const removed = imagePaths(editing.blocks).filter((p) => !kept.has(p));
        const cleanup = await store.deleteImages(removed).then(
          () => "",
          () => " (뺀 이미지 파일은 지우지 못했습니다)",
        );
        setMessage(`'${item.title}' 항목을 고쳤습니다.${cleanup}`);
      } else {
        await store.addSummary(item);
        setMessage(`'${item.title}' 항목을 추가했습니다. 같은 과목으로 이어서 추가할 수 있습니다.`);
      }
      reset();
      list.reload();
    } catch (e) {
      // 항목 저장에 실패하면 이번에 올린 이미지를 지웁니다.
      await store.deleteImages([...uploaded.values()]).catch(() => undefined);
      setMessage(`저장하지 못했습니다. ${errorText(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (s: Summary) => {
    if (dirty && !window.confirm("작성 중인 내용이 있습니다. 버리고 이 항목을 고칠까요?")) return;
    dropPreviews(blocks);
    setEditing(s);
    setSubject(s.subject);
    setTitle(s.title);
    setBlocks(s.blocks.map((b) => withKey(b.type === "table" ? { ...b, rows: b.rows.map((r) => [...r]) } : b)));
    setErrors([]);
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (s: Summary) => {
    if (!window.confirm(`'${s.title}' 항목을 삭제할까요? 들어 있는 이미지도 함께 지웁니다. 되돌릴 수 없습니다.`)) return;
    try {
      await store.deleteSummary(s.id);
      const cleanup = await store.deleteImages(imagePaths(s.blocks)).then(
        () => "",
        () => " (이미지 파일은 지우지 못했습니다)",
      );
      if (editing?.id === s.id) reset();
      setMessage(`'${s.title}' 항목을 삭제했습니다.${cleanup}`);
      list.reload();
    } catch (e) {
      setMessage(`삭제하지 못했습니다. ${errorText(e)}`);
    }
  };

  return (
    <div className="stack">
      <header className="row">
        <div>
          <h1>요약 자료 등록</h1>
          <p className="muted">과목과 제목을 적고, 글·표·상자·이미지 블록을 원본 순서대로 쌓아 한 항목을 만듭니다.</p>
        </div>
        <Link href="/theory" className="btn">
          이론 검색으로
        </Link>
      </header>

      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h2>{editing ? "항목 고치기" : "새 항목 추가"}</h2>
        <label htmlFor="subject">
          과목
          <input
            id="subject"
            list="subject-list"
            maxLength={LIMITS.subject}
            placeholder="예: 데이터 이해"
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              setErrors([]);
            }}
          />
          <datalist id="subject-list">
            {subjects.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label htmlFor="title">
          제목
          <input
            id="title"
            maxLength={LIMITS.title}
            placeholder="예: 데이터와 데이터베이스의 이해"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setErrors([]);
            }}
          />
        </label>
        <div className="stack-sm">
          <span className="field-label">내용</span>
          <BlockEditor
            blocks={blocks}
            onChange={changeBlocks}
            urls={urls}
            imagesEnabled={store.imagesEnabled}
            onAddImages={(files) => void addImages(files)}
          />
        </div>
        {errors.length > 0 && (
          <ul className="error" role="alert">
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        )}
        <div className="actions">
          {editing && (
            <button type="button" className="btn ghost" onClick={reset} disabled={busy}>
              취소
            </button>
          )}
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? "저장하는 중" : editing ? "고친 내용 저장" : "추가하기"}
          </button>
        </div>
      </form>

      {message && (
        <p className="panel" role="status">
          {message}
        </p>
      )}

      <section className="stack">
        <h2>
          등록된 항목 <span className="muted num">{items.length}개</span>
        </h2>
        {!list.data ? (
          <LoadState error={list.error} retry={list.reload} />
        ) : !items.length ? (
          <p className="muted">아직 등록한 항목이 없습니다.</p>
        ) : (
          <>
            {subjects.length > 1 && (
              <div className="chips">
                {["", ...subjects].map((s) => (
                  <button key={s} className="chip" aria-pressed={active === s} onClick={() => setFilter(s)}>
                    {s || "전체"} {s ? items.filter((x) => x.subject === s).length : items.length}
                  </button>
                ))}
              </div>
            )}
            <ul className="summary-list">
              {shown.map((s) => {
                const stats = blockStats(s.blocks);
                return (
                  <li key={s.id} className="panel admin-item" aria-current={editing?.id === s.id ? "true" : undefined}>
                    <div>
                      <strong>{s.title}</strong>
                      <p className="muted small">
                        {s.subject} · 블록 {s.blocks.length}개
                        {stats.tables > 0 && ` · 표 ${stats.tables}개`}
                        {stats.images > 0 && ` · 이미지 ${stats.images}장`}
                      </p>
                    </div>
                    <div className="actions">
                      <button className="btn" onClick={() => startEdit(s)}>
                        수정
                      </button>
                      <button className="btn ghost" onClick={() => remove(s)}>
                        삭제
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

export default function Page() {
  return (
    <Gate>
      <SummaryAdmin />
    </Gate>
  );
}
