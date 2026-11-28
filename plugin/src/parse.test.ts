import test from "node:test";
import assert from "node:assert";
import { parseQuestion, setAnswer } from "./parse.js";
const q = "Which?\n\na) X\nb) Y\nd) (empty means own answer)\n\nA:";
test("parse mc", () => {
  const p = parseQuestion(q);
  assert.equal(p.text, "Which?");
  assert.equal(p.options.length, 3);
  assert.equal(p.answer, "");
});
test("set answer", () => {
  const out = setAnswer(q, "b");
  assert.ok(out.endsWith("\nA: b"));
  assert.equal(parseQuestion(out).answer, "b");
});
test("replace existing", () => assert.equal(parseQuestion(setAnswer("Hi\n\nA: old", "new")).answer, "new"));
test("open", () => assert.equal(setAnswer("Hi", "x"), "Hi\n\nA: x"));
