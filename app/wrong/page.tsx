"use client";

import Link from "next/link";
import { useState } from "react";
import { Gate } from "@/components/Gate";
import { QuestionCard } from "@/components/QuestionCard";
import { QuizRunner } from "@/components/QuizRunner";
import { LoadState, useLoad } from "@/components/useLoad";
import { shuffle } from "@/lib/quiz";
import { store } from "@/lib/store";
import type { Question } from "@/lib/types";

function Wrong() {
  const { data, error, reload } = useLoad(() => store.wrongNotes());
  const [subject, setSubject] = useState("");
  const [session, setSession] = useState<Question[] | null>(null);
  const [shown, setShown] = useState(20);

  if (session) {
    return (
      <QuizRunner
        questions={session}
        mode="wrong"
        onExit={() => {
          setSession(null);
          reload();
        }}
      />
    );
  }
  if (!data) return <LoadState error={error} retry={reload} />;
  if (!data.length) {
    return (
      <div className="panel stack">
        <h1>오답노트</h1>
        <p>다시 볼 문제가 없습니다.</p>
        <Link href="/solve" className="btn primary">
          문제 풀러 가기
        </Link>
      </div>
    );
  }

  const subjects = [...new Set(data.map((w) => w.subject))].sort((a, b) => a.localeCompare(b, "ko"));
  const active = subjects.includes(subject) ? subject : "";
  const list = data.filter((w) => !active || w.subject === active);

  return (
    <div className="stack">
      <header className="row">
        <div>
          <h1>오답노트</h1>
          <p className="muted">다시 풀어서 맞힌 문제는 목록에서 빠집니다.</p>
        </div>
        <button className="btn primary" onClick={() => setSession(shuffle(list).slice(0, 10))}>
          {Math.min(10, list.length)}문제 다시 풀기
        </button>
      </header>
      <div className="chips">
        {["", ...subjects].map((s) => (
          <button
            key={s}
            className="chip"
            aria-pressed={active === s}
            onClick={() => {
              setSubject(s);
              setShown(20);
            }}
          >
            {s || "전체"} {s ? data.filter((w) => w.subject === s).length : data.length}
          </button>
        ))}
      </div>
      <ul className="wrong-list">
        {list.slice(0, shown).map((w) => (
          <li key={w.id}>
            <details>
              <summary>
                <span>{w.body}</span>
                <span className="muted">
                  {w.subject}, {w.wrongCount}번 틀림
                </span>
              </summary>
              <QuestionCard question={w} selected={w.selected} revealed />
            </details>
          </li>
        ))}
      </ul>
      {shown < list.length && (
        <button className="btn" onClick={() => setShown(shown + 20)}>
          더 보기
        </button>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Gate>
      <Wrong />
    </Gate>
  );
}
