import test from "node:test";
import assert from "node:assert/strict";
import { studyLanguages } from "./languages.js";
import { voices } from "./catalog.js";

test("regional study notes and voice output expose their distinct coverage", () => {
  assert.equal(Object.keys(studyLanguages).length, 23);
  assert.equal(Object.keys(voices).length, 11);
  for (const code of Object.keys(voices)) {
    assert.ok(studyLanguages[code], `${code} must also support study notes`);
    assert.ok(voices[code].length >= 2, `${code} needs two selectable voices`);
  }
  for (const code of ["as-IN", "brx-IN", "doi-IN", "ks-IN", "ur-IN"])
    assert.ok(studyLanguages[code] && !voices[code]);
});
