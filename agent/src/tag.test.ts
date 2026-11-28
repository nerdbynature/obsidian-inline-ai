import test from "node:test";
import assert from "node:assert";
import { hasInlineAiTag } from "./tag.js";
test("inline", () => assert.ok(hasInlineAiTag("hi #inline-ai there")));
test("frontmatter inline list", () => assert.ok(hasInlineAiTag("---\ntags: [a, inline-ai]\n---\nx")));
test("frontmatter list", () => assert.ok(hasInlineAiTag("---\ntags:\n  - a\n  - inline-ai\n---\nx")));
test("absent", () => assert.ok(!hasInlineAiTag("nothing #other")));
test("in codeblock ignored", () => assert.ok(!hasInlineAiTag("```\n#inline-ai\n```")));
test("prefix not matched", () => assert.ok(!hasInlineAiTag("#inline-ai-not")));
