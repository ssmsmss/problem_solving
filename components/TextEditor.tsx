"use client";

import { useEffect, useRef, useState } from "react";
import { errorText } from "./useLoad";

type Props = {
  id: string;
  label: string;
  draftKey: string;
  autoSave: boolean;
  load: () => Promise<string>;
  save: (body: string) => Promise<void>;
};

type Status = "loading" | "loadError" | "saved" | "dirty" | "saving" | "error";

// 같은 글의 저장은 순서대로 실행하고, 다시 열 때는 끝나기를 기다립니다.
const queues = new Map<string, Promise<void>>();

// 저장 전 내용은 브라우저에 임시 보관해 창을 닫거나 저장에 실패해도 복구합니다.
const draft = {
  read(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  write(key: string, value: string | null) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // 임시 보관이 불가능해도 저장 기능은 그대로 동작
    }
  },
};

export function TextEditor({ id, label, draftKey, autoSave, load, save }: Props) {
  const [value, setValue] = useState("");
  const [status, setStatus] = useState<Status>("loading");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const latest = useRef("");
  const stored = useRef<string | null>(null); // 서버에 저장된 값, null = 아직 못 읽음
  const touched = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = () => {
    clearTimeout(timer.current);
    // 기존 내용을 읽기 전에는 저장하지 않음 (빈 값으로 덮어쓰기 방지)
    if (stored.current === null) return;
    const body = latest.current;
    const job = (queues.get(draftKey) ?? Promise.resolve()).then(async () => {
      try {
        if (body !== stored.current) {
          setStatus("saving");
          await save(body);
          stored.current = body;
        }
        if (latest.current === body) {
          draft.write(draftKey, null);
          setStatus("saved");
          setMessage("");
        } else {
          setStatus("dirty");
        }
      } catch (e) {
        setStatus("error");
        setMessage(errorText(e));
      }
    });
    queues.set(draftKey, job);
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;

  useEffect(() => {
    let active = true;
    setStatus("loading");
    (queues.get(draftKey) ?? Promise.resolve()).then(load).then(
      (server) => {
        if (!active) return;
        const kept = draft.read(draftKey);
        const restored = kept !== null && kept !== server;
        stored.current = server;
        latest.current = restored ? kept : server;
        setValue(latest.current);
        setStatus(restored ? "dirty" : "saved");
        setMessage(restored ? "저장되지 않은 이전 입력을 복구했습니다. 확인 후 저장하세요." : "");
        if (!restored) draft.write(draftKey, null);
      },
      (e) => {
        if (!active) return;
        setStatus("loadError");
        setMessage(errorText(e));
      },
    );
    return () => {
      active = false;
    };
  }, [draftKey, attempt]);

  // 다음 문제로 넘어가는 등 화면에서 사라질 때 남은 입력을 저장
  useEffect(
    () => () => {
      if (autoSave && touched.current) flushRef.current();
    },
    [],
  );

  useEffect(() => {
    if (status !== "dirty" && status !== "saving" && status !== "error") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  const change = (next: string) => {
    latest.current = next;
    touched.current = true;
    setValue(next);
    setStatus("dirty");
    setMessage("");
    draft.write(draftKey, next);
    clearTimeout(timer.current);
    if (autoSave) timer.current = setTimeout(() => flushRef.current(), 800);
  };

  const unread = status === "loading" || status === "loadError";
  const text: Record<Status, string> = {
    loading: "불러오는 중",
    loadError: "불러오지 못했습니다.",
    saved: "저장됨",
    dirty: autoSave ? "입력 중" : "저장하지 않은 변경이 있습니다.",
    saving: "저장 중",
    error: "저장하지 못했습니다. 입력한 내용은 남아 있습니다.",
  };

  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        rows={4}
        maxLength={10000}
        value={value}
        disabled={unread}
        onChange={(e) => change(e.target.value)}
        onBlur={() => {
          if (autoSave && touched.current) flush();
        }}
      />
      <div className="editor-foot">
        <span className={status === "error" || status === "loadError" ? "error" : "muted"} role="status">
          {text[status]} {message}
        </span>
        {status === "loadError" ? (
          <button type="button" className="btn" onClick={() => setAttempt(attempt + 1)}>
            다시 불러오기
          </button>
        ) : (
          <button type="button" className="btn" disabled={status !== "dirty" && status !== "error"} onClick={flush}>
            {label} 저장
          </button>
        )}
      </div>
    </div>
  );
}
