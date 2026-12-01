"use client";

import { useEffect, useRef } from "react";

/** 숫자키 1~4, Enter, 좌우 화살표 단축키 */
export function useKeys(handlers: Partial<Record<string, () => void>>) {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      // 보기 이외의 버튼, 링크, 접기 제목에서 Enter 는 브라우저 기본 동작을 따름
      if (e.key === "Enter" && target.closest("a, summary, button:not([data-choice])")) return;
      const handler = ref.current[e.key];
      if (handler) {
        e.preventDefault();
        handler();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
