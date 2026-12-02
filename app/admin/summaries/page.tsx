"use client";

import Link from "next/link";
import { useState, type ChangeEvent } from "react";
import { Gate } from "@/components/Gate";
import { useAuth } from "@/components/Providers";
import { errorText, LoadState, useLoad } from "@/components/useLoad";
import { decodeText } from "@/lib/import";
import { store } from "@/lib/store";
import { splitSections, toSummaries } from "@/lib/summary";

const EXAMPLE = `# 정규화
중복을 줄이기 위해 테이블을 나누는 과정입니다.
## 제1정규형
모든 값이 더 나눌 수 없는 하나의 값(원자값)입니다.
## 제2정규형
부분 함수 종속을 없앱니다.`;

function SummaryAdmin() {
  const { isAdmin } = useAuth();
  const sources = useLoad(() => store.summarySources());
  const [subject, setSubject] = useState("");
  const [source, setSource] = useState("");
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (!isAdmin) return <p className="panel">관리자 계정만 요약 자료를 등록할 수 있습니다.</p>;

  const sections = text.trim() ? splitSections(text, source || "요약") : [];
  const parsed = text.trim() ? toSummaries(subject, source, sections) : null;
  const noHeading = text.trim() !== "" && !/^#{1,4}\s/m.test(text);
  const existing = sources.data?.find((s) => s.subject === subject.trim() && s.source === source.trim());
  const subjects = [...new Set((sources.data ?? []).map((s) => s.subject))];

  const readFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setText(decodeText(await file.arrayBuffer()));
    if (!source.trim()) setSource(file.name.replace(/\.[^.]+$/, ""));
    setMessage("");
    e.target.value = "";
  };

  const save = async () => {
    if (!parsed || parsed.errors.length) return;
    setBusy(true);
    setMessage("");
    try {
      const count = await store.replaceSummaries(subject.trim(), source.trim(), parsed.summaries);
      setText("");
      setMessage(`'${source.trim()}' ${count}개 항목을 저장했습니다.`);
      sources.reload();
    } catch (e) {
      setMessage(`저장하지 못했습니다. ${errorText(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (s: string, src: string) => {
    if (!window.confirm(`[${s}] '${src}' 자료를 모두 삭제할까요? 되돌릴 수 없습니다.`)) return;
    try {
      await store.deleteSummaries(s, src);
      setMessage(`'${src}' 자료를 삭제했습니다.`);
      sources.reload();
    } catch (e) {
      setMessage(`삭제하지 못했습니다. ${errorText(e)}`);
    }
  };

  return (
    <div className="stack">
      <header className="row">
        <div>
          <h1>요약 자료 등록</h1>
          <p className="muted">
            텍스트(.txt)나 마크다운(.md) 파일을 고르거나 내용을 붙여넣으세요. <code>#</code>으로 시작하는 줄을 제목으로 삼아
            항목을 나눕니다. 같은 과목·자료 이름으로 다시 올리면 기존 내용을 통째로 바꿉니다.
          </p>
        </div>
        <Link href="/theory" className="btn">
          이론 검색으로
        </Link>
      </header>

      <details className="panel">
        <summary>작성 예시 보기</summary>
        <pre className="example">{EXAMPLE}</pre>
        <p className="muted small">
          한글·워드·PDF 자료는 내용을 복사해 붙여넣고, 나누고 싶은 제목 앞에 <code># </code>(하위 제목은{" "}
          <code>## </code>)을 붙이면 됩니다. 제목이 없으면 자료 전체가 한 항목으로 저장됩니다.
        </p>
      </details>

      <div className="grid-2">
        <label htmlFor="subject">
          과목
          <input id="subject" list="subject-list" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <datalist id="subject-list">
            {subjects.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label htmlFor="source">
          자료 이름
          <input
            id="source"
            placeholder="예: 1과목 요약"
            value={source}
            onChange={(e) => setSource(e.target.value)}
          />
        </label>
      </div>
      <label htmlFor="file">
        파일
        <input id="file" type="file" accept=".md,.markdown,.txt" onChange={readFile} />
      </label>
      <label htmlFor="paste">
        붙여넣기
        <textarea id="paste" rows={12} value={text} onChange={(e) => setText(e.target.value)} />
      </label>

      {parsed && (
        <div className="panel stack">
          <p>
            나뉜 항목 <strong>{parsed.summaries.length}개</strong>
            {parsed.errors.length > 0 && <>, 확인할 것 {parsed.errors.length}건</>}
          </p>
          {noHeading && <p className="muted">제목(#)이 없어 한 항목으로 저장됩니다.</p>}
          {existing && (
            <p className="error">
              같은 이름의 자료가 이미 있습니다. 저장하면 기존 {existing.count}개 항목이 지워지고 새 내용으로 바뀝니다.
            </p>
          )}
          {parsed.errors.length > 0 && (
            <ul className="error">
              {parsed.errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          )}
          <ol className="preview-list">
            {parsed.summaries.slice(0, 15).map((s) => (
              <li key={s.title}>
                {s.title} <span className="muted small num">({s.body.length.toLocaleString()}자)</span>
              </li>
            ))}
            {parsed.summaries.length > 15 && <li className="muted">외 {parsed.summaries.length - 15}개</li>}
          </ol>
          <button
            className="btn primary"
            disabled={busy || parsed.errors.length > 0 || !parsed.summaries.length}
            onClick={save}
          >
            {existing ? "바꿔서 저장하기" : "저장하기"}
          </button>
        </div>
      )}
      {message && (
        <p className="panel" role="status">
          {message}
        </p>
      )}

      <section className="stack">
        <h2>등록된 자료</h2>
        {!sources.data ? (
          <LoadState error={sources.error} retry={sources.reload} />
        ) : !sources.data.length ? (
          <p className="muted">아직 올린 자료가 없습니다.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>과목</th>
                  <th>자료 이름</th>
                  <th>항목</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {sources.data.map((s) => (
                  <tr key={`${s.subject}\u0000${s.source}`}>
                    <td>{s.subject}</td>
                    <td>{s.source}</td>
                    <td className="num">{s.count}</td>
                    <td>
                      <button className="btn ghost" onClick={() => remove(s.subject, s.source)}>
                        삭제
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function Page() {
  return (
    <Gate>
      <SummaryAdmin />
    </Gate>
  );
}
