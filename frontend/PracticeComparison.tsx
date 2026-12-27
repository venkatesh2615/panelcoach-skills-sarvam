import "./tutor-evidence.css";

type Attempt = {
  question: string;
  answer: string;
  evidence: (string | null)[];
  uncertain?: boolean[];
  rubricVersion?: string;
  score: number;
};

export const practiceCriteria = ["Concrete action", "Why it works", "How to verify"];

export function comparable(first: Attempt, next: Attempt) {
  return Boolean(first?.rubricVersion && first.rubricVersion === next?.rubricVersion &&
    first.question === next.question && [first,next].every(a =>
      a.evidence?.length === 3 && a.evidence.every(span => !span || a.answer?.includes(span))));
}

export function PracticeComparison({first, next, transfer}: {
  first: Attempt; next: Attempt; transfer: () => void;
}) {
  const compare = comparable(first, next);
  return (
    <section className="learningResult practiceEvidence" aria-label="Learning progress">
      <small>Practice only · Interview score unchanged</small>
      <h2>{compare ? first.score + "% → " : ""}{next.score}%</h2>
      {compare ? <>
        <p>Same question, same three checks. Highlighted words show newly supported criteria.</p>
        {practiceCriteria.map((criterion, i) => {
          const before = first.evidence[i], after = next.evidence[i];
          const uncertain = first.uncertain?.[i] || next.uncertain?.[i];
          return <div className="practicePair" key={criterion}>
            <b>{criterion}{uncertain ? " · Needs review" : !after ? " · Still to practise" : !before ? " · Added" : ""}</b>
            <div><small>First answer</small><div dir="auto">{before || "No supporting words found"}</div></div>
            <div><small>Retry</small><div dir="auto">
              {after && !before && !uncertain ? <mark>{after}</mark> : after || "No supporting words found"}
            </div></div>
          </div>;
        })}
      </> : <p>The original wording or matching rubric is unavailable. This result covers your latest answer only.</p>}
      <button onClick={transfer}>Try a new problem</button>
    </section>
  );
}
