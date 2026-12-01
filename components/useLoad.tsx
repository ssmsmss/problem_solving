"use client";

import { useCallback, useEffect, useState } from "react";

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** 화면이 열릴 때 한 번 읽고, reload() 로 다시 읽습니다. */
export function useLoad<T>(loader: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    loader().then(
      (value) => active && setData(value),
      (e) => active && setError(errorText(e)),
    );
    return () => {
      active = false;
    };
    // loader 는 화면마다 고정이므로 version 이 바뀔 때만 다시 읽습니다.
  }, [version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, error, reload };
}

export function LoadState({ error, retry }: { error: string; retry: () => void }) {
  if (!error) return <p className="muted">불러오는 중입니다.</p>;
  return (
    <div className="panel stack" role="alert">
      <p>불러오지 못했습니다. {error}</p>
      <button className="btn" onClick={retry}>
        다시 불러오기
      </button>
    </div>
  );
}
