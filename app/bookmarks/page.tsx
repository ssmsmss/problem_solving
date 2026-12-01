"use client";

import Link from "next/link";
import { useState } from "react";
import { BookmarkButton, useBookmarks } from "@/components/Bookmarks";
import { Gate } from "@/components/Gate";
import { QuestionCard } from "@/components/QuestionCard";
import { QuizRunner } from "@/components/QuizRunner";
import { LoadState, useLoad } from "@/components/useLoad";
import { shuffle } from "@/lib/quiz";
import { store } from "@/lib/store";
import type { Question } from "@/lib/types";

function BookmarkPage() {
  const { data, error, reload } = useLoad(() => store.bookmarkedQuestions());
  const { ids } = useBookmarks();
  const [subject, setSubject] = useState("");
  const [session, setSession] = useState<Question[] | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [shown, setShown] = useState(20);

  if (session) {
    return (
      <QuizRunner
        questions={session}
        mode="bookmark"
        onExit={() => {
          setSession(null);
          reload();
        }}
      />
    );
  }
  if (!data) return <LoadState error={error} retry={reload} />;

  // 이 화면에서 해제한 문제는 바로 목록에서 뺍니다.
  const marked = data.filter((q) => !ids || ids.has(q.id));
  if (!marked.length) {
    return (
      <div className="panel stack">
        <h1>북마크</h1>
        <p>북마크한 문제가 없습니다. 문제 화면의 북마크 버튼을 누르면 여기에 모입니다.</p>
        <Link href="/solve" className="btn primary">
          문제 풀러 가기
        </Link>
      </div>
    );
  }

  const subjects = [...new Set(marked.map((q) => q.subject))].sort((a, b) => a.localeCompare(b, "ko"));
  const active = subjects.includes(subject) ? subject : "";
  const list = marked.filter((q) => !active || q.subject === active);

  return (
    <div className="stack">
      <header className="row">
        <div>
          <h1>북마크</h1>
          <p className="muted">표시해 둔 문제만 무작위 순서로 풉니다.</p>
        </div>
        <div className="actions">
          {list.length > 10 && (
            <button className="btn" onClick={() => setSession(shuffle(list))}>
              {list.length}문제 모두 풀기
            </button>
          )}
          <button className="btn primary" onClick={() => setSession(shuffle(list).slice(0, 10))}>
            {Math.min(10, list.length)}문제 풀기
          </button>
        </div>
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
            {s || "전체"} {s ? marked.filter((q) => q.subject === s).length : marked.length}
          </button>
        ))}
      </div>
      <ul className="wrong-list">
        {list.slice(0, shown).map((q) => (
          <li key={q.id}>
            {opened === q.id ? (
              <>
                <QuestionCard question={q} selected={null} revealed reviewOnly notesOpen />
                <div className="item-actions">
                  <button className="btn ghost" onClick={() => setOpened(null)}>
                    접기
                  </button>
                </div>
              </>
            ) : (
              <div className="panel stack">
                <p className="tag">{q.subject}</p>
                <p>{q.body}</p>
                <div className="actions">
                  <BookmarkButton questionId={q.id} />
                  <button className="btn" onClick={() => setOpened(q.id)}>
                    정답, 해설, 메모 보기
                  </button>
                </div>
              </div>
            )}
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
      <BookmarkPage />
    </Gate>
  );
}
