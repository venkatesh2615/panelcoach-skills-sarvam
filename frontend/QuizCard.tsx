import { useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Lightbulb,
  RotateCcw,
  XCircle,
} from "lucide-react";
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

function renderInlineCode(text: string) {
  const parts = String(text || "").split(/(`[^`]+`)/g);
  return parts.map((part, idx) =>
    part.startsWith("`") && part.endsWith("`") && part.length > 2 ? (
      <code key={idx} className="quizInlineCode">
        {part.slice(1, -1)}
      </code>
    ) : (
      <span key={idx}>{part}</span>
    ),
  );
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
  const [step, setStep] = useState(0);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [showHint, setShowHint] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showSummary, setShowSummary] = useState(false);

  const total = quiz.questions.length;
  if (!total) return null;

  const safeStep = Math.min(Math.max(step, 0), total - 1);
  const item = quiz.questions[safeStep];
  const picked = picks[safeStep];
  const isAnswered = picked !== undefined;
  const correct = quiz.questions.reduce(
    (sum, q, idx) => sum + (picks[idx] === q.correctIndex ? 1 : 0),
    0,
  );
  const answered = Object.keys(picks).length;

  function choose(optIdx: number) {
    if (picks[safeStep] !== undefined) return;
    const next = { ...picks, [safeStep]: optIdx };
    setPicks(next);
    if (Object.keys(next).length === total && onComplete) {
      const score = quiz.questions.reduce(
        (sum, q, idx) => sum + (next[idx] === q.correctIndex ? 1 : 0),
        0,
      );
      onComplete(score, total);
    }
  }

  function go(nextIdx: number) {
    setShowHint(false);
    setShowSummary(false);
    setStep(Math.min(Math.max(nextIdx, 0), total - 1));
  }

  function copyQuestion() {
    const lines = [
      `${quiz.title} (${safeStep + 1}/${total})`,
      item.q,
      ...item.options.slice(0, 4).map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`),
    ];
    navigator.clipboard?.writeText(lines.join("\n")).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function retry() {
    setPicks({});
    setStep(0);
    setShowHint(false);
    setShowSummary(false);
  }

  if (showSummary) {
    return (
      <div className="aguiCard quizStepperCard" role="region" aria-label={quiz.title}>
        <div className="quizSummaryTop">
          <div>
            <small className="quizKicker">QUIZ COMPLETE</small>
            <h3 className="quizSummaryTitle">{quiz.title}</h3>
          </div>
          <span className="quizScorePill">
            {correct} / {total}
          </span>
        </div>
        <p className="quizSummaryNote">
          {correct === total
            ? "All questions answered correctly."
            : correct >= Math.ceil(total * 0.66)
              ? "Review any missed question below."
              : "Good practice — revisit the cited passages and try again."}
        </p>
        <div className="quizReviewDots">
          {quiz.questions.map((q, idx) => {
            const ok = picks[idx] === q.correctIndex;
            const missed = picks[idx] !== undefined && !ok;
            return (
              <button
                key={idx}
                type="button"
                className={"quizDotBtn" + (ok ? " ok" : missed ? " err" : "")}
                onClick={() => go(idx)}
              >
                Q{idx + 1} {ok ? "✓" : missed ? "✕" : "·"}
              </button>
            );
          })}
        </div>
        <div className="quizNavRow">
          <button type="button" className="quizGhostBtn" onClick={() => go(0)}>
            Review questions
          </button>
          <button type="button" className="quizNextBtn ready" onClick={retry}>
            <RotateCcw size={14} /> Retry quiz
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="aguiCard quizStepperCard" role="region" aria-label={quiz.title}>
      <div className="quizTopBar">
        <div className="quizQuestionWrap">
          <p className="quizPrompt">{renderInlineCode(item.q)}</p>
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
        </div>
        <div className="quizMetaTools">
          <div className="quizPager" aria-label="Question navigation">
            <button
              type="button"
              disabled={safeStep === 0}
              onClick={() => go(safeStep - 1)}
              aria-label="Previous question"
            >
              <ChevronLeft size={15} />
            </button>
            <span>
              {safeStep + 1} of {total}
            </span>
            <button
              type="button"
              disabled={safeStep === total - 1}
              onClick={() => go(safeStep + 1)}
              aria-label="Next question"
            >
              <ChevronRight size={15} />
            </button>
          </div>
          <button
            type="button"
            className={"quizIconBtn" + (showHint ? " active" : "")}
            onClick={() => setShowHint((v) => !v)}
            aria-pressed={showHint}
            title="Show hint"
            aria-label="Show hint"
          >
            <Lightbulb size={15} />
          </button>
          <button
            type="button"
            className="quizIconBtn"
            onClick={copyQuestion}
            title="Copy question"
            aria-label="Copy question"
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </button>
        </div>
      </div>

      {showHint && (
        <div className="quizHintBox">
          <Lightbulb size={14} />
          <span>
            {item.ref
              ? `Check passage [${item.ref}] — focus on the core mechanism and how you would verify it.`
              : `Think carefully about what differentiates the options in "${quiz.title}".`}
          </span>
        </div>
      )}

      <div className="quizRadioList" role="group" aria-label={item.q}>
        {item.options.slice(0, 4).map((opt, optIdx) => {
          const isCorrect = optIdx === item.correctIndex;
          const isPicked = picked === optIdx;
          const cls = !isAnswered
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
              aria-pressed={isPicked}
              disabled={isAnswered}
              className={"quizRadioRow" + cls}
              onClick={() => choose(optIdx)}
            >
              <span className="radioCircle" aria-hidden>
                {isAnswered && isCorrect ? (
                  <CheckCircle2 size={16} />
                ) : isAnswered && isPicked && !isCorrect ? (
                  <XCircle size={16} />
                ) : null}
              </span>
              <span className="radioLabel">{renderInlineCode(opt)}</span>
            </button>
          );
        })}
      </div>

      {isAnswered && (
        <p role="status" className={"quizExplain" + (picked === item.correctIndex ? " ok" : " err")}>
          {picked === item.correctIndex ? "Correct. " : "Correct answer · " + item.options[item.correctIndex] + ". "}{item.explanation}
        </p>
      )}

      <div className="quizNavRow">
        <div className="quizStepDots" aria-hidden>
          {quiz.questions.map((q, idx) => {
            const done = picks[idx] !== undefined;
            const ok = done && picks[idx] === q.correctIndex;
            return (
              <span
                key={idx}
                className={
                  "stepDot" +
                  (idx === safeStep ? " current" : "") +
                  (done ? (ok ? " ok" : " err") : "")
                }
              />
            );
          })}
          <small className="quizAnsweredMeta">
            {answered}/{total} answered
          </small>
        </div>
        {safeStep < total - 1 ? (
          <button
            type="button"
            className={"quizNextBtn" + (isAnswered ? " ready" : "")}
            onClick={() => go(safeStep + 1)}
          >
            Next
          </button>
        ) : (
          <button
            type="button"
            className={"quizNextBtn" + (isAnswered || answered === total ? " ready" : "")}
            disabled={answered !== total}
            onClick={() => setShowSummary(true)}
          >
            See score
          </button>
        )}
      </div>
    </div>
  );
}
