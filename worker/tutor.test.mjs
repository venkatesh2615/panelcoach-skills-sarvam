import test from "node:test";
import assert from "node:assert/strict";
import { grade } from "./tutor.js";
const gradeWith = (evidence) =>
  grade(
    { evidence, lesson: "Review", example: "Example" },
    "Rank rows by date. Only rank one survives. Check for duplicate IDs.",
  );
test("reused or overlapping evidence counts once", () =>
  assert.equal(
    gradeWith(["Rank rows", "Rank rows", "rows by date"]).score,
    33,
  ));
test("ignore fabricated evidence", () =>
  assert.equal(gradeWith(["missing", null, ""]).score, 0));
test("count distinct evidence", () =>
  assert.equal(
    gradeWith([
      "Rank rows",
      "Only rank one survives",
      "Check for duplicate IDs",
    ]).score,
    100,
  ));
test("reject invalid rubric shape", () =>
  assert.throws(() => gradeWith(["a"])));
