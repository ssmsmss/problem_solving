"use client";

import Link from "next/link";
import { useState } from "react";
import { Gate } from "@/components/Gate";
import { useAuth } from "@/components/Providers";
import { errorText, LoadState, useLoad } from "@/components/useLoad";
import { store } from "@/lib/store";
import { checkSummary, LIMITS } from "@/lib/summary";
import type { NewSummary, Summary } from "@/lib/types";

const EMPTY: NewSummary = { subject: "", title: "", body: "" };

function SummaryAdmin() {
  const { isAdmin } = useAuth();
  const list = useLoad(() => store.searchSummaries("", null));
  const [form, setForm] = useState<NewSummary>(EMPTY);
  const [editing, setEditing] = useState<Summary | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("");
  if (!isAdmin) return <p className="panel">관리자 계정만 요약 자료를 등록할 수 있습니다.</p>;

  const items = list.data ?? [];
  const subjects = [...new Set(items.map((s) => s.subject))].sort((a, b) => a.localeCompare(b, "ko"));
  const active = subjects.includes(filter) ? filter : "";
  const shown = items.filter((s) => !active || s.subject === active);
  const dirty = editing
    ? form.subject !== editing.subject || form.title !== editing.title || form.body !== editing.body
    : form.title !== "" || form.body !== "";

  const set = (key: keyof NewSummary) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors([]);
    setMessage("");
  };

  // 저장하거나 취소한 뒤에는 과목만 남겨 같은 과목으로 이어서 추가하기 쉽게 합니다.
  const reset = () => {
    setForm((f) => ({ ...EMPTY, subject: f.subject }));
    setEditing(null);
    setErrors([]);
  };

  const save = async () => {
    const { item, errors: found } = checkSummary(form);
    if (found.length) {
      setErrors(found);
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      if (editing) {
        await store.updateSummary(editing.id, item);
        setMessage(`'${item.title}' 항목을 고쳤습니다.`);
      } else {
        await store.addSummary(item);
        setMessage(`'${item.title}' 항목을 추가했습니다. 같은 과목으로 이어서 추가할 수 있습니다.`);
      }
      reset();
      list.reload();
    } catch (e) {
      setMessage(`저장하지 못했습니다. ${errorText(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (s: Summary) => {
    if (dirty && !window.confirm("작성 중인 내용이 있습니다. 버리고 이 항목을 고칠까요?")) return;
    setEditing(s);
    setForm({ subject: s.subject, title: s.title, body: s.body });
    setErrors([]);
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (s: Summary) => {
    if (!window.confirm(`'${s.title}' 항목을 삭제할까요? 되돌릴 수 없습니다.`)) return;
    try {
      await store.deleteSummary(s.id);
      if (editing?.id === s.id) reset();
      setMessage(`'${s.title}' 항목을 삭제했습니다.`);
      list.reload();
    } catch (e) {
      setMessage(`삭제하지 못했습니다. ${errorText(e)}`);
    }
  };

  return (
    <div className="stack">
      <header className="row">
        <div>
          <h1>요약 자료 등록</h1>
          <p className="muted">과목, 제목, 내용을 적어 한 항목씩 추가합니다. 내용은 쓴 그대로(줄바꿈 포함) 보입니다.</p>
        </div>
        <Link href="/theory" className="btn">
          이론 검색으로
        </Link>
      </header>

      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h2>{editing ? "항목 고치기" : "새 항목 추가"}</h2>
        <label htmlFor="subject">
          과목
          <input
            id="subject"
            list="subject-list"
            maxLength={LIMITS.subject}
            placeholder="예: 데이터 이해"
            value={form.subject}
            onChange={(e) => set("subject")(e.target.value)}
          />
          <datalist id="subject-list">
            {subjects.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label htmlFor="title">
          제목
          <input
            id="title"
            maxLength={LIMITS.title}
            placeholder="예: DIKW 피라미드"
            value={form.title}
            onChange={(e) => set("title")(e.target.value)}
          />
        </label>
        <label htmlFor="body">
          내용
          <textarea
            id="body"
            rows={12}
            placeholder={"예:\n데이터 → 정보 → 지식 → 지혜 순으로 의미가 깊어진다.\n- 데이터: 가공하지 않은 사실"}
            value={form.body}
            onChange={(e) => set("body")(e.target.value)}
          />
          <span className="muted small num">
            {form.body.length.toLocaleString()} / {LIMITS.body.toLocaleString()}자
          </span>
        </label>
        {errors.length > 0 && (
          <ul className="error" role="alert">
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        )}
        <div className="actions">
          {editing && (
            <button type="button" className="btn ghost" onClick={reset}>
              취소
            </button>
          )}
          <button type="submit" className="btn primary" disabled={busy}>
            {editing ? "고친 내용 저장" : "추가하기"}
          </button>
        </div>
      </form>

      {message && (
        <p className="panel" role="status">
          {message}
        </p>
      )}

      <section className="stack">
        <h2>
          등록된 항목 <span className="muted num">{items.length}개</span>
        </h2>
        {!list.data ? (
          <LoadState error={list.error} retry={list.reload} />
        ) : !items.length ? (
          <p className="muted">아직 등록한 항목이 없습니다.</p>
        ) : (
          <>
            {subjects.length > 1 && (
              <div className="chips">
                {["", ...subjects].map((s) => (
                  <button key={s} className="chip" aria-pressed={active === s} onClick={() => setFilter(s)}>
                    {s || "전체"} {s ? items.filter((x) => x.subject === s).length : items.length}
                  </button>
                ))}
              </div>
            )}
            <ul className="summary-list">
              {shown.map((s) => (
                <li key={s.id} className="panel admin-item" aria-current={editing?.id === s.id ? "true" : undefined}>
                  <div>
                    <strong>{s.title}</strong>
                    <p className="muted small">
                      {s.subject} · {s.body.length.toLocaleString()}자
                    </p>
                  </div>
                  <div className="actions">
                    <button className="btn" onClick={() => startEdit(s)}>
                      수정
                    </button>
                    <button className="btn ghost" onClick={() => remove(s)}>
                      삭제
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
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
