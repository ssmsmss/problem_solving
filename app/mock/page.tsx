"use client";

import { useEffect, useRef, useState } from "react";
import { Gate } from "@/components/Gate";
import { QuestionCard } from "@/components/QuestionCard";
import { ScoreBars } from "@/components/ScoreBars";
import { useKeys } from "@/components/useKeys";
import { errorText, LoadState, useLoad } from "@/components/useLoad";
import { allocate, formatTime, percent, shuffle, summarize } from "@/lib/quiz";
import { store } from "@/lib/store";
import type { Answer, Question } from "@/lib/types";

type Exam = { questions: Question[]; minutes: number };

function Setup({ onStart }: { onStart: (exam: Exam) => void }) {
  const { data, error, reload } = useLoad(() => store.subjectCounts());
  const [count, setCount] = useState(50);
  const [minutes, setMinutes] = useState(90);
  const [busy, setBusy] = useState(false);
  const [startError, setStartError] = useState("");
  if (!data) return <LoadState error={error} retry={reload} />;
  const total = data.reduce((sum, c) => sum + c.count, 0);
  if (!total) return <p className="panel">등록된 문제가 없습니다.</p>;

  const start = async () => {
    setBusy(true);
    setStartError("");
    try {
      const sets = await Promise.all(allocate(data, count).map((c) => store.randomQuestions(c.subject, c.count)));
      onStart({ questions: sets.flatMap((s) => shuffle(s)), minutes });
    } catch (e) {
      setStartError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <header>
        <h1>모의고사</h1>
        <p className="muted">문항은 과목별 문제 수에 비례해 뽑고, 채점은 제출한 뒤에 합니다.</p>
      </header>
      <div className="panel stack">
        <label htmlFor="count">
          문항 수
          <select id="count" value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {[10, 20, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n}문제
              </option>
            ))}
          </select>
        </label>
        <label htmlFor="minutes">
          제한 시간
          <select id="minutes" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            {[10, 20, 30, 60, 90, 120].map((n) => (
              <option key={n} value={n}>
                {n}분
              </option>
            ))}
          </select>
        </label>
        {count > total && <p className="muted">등록된 문제가 {total}개라서 {total}문제로 진행합니다.</p>}
        {startError && <p className="error">시작하지 못했습니다. {startError}</p>}
        <button className="btn primary" disabled={busy} onClick={start}>
          시험 시작
        </button>
      </div>
    </div>
  );
}

function Running({ exam, onExit }: { exam: Exam; onExit: () => void }) {
  const { questions, minutes } = exam;
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [left, setLeft] = useState(minutes * 60);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<{ answers: Answer[]; durationSec: number } | null>(null);
  const [saveError, setSaveError] = useState("");
  const startedAt = useRef(Date.now());
  const submitted = useRef(false);
  const pickedRef = useRef(picked);
  pickedRef.current = picked;

  const save = (answers: Answer[], durationSec: number) => {
    setSaveError("");
    store.submitMock(questions, answers, durationSec).catch((e) => setSaveError(errorText(e)));
  };

  const submit = () => {
    if (submitted.current) return;
    submitted.current = true;
    const answers = questions.map((q) => ({ questionId: q.id, selected: pickedRef.current[q.id] ?? null }));
    const durationSec = Math.min(minutes * 60, Math.round((Date.now() - startedAt.current) / 1000));
    setResult({ answers, durationSec });
    save(answers, durationSec);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    const timer = setInterval(() => {
      const remaining = minutes * 60 - Math.floor((Date.now() - startedAt.current) / 1000);
      setLeft(Math.max(0, remaining));
      if (remaining <= 0) submit();
    }, 500);
    return () => clearInterval(timer);
  }, []);

  const question = questions[index];
  const choose = (n: number) => () => {
    if (!result) setPicked((p) => ({ ...p, [question.id]: n }));
  };
  const move = (step: number) => () => setIndex((i) => Math.min(questions.length - 1, Math.max(0, i + step)));
  useKeys({
    "1": choose(1),
    "2": choose(2),
    "3": choose(3),
    "4": choose(4),
    ArrowLeft: move(-1),
    ArrowRight: move(1),
  });

  if (result) {
    const stats = summarize(questions, result.answers);
    const correct = stats.reduce((sum, s) => sum + s.correct, 0);
    return (
      <div className="stack">
        <div className="panel stack center">
          <p className="muted">모의고사 결과</p>
          <p className="score">{percent(correct, questions.length)}점</p>
          <p>
            {questions.length}문제 중 {correct}문제 정답, 걸린 시간 {formatTime(result.durationSec)}
          </p>
        </div>
        {saveError && (
          <div className="panel stack" role="alert">
            <p className="error">결과를 저장하지 못했습니다. {saveError}</p>
            <button className="btn" onClick={() => save(result.answers, result.durationSec)}>
              다시 저장하기
            </button>
          </div>
        )}
        <section className="panel">
          <h2>과목별 점수</h2>
          <ScoreBars stats={stats} />
        </section>
        <h2>문제 다시 보기</h2>
        {questions.map((q, i) => (
          <QuestionCard key={q.id} question={q} selected={result.answers[i].selected} revealed />
        ))}
        <button className="btn primary" onClick={onExit}>
          새 모의고사
        </button>
      </div>
    );
  }

  const unanswered = questions.filter((q) => picked[q.id] === undefined).length;
  return (
    <div className="stack">
      <div className="quiz-head sticky">
        <span className="num">
          {index + 1} / {questions.length}
        </span>
        <span className={`timer num ${left <= 60 ? "urgent" : ""}`} role="timer">
          남은 시간 {formatTime(left)}
        </span>
        <button className="btn" onClick={() => setConfirming(true)}>
          제출하기
        </button>
      </div>
      {confirming && (
        <div className="panel stack" role="alertdialog" aria-label="제출 확인">
          <p>{unanswered ? `아직 ${unanswered}문제에 답하지 않았습니다. 그래도 제출할까요?` : "답안을 제출할까요?"}</p>
          <div className="actions">
            <button className="btn" onClick={() => setConfirming(false)}>
              계속 풀기
            </button>
            <button className="btn primary" onClick={submit}>
              제출하고 채점
            </button>
          </div>
        </div>
      )}
      <QuestionCard question={question} selected={picked[question.id] ?? null} revealed={false} onSelect={(n) => choose(n)()} />
      <div className="actions">
        <button className="btn" disabled={index === 0} onClick={move(-1)}>
          이전
        </button>
        <button className="btn" disabled={index === questions.length - 1} onClick={move(1)}>
          다음
        </button>
      </div>
      <nav className="omr" aria-label="문항 이동">
        {questions.map((q, i) => (
          <button
            key={q.id}
            className={picked[q.id] !== undefined ? "answered" : ""}
            aria-current={i === index ? "step" : undefined}
            aria-label={`${i + 1}번 ${picked[q.id] !== undefined ? "답함" : "미응답"}`}
            onClick={() => setIndex(i)}
          >
            {i + 1}
          </button>
        ))}
      </nav>
    </div>
  );
}

function Mock() {
  const [exam, setExam] = useState<Exam | null>(null);
  return exam ? <Running exam={exam} onExit={() => setExam(null)} /> : <Setup onStart={setExam} />;
}

export default function Page() {
  return (
    <Gate>
      <Mock />
    </Gate>
  );
}
