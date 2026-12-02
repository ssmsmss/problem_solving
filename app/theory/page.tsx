"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Gate } from "@/components/Gate";
import { useAuth } from "@/components/Providers";
import { Marked } from "@/components/Marked";
import { QuestionCard } from "@/components/QuestionCard";
import { SummaryBlocks } from "@/components/SummaryBlocks";
import { errorText, LoadState, useLoad } from "@/components/useLoad";
import { store } from "@/lib/store";
import { blockStats } from "@/lib/blocks";
import { snippet, splitTerms } from "@/lib/summary";
import type { Question, Summary } from "@/lib/types";

type Result = { query: string; subject: string; summaries: Summary[]; questions: Question[] };

function readQuery(): string {
  try {
    return new URLSearchParams(window.location.search).get("q") ?? "";
  } catch {
    return "";
  }
}

function TheoryPage() {
  const { isAdmin } = useAuth();
  // 과목 목록과 '검색어 없음' 화면에 쓰는 전체 목록
  const all = useLoad(() => store.searchSummaries("", null));
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [opened, setOpened] = useState<string | null>(null);
  const request = useRef(0);
  // 주소의 검색어(?q=)를 먼저 읽은 뒤에만 주소를 고칩니다. 읽기 전에 고치면 검색어가 지워집니다.
  const [urlRead, setUrlRead] = useState(false);

  useEffect(() => {
    setQuery(readQuery());
    setUrlRead(true);
  }, []);

  const terms = splitTerms(query);
  const key = terms.join(" ");

  useEffect(() => {
    if (!urlRead) return;
    try {
      const url = new URL(window.location.href);
      if (key) url.searchParams.set("q", key);
      else url.searchParams.delete("q");
      window.history.replaceState(null, "", url);
    } catch {
      // 주소 갱신은 편의 기능이라 실패해도 검색은 계속합니다.
    }
    if (!key) {
      setResult(null);
      return;
    }
    const id = ++request.current;
    const timer = setTimeout(async () => {
      try {
        const [summaries, questions] = await Promise.all([
          store.searchSummaries(key, subject || null),
          store.searchQuestions(key),
        ]);
        if (id === request.current) {
          setResult({ query: key, subject, summaries, questions });
          setError("");
        }
      } catch (e) {
        if (id === request.current) setError(errorText(e));
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [key, subject, urlRead]);

  if (!all.data) return <LoadState error={all.error} retry={all.reload} />;

  const subjects = [...new Set(all.data.map((s) => s.subject))].sort((a, b) => a.localeCompare(b, "ko"));
  const active = subjects.includes(subject) ? subject : "";
  const browse = all.data.filter((s) => !active || s.subject === active);
  const shownTerms = result ? splitTerms(result.query) : [];

  const badges = (s: Summary) => {
    const { images, tables } = blockStats(s.blocks);
    return [tables && `표 ${tables}개`, images && `이미지 ${images}장`].filter(Boolean).join(" · ");
  };

  const item = (s: Summary, withSnippet: boolean) => (
    <li key={s.id}>
      <details
        className="summary-item"
        open={opened === s.id}
        onToggle={(e) => {
          const isOpen = (e.currentTarget as HTMLDetailsElement).open;
          if (isOpen) setOpened(s.id);
          else if (opened === s.id) setOpened(null);
        }}
      >
        <summary>
          <strong>
            <Marked text={s.title} terms={shownTerms} />
          </strong>
          <span className="muted small">
            {s.subject}
            {badges(s) && ` · ${badges(s)}`}
          </span>
          {withSnippet && opened !== s.id && (
            <span className="snippet">
              <Marked text={snippet(s.body, shownTerms)} terms={shownTerms} />
            </span>
          )}
        </summary>
        {opened === s.id && (
          <div className="summary-body">
            <SummaryBlocks blocks={s.blocks} terms={shownTerms} />
          </div>
        )}
      </details>
    </li>
  );

  return (
    <div className="stack">
      <header className="row">
        <div>
          <h1>이론 검색</h1>
          <p className="muted">요약 자료와 문제·해설에서 찾습니다. 여러 단어를 띄어 쓰면 모두 들어간 항목만 보여 줍니다.</p>
        </div>
        {isAdmin && (
          <Link href="/admin/summaries" className="btn">
            요약 자료 등록
          </Link>
        )}
      </header>
      <input
        type="search"
        className="search"
        placeholder="예: 정규화, 3V, 군집"
        aria-label="검색어"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpened(null);
        }}
        autoFocus
      />
      {subjects.length > 1 && (
        <div className="chips">
          {["", ...subjects].map((s) => (
            <button
              key={s}
              className="chip"
              aria-pressed={active === s}
              onClick={() => {
                setSubject(s);
                setOpened(null);
              }}
            >
              {s || "전체"}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p className="panel error" role="alert">
          검색하지 못했습니다. {error}
        </p>
      )}

      {!key && (
        <>
          {!browse.length ? (
            <p className="panel">
              등록된 요약 자료가 없습니다.
              {isAdmin && " 오른쪽 위 '요약 자료 등록'에서 올릴 수 있습니다."}
            </p>
          ) : (
            <section className="stack">
              <h2>
                전체 목록 <span className="muted num">{browse.length}개</span>
              </h2>
              <ul className="summary-list">{browse.map((s) => item(s, false))}</ul>
            </section>
          )}
        </>
      )}

      {key && !result && !error && <p className="muted">찾는 중입니다.</p>}

      {key && result && (
        <>
          <section className="stack" aria-live="polite">
            <h2>
              요약 자료 <span className="muted num">{result.summaries.length}건</span>
            </h2>
            {result.summaries.length ? (
              <ul className="summary-list">{result.summaries.map((s) => item(s, true))}</ul>
            ) : (
              <p className="muted">요약 자료에서 찾지 못했습니다.</p>
            )}
          </section>
          <section className="stack">
            <h2>
              관련 문제 <span className="muted num">{result.questions.length}건</span>
            </h2>
            {result.questions.length ? (
              <ul className="summary-list">
                {result.questions.map((q) => (
                  <li key={q.id}>
                    <details className="summary-item">
                      <summary>
                        <span className="muted small">{q.subject}</span>
                        <span>
                          <Marked text={q.body} terms={shownTerms} />
                        </span>
                      </summary>
                      <QuestionCard question={q} selected={null} revealed reviewOnly />
                    </details>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">문제와 해설에서 찾지 못했습니다.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Gate>
      <TheoryPage />
    </Gate>
  );
}
