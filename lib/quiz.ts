import type { Answer, Question, SubjectCount, SubjectStat } from "./types.ts";

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 모의고사 문항 수를 과목별 보유 문제 수에 비례해 나눕니다. */
export function allocate(counts: SubjectCount[], total: number): SubjectCount[] {
  const available = counts.reduce((sum, c) => sum + c.count, 0);
  const target = Math.min(total, available);
  if (target <= 0) return [];
  const rows = counts.map((c) => {
    const exact = (c.count * target) / available;
    return { subject: c.subject, count: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  let left = target - rows.reduce((sum, r) => sum + r.count, 0);
  for (const row of [...rows].sort((a, b) => b.rest - a.rest)) {
    if (left === 0) break;
    row.count += 1;
    left -= 1;
  }
  return rows.filter((r) => r.count > 0).map(({ subject, count }) => ({ subject, count }));
}

export function summarize(questions: Question[], answers: Answer[]): SubjectStat[] {
  const selected = new Map(answers.map((a) => [a.questionId, a.selected]));
  const stats = new Map<string, SubjectStat>();
  for (const q of questions) {
    const stat = stats.get(q.subject) ?? { subject: q.subject, total: 0, correct: 0 };
    stat.total += 1;
    if (selected.get(q.id) === q.answer) stat.correct += 1;
    stats.set(q.subject, stat);
  }
  return [...stats.values()].sort((a, b) => a.subject.localeCompare(b.subject, "ko"));
}

export function percent(correct: number, total: number): number {
  return total === 0 ? 0 : Math.round((correct / total) * 100);
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
