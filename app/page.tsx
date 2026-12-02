"use client";

import Link from "next/link";
import { Gate } from "@/components/Gate";
import { LoadState, useLoad } from "@/components/useLoad";
import { store } from "@/lib/store";

const CARDS = [
  { href: "/solve", title: "문제 풀기", text: "과목별 10문제, 바로 채점과 해설" },
  { href: "/mock", title: "모의고사", text: "시간을 정해 두고 실전처럼 점검" },
  { href: "/wrong", title: "오답노트", text: "틀린 문제만 모아서 다시 풀기" },
  { href: "/bookmarks", title: "북마크", text: "표시해 둔 문제만 따로 풀기" },
  { href: "/stats", title: "학습 통계", text: "과목별 정답률과 약한 과목 확인" },
  { href: "/theory", title: "이론 검색", text: "요약 자료와 문제·해설에서 개념 찾기" },
];

function Summary() {
  const { data, error, reload } = useLoad(() => store.subjectCounts());
  if (!data) return <LoadState error={error} retry={reload} />;
  const total = data.reduce((sum, c) => sum + c.count, 0);
  return (
    <dl className="facts">
      <div>
        <dt>과목</dt>
        <dd>{data.length}개</dd>
      </div>
      <div>
        <dt>등록된 문제</dt>
        <dd>{total.toLocaleString("ko-KR")}문제</dd>
      </div>
    </dl>
  );
}

export default function Home() {
  return (
    <div className="stack">
      <header>
        <h1>오늘 풀 문제를 골라 보세요</h1>
        <p className="muted">풀고, 틀린 문제를 다시 보고, 약한 과목을 확인합니다.</p>
      </header>
      <Gate>
        <Summary />
      </Gate>
      <ul className="cards">
        {CARDS.map((c) => (
          <li key={c.href}>
            <Link href={c.href} className="card">
              <strong>{c.title}</strong>
              <span className="muted">{c.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
