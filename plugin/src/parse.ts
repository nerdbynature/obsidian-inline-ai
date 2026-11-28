export interface ParsedQuestion {
  text: string;
  options: { letter: string; label: string }[];
  answer: string;
}

/** Parse the body of a ```question block. */
export function parseQuestion(src: string): ParsedQuestion {
  const lines = src.split(/\r?\n/);
  const aIdx = lines.findIndex((l) => /^A:/.test(l));
  const head = aIdx >= 0 ? lines.slice(0, aIdx) : lines;
  const answer = aIdx >= 0 ? [lines[aIdx].slice(2), ...lines.slice(aIdx + 1)].join("\n").trim() : "";
  const options: ParsedQuestion["options"] = [];
  const text: string[] = [];
  for (const l of head) {
    const m = l.match(/^([a-d])\)\s*(.*)$/);
    if (m) options.push({ letter: m[1], label: m[2] });
    else text.push(l);
  }
  return { text: text.join("\n").trim(), options, answer };
}

/** Return block source with the answer set (replaces everything from the `A:` line). */
export function setAnswer(src: string, answer: string): string {
  const lines = src.split(/\r?\n/);
  const aIdx = lines.findIndex((l) => /^A:/.test(l));
  const head = aIdx >= 0 ? lines.slice(0, aIdx) : [...lines, ""];
  return [...head, `A: ${answer}`.trimEnd()].join("\n");
}
