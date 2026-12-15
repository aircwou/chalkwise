import assert from "node:assert/strict";
import test from "node:test";
import { hasStudentDraft, inputsForStorage } from "../lib/privacy.js";
import { getTool } from "../lib/tools.js";

test("empty and whitespace drafts do not need disclosure acknowledgment", () => {
  for (const student_draft of [undefined, null, "", " \n\t ", "\0", 1]) {
    assert.equal(hasStudentDraft({ student_draft }), false);
  }
  for (const student_draft of ["Pasted essay", "Uploaded essay", "\0 Essay "]) {
    assert.equal(hasStudentDraft({ student_draft }), true);
  }
});

test("saved and browser form inputs omit draft and acknowledgment without mutating form", () => {
  const inputs = { course: "BUS 101", scale: "100", assignment_text: "Essay", student_draft: "Private", draft_privacy_acknowledged: true };
  assert.deepEqual(inputsForStorage(inputs), { course: "BUS 101", scale: "100", assignment_text: "Essay" });
  assert.equal(inputs.student_draft, "Private");
  assert.deepEqual(inputsForStorage({}), {});
});

test("draft field discloses transmission, retention, uploads, fallback and removal", () => {
  const field = getTool("rubric").fields.find((f) => f.name === "student_draft");
  assert.equal(field.upload, true);
  for (const phrase of ["configured AI provider", "may be retained", "text from uploads", "identifying or confidential", "fallback", "Generated feedback may quote"]) {
    assert.ok(field.help.includes(phrase), phrase);
  }
});
