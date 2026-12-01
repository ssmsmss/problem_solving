"use client";

import { useState } from "react";
import { useAuth } from "./Providers";
import { TextEditor } from "./TextEditor";
import { LoadState, useLoad } from "./useLoad";
import { store } from "@/lib/store";

function ExtraText({ questionId }: { questionId: string }) {
  const { data, error, reload } = useLoad(() => store.getExtra(questionId));
  if (data === null) return <LoadState error={error} retry={reload} />;
  return (
    <div>
      <strong>추가 해설</strong>
      <p className={data ? "extra-text" : "muted"}>{data || "추가 해설이 없습니다."}</p>
    </div>
  );
}

/** 채점 후에 보이는 추가 해설(관리자 작성)과 개인 메모. 펼쳤을 때만 읽습니다. */
export function StudyNotes({ questionId, defaultOpen }: { questionId: string; defaultOpen: boolean }) {
  const { user, isAdmin } = useAuth();
  const [open, setOpen] = useState(defaultOpen);
  const owner = user?.id ?? "demo";

  return (
    <details className="notes" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>추가 해설과 내 메모</summary>
      {open && (
        <div className="stack">
          {isAdmin ? (
            <TextEditor
              id={`extra-${questionId}`}
              label="추가 해설"
              draftKey={`draft:${owner}:extra:${questionId}`}
              autoSave={false}
              load={() => store.getExtra(questionId)}
              save={(body) => store.saveExtra(questionId, body)}
            />
          ) : (
            <ExtraText questionId={questionId} />
          )}
          <TextEditor
            id={`memo-${questionId}`}
            label="내 메모"
            draftKey={`draft:${owner}:memo:${questionId}`}
            autoSave
            load={() => store.getMemo(questionId)}
            save={(body) => store.saveMemo(questionId, body)}
          />
        </div>
      )}
    </details>
  );
}
