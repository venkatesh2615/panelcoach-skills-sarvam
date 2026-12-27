import { useState } from "react";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import "./agui-cards.css";

export interface QuizQuestion {
  q: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  ref?: string;
}

export interface QuizPayload {
  title: string;
  questions: QuizQuestion[];
}

export function QuizCard({
  quiz,
  onCite,
  onComplete,
}: {
  quiz: QuizPayload;
  onCite?: (ref: string) => void;
  onComplete?: (score: number, total: number) => void;
}) {
  const [picks, setPicks] = useState<Record<number, number>>({});
  const total = quiz.questions.length;
  const answered = Object.keys(picks).length;
  const correct = quiz.questions.reduce(
    (sum, item, idx) => sum + (picks[idx] === item.correctIndex ? 1 : 0),
    0,
  );
  const finished = total > 0 && answered === total;

  function choose(qIdx: number, optIdx: number) {
    if (picks[qIdx] !== undefined) return;
    const next = { ...picks, [qIdx]: optIdx };
    setPicks(next);
    if (Object.keys(next).length === total && onComplete) {
      const score = quiz.questions.reduce(
        (sum, item, idx) => sum + (next[idx] === item.correctIndex ? 1 : 0),
        0,
      );
      onComplete(score, total);
    }
  }

  return (
    <div className="aguiCard quizCard" role="region" aria-label={quiz.title}>
      <div className="aguiHead">
        <div>
          <small>INTERACTIVE QUIZ</small>
          <b>{quiz.title}</b>
        </div>
        <span className="quizScorePill">
          {correct} / {total}
        </span>
      </div>

      <div className="quizList">
        {quiz.questions.map((item, qIdx) => {
          const picked = picks[qIdx];
          const isAnswered = picked !== undefined;
          return (
            <div key={qIdx} className="quizItem">
              <p className="quizPrompt">
                <span>Q{qIdx + 1}.</span> {item.q}
                {item.ref && (
                  <button
                    type="button"
                    className="citePill verified"
                    onClick={() => onCite?.(item.ref!)}
                    title={`Jump to ${item.ref}`}
                  >
                    {item.ref}
                  </button>
                )}
              </p>
              <div className="quizOptions">
                {item.options.slice(0, 4).map((opt, optIdx) => {
                  const isCorrect = optIdx === item.correctIndex;
                  const isPicked = picked === optIdx;
                  const state = !isAnswered
                    ? ""
                    : isCorrect
                      ? " correct"
                      : isPicked
                        ? " wrong"
                        : " dimmed";
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={isAnswered}
                      className={"quizOpt" + state}
                      onClick={() => choose(qIdx, optIdx)}
                    >
                      <span className="optLetter">{String.fromCharCode(65 + optIdx)}</span>
                      <span className="optText">{opt}</span>
                      {isAnswered && isCorrect && <CheckCircle2 size={15} className="optIcon ok" />}
                      {isAnswered && isPicked && !isCorrect && <XCircle size={15} className="optIcon err" />}
                    </button>
                  );
                })}
              </div>
              {isAnswered && (
                <p className={"quizExplain" + (picked === item.correctIndex ? " ok" : " err")}>
                  {item.explanation}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {finished && (
        <div className="quizFooter">
          <b>
            {correct === total
              ? "Perfect score!"
              : correct >= Math.ceil(total * 0.66)
                ? "Strong recall — review the highlighted point."
                : "Good practice — retry after checking the cited passage."}
          </b>
          <button type="button" onClick={() => setPicks({})}>
            <RotateCcw size={14} /> Retry quiz
          </button>
        </div>
      )}
    </div>
  );
}
