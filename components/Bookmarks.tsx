"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { errorText } from "./useLoad";
import { store } from "@/lib/store";
import { isDemo } from "@/lib/supabase";

type Bookmarks = {
  ids: Set<string> | null; // null = 아직 읽지 못함
  loadError: string;
  reload: () => void;
  set: (questionId: string, on: boolean) => Promise<void>;
};

const Context = createContext<Bookmarks>({ ids: null, loadError: "", reload: () => {}, set: async () => {} });
export const useBookmarks = () => useContext(Context);

export function BookmarksProvider({ userId, children }: { userId: string | undefined; children: ReactNode }) {
  const [ids, setIds] = useState<Set<string> | null>(null);
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setIds(null);
    setLoadError("");
    if (isDemo || userId) {
      store.bookmarkIds().then(
        (list) => active && setIds(new Set(list)),
        (e) => active && setLoadError(errorText(e)),
      );
    }
    return () => {
      active = false;
    };
  }, [userId, version]);

  const set = async (questionId: string, on: boolean) => {
    await store.setBookmark(questionId, on);
    setIds((previous) => {
      if (!previous) return previous;
      const next = new Set(previous);
      if (on) next.add(questionId);
      else next.delete(questionId);
      return next;
    });
  };

  return (
    <Context.Provider value={{ ids, loadError, reload: () => setVersion((v) => v + 1), set }}>{children}</Context.Provider>
  );
}

export function BookmarkButton({ questionId }: { questionId: string }) {
  const { ids, loadError, reload, set } = useBookmarks();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const on = ids?.has(questionId) ?? false;

  if (loadError) {
    return (
      <button type="button" className="bookmark" title={loadError} onClick={reload}>
        북마크 다시 불러오기
      </button>
    );
  }

  const toggle = async () => {
    setBusy(true);
    setError("");
    try {
      await set(questionId, !on);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <span>
      {error && (
        <span className="error" role="alert">
          저장 실패: {error}{" "}
        </span>
      )}
      <button type="button" className="bookmark" aria-pressed={on} disabled={!ids || busy} onClick={toggle}>
        {on ? "★ 북마크됨" : "☆ 북마크"}
      </button>
    </span>
  );
}
