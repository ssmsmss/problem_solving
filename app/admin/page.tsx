"use client";

import { useState, type ChangeEvent } from "react";
import { Gate } from "@/components/Gate";
import { useAuth } from "@/components/Providers";
import { errorText } from "@/components/useLoad";
import { COLUMNS, decodeText, parseTable, toQuestions } from "@/lib/import";
import { store } from "@/lib/store";

function Admin() {
  const { isAdmin } = useAuth();
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (!isAdmin) return <p className="panel">관리자 계정만 문제를 등록할 수 있습니다.</p>;

  const parsed = text.trim() ? toQuestions(parseTable(text)) : null;

  const readFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setText(decodeText(await file.arrayBuffer()));
    setMessage("");
    e.target.value = "";
  };

  const save = async () => {
    if (!parsed) return;
    setBusy(true);
    setMessage("");
    try {
      const count = await store.importQuestions(parsed.questions);
      setText("");
      setMessage(`${count}문제를 저장했습니다.`);
    } catch (e) {
      setMessage(`저장하지 못했습니다. ${errorText(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <header>
        <h1>문제 등록</h1>
        <p className="muted">
          엑셀에서 첫 줄(열 이름)까지 복사해 붙여넣거나 CSV 파일을 선택하세요. 열 이름: {COLUMNS.join(", ")} (지문과 해설은
          비워도 됩니다)
        </p>
        <p>
          <a href="/question-template.csv" download>
            CSV 양식 내려받기
          </a>
        </p>
      </header>
      <label htmlFor="file">
        CSV 파일
        <input id="file" type="file" accept=".csv,.tsv,.txt" onChange={readFile} />
      </label>
      <label htmlFor="paste">
        붙여넣기
        <textarea id="paste" rows={10} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {parsed && (
        <div className="panel stack">
          <p>
            등록할 문제 <strong>{parsed.questions.length}개</strong>, 오류 {parsed.errors.length}건
          </p>
          {parsed.errors.length > 0 && (
            <ul className="error">
              {parsed.errors.slice(0, 20).map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          )}
          {parsed.questions.slice(0, 3).map((q, i) => (
            <p key={i} className="muted">
              [{q.subject}] {q.body} (정답 {q.answer}번)
            </p>
          ))}
          <button className="btn primary" disabled={busy || !parsed.questions.length} onClick={save}>
            {parsed.errors.length ? "오류 없는 문제만 저장" : "저장하기"}
          </button>
        </div>
      )}
      {message && (
        <p className="panel" role="status">
          {message}
        </p>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Gate>
      <Admin />
    </Gate>
  );
}
