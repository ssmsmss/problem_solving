"use client";

import { useEffect, useState } from "react";
import { Lightbox } from "./Lightbox";
import { Marked } from "./Marked";
import { BOX_LABEL, imagePaths, type Block } from "@/lib/blocks";
import { store } from "@/lib/store";

/** 보관함 이미지의 임시 주소를 받아 옵니다. */
export function useImageUrls(paths: string[]) {
  const key = paths.join("\n");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!key) return;
    let active = true;
    setFailed(false);
    store.imageUrls(key.split("\n")).then(
      (u) => active && setUrls(u),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [key]);
  return { urls, failed };
}

/** 요약 자료 블록을 순서대로 보여 줍니다. terms 가 있으면 찾은 단어를 강조합니다. */
export function SummaryBlocks({ blocks, terms }: { blocks: Block[]; terms: string[] }) {
  const paths = imagePaths(blocks);
  const { urls, failed } = useImageUrls(paths);
  const [open, setOpen] = useState<number | null>(null);
  const gallery = blocks.flatMap((b) =>
    b.type === "image" && urls[b.path] ? [{ path: b.path, url: urls[b.path], caption: b.caption }] : [],
  );

  return (
    <div className="sb">
      {blocks.map((b, i) => {
        switch (b.type) {
          case "text":
            return (
              <p key={i} className="sb-text">
                <Marked text={b.text} terms={terms} />
              </p>
            );
          case "table":
            return (
              <div key={i} className="sb-table-wrap" tabIndex={0} role="region" aria-label="표">
                <table className="sb-table">
                  <thead>
                    <tr>
                      {b.rows[0].map((c, j) => (
                        <th key={j} scope="col">
                          <Marked text={c} terms={terms} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.slice(1).map((r, ri) => (
                      <tr key={ri}>
                        {r.map((c, j) => (
                          <td key={j}>
                            <Marked text={c} terms={terms} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "box":
            return (
              <aside key={i} className={`sb-box ${b.kind}`}>
                <p className="sb-box-title">
                  <span className="sb-box-kind">{BOX_LABEL[b.kind]}</span>
                  {b.title && <Marked text={b.title} terms={terms} />}
                </p>
                {b.text && (
                  <p className="sb-text">
                    <Marked text={b.text} terms={terms} />
                  </p>
                )}
              </aside>
            );
          case "image": {
            const url = urls[b.path];
            const at = gallery.findIndex((g) => g.path === b.path);
            return (
              <figure key={i} className="sb-figure">
                {url ? (
                  <button type="button" className="sb-image-btn" onClick={() => setOpen(at)} aria-label="이미지 크게 보기">
                    {/* eslint-disable-next-line @next/next/no-img-element -- 잠시 쓰는 서명 주소 */}
                    <img src={url} alt={b.caption || "요약 자료 이미지"} loading="lazy" />
                  </button>
                ) : (
                  <p className="sb-image-missing muted small">
                    {failed ? "이미지를 불러오지 못했습니다." : "이미지를 불러오는 중입니다."}
                  </p>
                )}
                {b.caption && (
                  <figcaption>
                    <Marked text={b.caption} terms={terms} />
                  </figcaption>
                )}
              </figure>
            );
          }
        }
      })}
      {open !== null && gallery.length > 0 && (
        <Lightbox images={gallery} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
