"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "./Providers";
import { isDemo, supabase } from "@/lib/supabase";

const NAV = [
  { href: "/", label: "홈" },
  { href: "/solve", label: "문제 풀기" },
  { href: "/mock", label: "모의고사" },
  { href: "/wrong", label: "오답노트" },
  { href: "/bookmarks", label: "북마크" },
  { href: "/stats", label: "학습 통계" },
  { href: "/theory", label: "이론 검색" },
];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { user, isAdmin } = useAuth();
  const link = (href: string, label: string) => (
    <Link key={href} href={href} className="nav-link" aria-current={path === href ? "page" : undefined}>
      {label}
    </Link>
  );

  return (
    <div className="shell">
      <aside className="side">
        <Link href="/" className="brand">
          풀이<span>노트</span>
        </Link>
        <nav className="nav" aria-label="주 메뉴">
          {NAV.map((n) => link(n.href, n.label))}
        </nav>
        <div className="account">
          {isAdmin && link("/admin", "문제 등록")}
          {isAdmin && link("/admin/summaries", "요약 자료 등록")}
          {!isDemo &&
            (user ? (
              <button className="nav-link" onClick={() => supabase?.auth.signOut()}>
                로그아웃
              </button>
            ) : (
              link("/login", "로그인")
            ))}
        </div>
      </aside>
      <main className="main">
        {isDemo && (
          <p className="notice">
            데모 모드입니다. 예시 문제를 사용하며 기록은 이 브라우저에만 저장됩니다.
          </p>
        )}
        {children}
      </main>
    </div>
  );
}
