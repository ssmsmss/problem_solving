import { percent } from "@/lib/quiz";
import type { SubjectStat } from "@/lib/types";

export function ScoreBars({ stats }: { stats: SubjectStat[] }) {
  return (
    <ul className="bars">
      {stats.map((s) => (
        <li key={s.subject}>
          <div className="bar-label">
            <span>{s.subject}</span>
            <span className="num">
              {percent(s.correct, s.total)}% ({s.correct}/{s.total})
            </span>
          </div>
          <div className="bar">
            <div style={{ width: `${percent(s.correct, s.total)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
