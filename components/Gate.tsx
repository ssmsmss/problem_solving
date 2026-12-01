"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useAuth } from "./Providers";
import { isDemo } from "@/lib/supabase";

/** Supabase 모드에서는 로그인한 사용자에게만 내용을 보여 줍니다. */
export function Gate({ children }: { children: ReactNode }) {
  const { ready, user } = useAuth();
  if (isDemo) return <>{children}</>;
  if (!ready) return <p className="muted">확인하는 중입니다.</p>;
  if (!user) {
    return (
      <div className="panel stack">
        <h2>로그인이 필요합니다</h2>
        <p className="muted">문제를 풀고 오답노트와 통계를 저장하려면 로그인해 주세요.</p>
        <Link href="/login" className="btn primary">
          로그인
        </Link>
      </div>
    );
  }
  return <div key={user.id}>{children}</div>;
}
