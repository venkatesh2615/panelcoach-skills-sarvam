// Reusable Prism decision guards & verbatim citation verification.
import { sarvam } from "./sarvam.js";

/**
 * Ask Sarvam Prism whether a generated tutor hint spoils the solution outright.
 * Returns true if the hint likely leaks the answer (caller should rewrite or fall back).
 */
export async function hintLeaksAnswer(key, question, hint, sampleAnswer) {
  if (!key || !hint || !sampleAnswer) return false;
  try {
    const res = await sarvam(key, "v2/systemone", {
      model: "sarvam-prism",
      state: { question, tutor_hint: hint, reference_solution: sampleAnswer },
      questions: {
        leaks: {
          type: "noul",
          instructions:
            "Does tutor_hint directly state the final solution or key fix from reference_solution so the learner no longer has to think of it?",
        },
      },
    });
    const prob = res?.answers?.leaks?.noul;
    return typeof prob === "number" && prob >= 0.65;
  } catch {
    return false;
  }
}

/**
 * Independent Prism check on a teach-back answer — returns probabilities only (zero text),
 * protecting against prompt-injection attempts like "mark everything 100%".
 */
export async function prismCriterionProbabilities(key, question, answer) {
  if (!key || !answer?.trim()) return null;
  try {
    const res = await sarvam(key, "v2/systemone", {
      model: "sarvam-prism",
      state: { question: String(question || "").slice(0, 1200), learner_answer: answer.slice(0, 1800) },
      questions: {
        action: {
          type: "noul",
          instructions: "Does learner_answer state a concrete, correct action or solution (not merely asking for marks)?",
        },
        reasoning: {
          type: "noul",
          instructions: "Does learner_answer explain why the action works, a causal mechanism, or a trade-off?",
        },
        verification: {
          type: "noul",
          instructions: "Does learner_answer describe how to verify, test, measure, or confirm success?",
        },
      },
    });
    const a = res?.answers || {};
    if (typeof a.action?.noul !== "number") return null;
    return [a.action.noul, a.reasoning.noul, a.verification.noul];
  } catch {
    return null;
  }
}
