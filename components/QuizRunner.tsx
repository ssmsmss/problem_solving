"use client";

import { useRef, useState } from "react";
import { QuestionCard } from "./QuestionCard";
import { useKeys } from "./useKeys";
import { errorText } from "./useLoad";
import { percent } from "@/lib/quiz";
import { store } from "@/lib/store";
import type { Mode, Question } from "@/lib/types";

type Props = { questions: Question[]; mode: Mode; onExit: () => void };

/** 한 문제씩 풀고 바로 채점하는 화면 */
export function QuizRunner({ questions, mode, onExit }: Props) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [correct, setCorrect] = useState(0);
  const [done, setDone] = useState(false);
  const [saveError, setSaveError] = useState("");
  const lock = useRef(false); // 같은 문제가 두 번 저장되지 않도록

  const question = questions[index];

  const submit = (choice: number | null) => {
    if (done || lock.current || choice === null) return;
    lock.current = true;
    setSelected(choice);
    setRevealed(true);
    if (choice === question.answer) setCorrect((c) => c + 1);
    store.saveAttempt({ questionId: question.id, selected: choice }, mode).catch((e) => setSaveError(errorText(e)));
  };

  const next = () => {
    if (index + 1 >= questions.length) return setDone(true);
    lock.current = false;
    setIndex(index + 1);
    setSelected(null);
    setRevealed(false);
  };

  const pick = (n: number) => () => {
    if (!revealed && !done) setSelected(n);
  };
  useKeys({
    "1": pick(1),
    "2": pick(2),
    "3": pick(3),
    "4": pick(4),
    Enter: () => (done ? undefined : revealed ? next() : submit(selected)),
  });

  if (done) {
    return (
      <div className="panel stack center">
        <p className="muted">이번 세트 결과</p>
        <p className="score">{percent(correct, questions.length)}점</p>
        <p>
          {questions.length}문제 중 {correct}문제를 맞혔습니다.
        </p>
        {saveError && <p className="error">일부 기록을 저장하지 못했습니다. {saveError}</p>}
        <button className="btn primary" onClick={onExit}>
          목록으로 돌아가기
        </button>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="quiz-head">
        <button className="btn ghost" onClick={onExit}>
          그만 풀기
        </button>
        <span className="num">
          {index + 1} / {questions.length}
        </span>
        <span className="num">정답 {correct}</span>
      </div>
      <progress max={questions.length} value={index + (revealed ? 1 : 0)} aria-label="진행률" />
      <QuestionCard question={question} selected={selected} revealed={revealed} notesOpen onSelect={setSelected} onConfirm={submit} />
      {saveError && (
        <p className="error" role="alert">
          기록을 저장하지 못했습니다. {saveError}
        </p>
      )}
      <div className="actions">
        <span className="muted hint">숫자키 1~4로 선택, Enter로 제출과 다음</span>
        {revealed ? (
          <button className="btn primary" onClick={next}>
            {index + 1 === questions.length ? "결과 보기" : "다음 문제"}
          </button>
        ) : (
          <button className="btn primary" disabled={selected === null} onClick={() => submit(selected)}>
            정답 확인
          </button>
        )}
      </div>
    </div>
  );
}
