import type { SupabaseClient } from "@supabase/supabase-js";
import type { Store } from "./store.ts";
import type { MockResult, Question, SubjectCount, SubjectStat, Summary, SummarySource, WrongItem } from "./types.ts";

const PAGE = 1000; // Data API 가 한 번에 돌려주는 기본 최대 행 수

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

const toQuestion = (r: any): Question => ({
  id: r.id,
  subject: r.subject,
  passage: r.passage,
  body: r.body,
  choices: r.choices,
  answer: r.answer,
  explanation: r.explanation,
});

const toSummary = (r: any): Summary => ({
  id: r.id,
  subject: r.subject,
  source: r.source,
  title: r.title,
  body: r.body,
  sortOrder: r.sort_order,
});

export function supabaseStore(db: SupabaseClient): Store {
  async function bookmarkRows(columns: string): Promise<any[]> {
    const all: any[] = [];
    for (let from = 0; ; from += PAGE) {
      const rows = (check(
        await db
          .from("bookmarks")
          .select(columns)
          .order("created_at", { ascending: false })
          .order("question_id")
          .range(from, from + PAGE - 1),
      ) ?? []) as any[];
      all.push(...rows);
      if (rows.length < PAGE) return all;
    }
  }
  // 메모와 추가 해설: 내용이 비면 행을 지우고, 있으면 덮어씀
  async function getText(table: string, questionId: string): Promise<string> {
    const row = check(await db.from(table).select("body").eq("question_id", questionId).maybeSingle()) as any;
    return row?.body ?? "";
  }
  async function putText(table: string, conflict: string, questionId: string, body: string) {
    if (body.trim() === "") {
      check(await db.from(table).delete().eq("question_id", questionId));
    } else {
      check(await db.from(table).upsert({ question_id: questionId, body }, { onConflict: conflict }));
    }
  }

  return {
    async bookmarkIds() {
      return (await bookmarkRows("question_id")).map((r) => r.question_id);
    },
    async setBookmark(questionId, on) {
      if (on) {
        check(
          await db
            .from("bookmarks")
            .upsert({ question_id: questionId }, { onConflict: "user_id,question_id", ignoreDuplicates: true }),
        );
      } else {
        check(await db.from("bookmarks").delete().eq("question_id", questionId));
      }
    },
    async bookmarkedQuestions() {
      return (await bookmarkRows("question_id, questions(*)")).map((r) => toQuestion(r.questions));
    },
    getMemo: (questionId) => getText("memos", questionId),
    saveMemo: (questionId, body) => putText("memos", "user_id,question_id", questionId, body),
    getExtra: (questionId) => getText("extra_explanations", questionId),
    saveExtra: (questionId, body) => putText("extra_explanations", "question_id", questionId, body),
    async searchSummaries(query, subject) {
      const rows = check(await db.rpc("search_summaries", { p_query: query, p_subject: subject }));
      return ((rows ?? []) as any[]).map(toSummary);
    },
    async searchQuestions(query) {
      const rows = check(await db.rpc("search_questions", { p_query: query }));
      return ((rows ?? []) as any[]).map(toQuestion);
    },
    async summarySources() {
      return check(await db.from("summary_sources").select("*").order("subject").order("source")) as SummarySource[];
    },
    async replaceSummaries(subject, source, items) {
      const count = check(
        await db.rpc("replace_summaries", {
          p_subject: subject,
          p_source: source,
          p_items: items.map((s) => ({ title: s.title, body: s.body, sort_order: s.sortOrder })),
        }),
      );
      return count as number;
    },
    async deleteSummaries(subject, source) {
      check(await db.from("summaries").delete().eq("subject", subject).eq("source", source));
    },
    async subjectCounts() {
      return check(await db.from("subject_counts").select("*").order("subject")) as SubjectCount[];
    },
    async randomQuestions(subject, limit) {
      const rows = check(await db.rpc("random_questions", { p_subject: subject, p_limit: limit }));
      return ((rows ?? []) as any[]).map(toQuestion);
    },
    async saveAttempt(answer, mode) {
      check(await db.from("attempts").insert({ question_id: answer.questionId, selected: answer.selected, mode }));
    },
    async submitMock(_questions, answers, durationSec) {
      check(
        await db.rpc("submit_mock", {
          p_answers: answers.map((a) => ({ question_id: a.questionId, selected: a.selected })),
          p_duration_sec: durationSec,
        }),
      );
    },
    async wrongNotes() {
      const all: WrongItem[] = [];
      for (let from = 0; ; from += PAGE) {
        const rows = (check(
          await db
            .from("wrong_notes")
            .select("*")
            .order("last_at", { ascending: false })
            .order("id")
            .range(from, from + PAGE - 1),
        ) ?? []) as any[];
        all.push(...rows.map((r) => ({ ...toQuestion(r), selected: r.selected, wrongCount: r.wrong_count, lastAt: r.last_at })));
        if (rows.length < PAGE) return all;
      }
    },
    async subjectStats() {
      return check(await db.from("subject_stats").select("*").order("subject")) as SubjectStat[];
    },
    async mockResults() {
      const rows = (check(
        await db.from("mock_results").select("*").order("created_at", { ascending: false }).limit(20),
      ) ?? []) as any[];
      return rows.map(
        (r): MockResult => ({
          id: r.id,
          total: r.total,
          correct: r.correct,
          durationSec: r.duration_sec,
          bySubject: r.by_subject,
          createdAt: r.created_at,
        }),
      );
    },
    async resetProgress() {
      const { data } = await db.auth.getUser();
      if (!data.user) throw new Error("로그인이 필요합니다.");
      check(await db.from("attempts").delete().eq("user_id", data.user.id));
      check(await db.from("mock_results").delete().eq("user_id", data.user.id));
    },
    async importQuestions(questions) {
      for (let i = 0; i < questions.length; i += 200) {
        const result = await db.from("questions").upsert(questions.slice(i, i + 200), { onConflict: "content_hash" });
        if (result.error) {
          throw new Error(`${i}문제까지 저장한 뒤 중단되었습니다: ${result.error.message}`);
        }
      }
      return questions.length;
    },
  };
}
