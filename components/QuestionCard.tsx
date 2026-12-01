"use client";

import { BookmarkButton } from "./Bookmarks";
import { StudyNotes } from "./StudyNotes";
import type { Question } from "@/lib/types";

type Props = {
  question: Question;
  selected: number | null;
  revealed: boolean;
  notesOpen?: boolean; // 채점 후 메모와 추가 해설을 펼쳐 둘지
  reviewOnly?: boolean; // 채점 결과 없이 정답만 보여 주는 목록용
  onSelect?: (choice: number) => void;
  onConfirm?: (choice: number) => void;
};

export function QuestionCard({ question, selected, revealed, notesOpen = false, reviewOnly = false, onSelect, onConfirm }: Props) {
  return (
    <article className="question">
      <div className="question-top">
        <p className="tag">{question.subject}</p>
        <BookmarkButton key={question.id} questionId={question.id} />
      </div>
      <h2 className="question-body">{question.body}</h2>
      {question.passage && <div className="passage">{question.passage}</div>}
      <ol className="choices">
        {question.choices.map((choice, i) => {
          const n = i + 1;
          let state = selected === n ? "selected" : "";
          if (revealed && n === question.answer) state = "correct";
          else if (revealed && selected === n) state = "wrong";
          return (
            <li key={n}>
              <button
                type="button"
                data-choice
                className={`choice ${state}`}
                aria-pressed={selected === n}
                disabled={revealed}
                onClick={() => onSelect?.(n)}
                onDoubleClick={() => onConfirm?.(n)}
              >
                <span className="bubble">{n}</span>
                <span>{choice}</span>
                {revealed && n === question.answer && <strong className="mark">정답</strong>}
                {revealed && n === selected && n !== question.answer && <strong className="mark">내 답</strong>}
              </button>
            </li>
          );
        })}
      </ol>
      {revealed && (
        <div className={`explain ${reviewOnly || selected === question.answer ? "correct" : "wrong"}`} role="status">
          <strong>
            {!reviewOnly &&
              (selected === question.answer ? "맞았습니다. " : selected === null ? "답하지 않았습니다. " : "틀렸습니다. ")}
            정답은 {question.answer}번입니다.
          </strong>
          <p>{question.explanation || "등록된 해설이 없습니다."}</p>
        </div>
      )}
      {revealed && <StudyNotes key={question.id} questionId={question.id} defaultOpen={notesOpen} />}
    </article>
  );
}
