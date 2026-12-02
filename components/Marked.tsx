import { highlight } from "@/lib/summary";

/** 검색어와 겹치는 부분을 <mark> 로 강조합니다. */
export function Marked({ text, terms }: { text: string; terms: string[] }) {
  return (
    <>
      {highlight(text, terms).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : p.text))}
    </>
  );
}
