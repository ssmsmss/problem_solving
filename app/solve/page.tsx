"use client";

import { useState } from "react";
import { Gate } from "@/components/Gate";
import { QuizRunner } from "@/components/QuizRunner";
import { errorText, LoadState, useLoad } from "@/components/useLoad";
import { store } from "@/lib/store";
import type { Question } from "@/lib/types";

function Solve() {
  const { data, error, reload } = useLoad(() => store.subjectCounts());
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [startError, setStartError] = useState("");

  const start = async (subject: string | null) => {
    setBusy(true);
    setStartError("");
    try {
      setQuestions(await store.randomQuestions(subject, 10));
    } catch (e) {
      setStartError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (questions?.length) return <QuizRunner questions={questions} mode="practice" onExit={() => setQuestions(null)} />;
  if (!data) return <LoadState error={error} retry={reload} />;
  if (!data.length) return <p className="panel">등록된 문제가 없습니다. 관리자 계정으로 문제를 먼저 등록해 주세요.</p>;

  return (
    <div className="stack">
      <header className="row">
        <div>
          <h1>과목 선택</h1>
          <p className="muted">한 세트는 최대 10문제이며 매번 무작위로 뽑습니다.</p>
        </div>
        <button className="btn primary" disabled={busy} onClick={() => start(null)}>
          전체에서 랜덤 풀기
        </button>
      </header>
      {startError && <p className="error">문제를 불러오지 못했습니다. {startError}</p>}
      <ul className="cards">
        {data.map((c) => (
          <li key={c.subject}>
            <button className="card" disabled={busy} onClick={() => start(c.subject)}>
              <strong>{c.subject}</strong>
              <span className="muted num">{c.count}문제</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Page() {
  return (
    <Gate>
      <Solve />
    </Gate>
  );
}
