"use client";

import { useState } from "react";
import { Gate } from "@/components/Gate";
import { ScoreBars } from "@/components/ScoreBars";
import { errorText, LoadState, useLoad } from "@/components/useLoad";
import { formatTime, percent } from "@/lib/quiz";
import { store } from "@/lib/store";

function Stats() {
  const { data, error, reload } = useLoad(() => Promise.all([store.subjectStats(), store.mockResults()]));
  const [confirming, setConfirming] = useState(false);
  const [resetError, setResetError] = useState("");
  if (!data) return <LoadState error={error} retry={reload} />;
  const [stats, mocks] = data;
  const total = stats.reduce((sum, s) => sum + s.total, 0);
  const correct = stats.reduce((sum, s) => sum + s.correct, 0);
  const weakest = [...stats].sort((a, b) => a.correct / a.total - b.correct / b.total)[0];

  const reset = async () => {
    setResetError("");
    try {
      await store.resetProgress();
      setConfirming(false);
      reload();
    } catch (e) {
      setResetError(errorText(e));
    }
  };

  return (
    <div className="stack">
      <h1>학습 통계</h1>
      {total === 0 ? (
        <p className="panel">아직 풀이 기록이 없습니다. 문제를 풀면 여기에 정답률이 쌓입니다.</p>
      ) : (
        <>
          <dl className="facts">
            <div>
              <dt>푼 횟수</dt>
              <dd>{total}회</dd>
            </div>
            <div>
              <dt>전체 정답률</dt>
              <dd>{percent(correct, total)}%</dd>
            </div>
            <div>
              <dt>보완할 과목</dt>
              <dd>{weakest.subject}</dd>
            </div>
          </dl>
          <section className="panel">
            <h2>과목별 정답률</h2>
            <ScoreBars stats={stats} />
          </section>
        </>
      )}
      <section className="panel">
        <h2>모의고사 기록</h2>
        {mocks.length === 0 ? (
          <p className="muted">응시한 모의고사가 없습니다.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>응시일</th>
                  <th>점수</th>
                  <th>정답</th>
                  <th>시간</th>
                </tr>
              </thead>
              <tbody>
                {mocks.map((m) => (
                  <tr key={m.id}>
                    <td>{new Date(m.createdAt).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td>{percent(m.correct, m.total)}점</td>
                    <td>
                      {m.correct}/{m.total}
                    </td>
                    <td>{formatTime(m.durationSec)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {(total > 0 || mocks.length > 0) &&
        (confirming ? (
          <div className="panel stack" role="alertdialog" aria-label="기록 삭제 확인">
            <p>풀이 기록, 오답노트, 모의고사 기록을 모두 지웁니다. 되돌릴 수 없습니다.</p>
            {resetError && <p className="error">삭제하지 못했습니다. {resetError}</p>}
            <div className="actions">
              <button className="btn" onClick={() => setConfirming(false)}>
                취소
              </button>
              <button className="btn danger" onClick={reset}>
                모두 삭제
              </button>
            </div>
          </div>
        ) : (
          <button className="btn ghost" onClick={() => setConfirming(true)}>
            학습 기록 초기화
          </button>
        ))}
    </div>
  );
}

export default function Page() {
  return (
    <Gate>
      <Stats />
    </Gate>
  );
}
