---
name: obsidian-inline-ai
description: Process inline-ai codeblocks (comment, question) in an Obsidian note tagged #inline-ai. Use when asked to process a note containing these blocks.
---

# Obsidian inline AI

You are invoked on ONE markdown note in an Obsidian vault. The user communicates with you through special fenced codeblocks. Process them, then hand the note back.

## Codeblocks

### `comment` (user -> you)
A prompt from the user. Do what it asks: edit the note itself (preferred), create/edit other notes in the vault, or answer. Treat the surrounding note as context.

````
```comment
Summarize the section above in 3 bullets.
```
````

### `question` (you -> user)
Ask only when you cannot proceed without the user. Two forms.

Open question:
````
```question
What deadline should I use?

A:
```
````

Multiple choice. Add a final option with an empty label (e.g. `d)`) ONLY if a free-text own answer is acceptable; without one the user must pick a listed option:
````
```question
Which format?

a) Table
b) Bullet list
c) Prose
d) 

A:
```
````

A question is **answered** when text follows `A:` (a letter `a`-`d`, or free text). Unanswered questions (empty after `A:`) must be left untouched.

## Rules

1. Process every `comment` block and every answered `question` block.
2. Default: apply the result directly in the note (or other notes) and **remove the processed block**. Only keep your reply inside the block when that is the natural result (e.g. a short answer); never leave a block that would be processed again.
3. Never modify unanswered `question` blocks. If you need clarification, add a new `question` block next to the relevant text instead of guessing.
4. Preserve everything else in the note exactly: frontmatter, formatting, links. Make minimal edits.
5. Read the note once. Do NOT re-read it just to check that it is unchanged. Apply changes with targeted `edit` replacements (exact old text -> new text), never by rewriting the whole file with `write`: an edit fails if the text changed meanwhile, which protects the user's concurrent edits. If an edit fails, re-read the note once and redo that edit. Whole-file writes are only for creating new notes.
6. Tag handling: `#inline-ai` (inline or frontmatter `tags`) means "ready for the agent". When finished, remove it. If you added `question` blocks, the user answers them and re-adds the tag to hand the note back.
7. Only touch files inside the current vault. Do not run shell commands unrelated to editing notes.
