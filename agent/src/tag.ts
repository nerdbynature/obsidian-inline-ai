/** True if the note carries #inline-ai inline or in frontmatter tags. */
export function hasInlineAiTag(content: string): boolean {
  const fm = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (fm) {
    const y = fm[1];
    // tags: [a, inline-ai]  |  tags: inline-ai  |  list form
    if (/^tags\s*:.*\binline-ai\b/m.test(y)) return true;
    if (/^tags\s*:\s*\r?\n(\s*-\s*#?[^\r\n]*\r?\n?)+/m.test(y)) {
      const block = y.match(/^tags\s*:\s*\r?\n((?:\s*-\s*[^\r\n]*\r?\n?)+)/m);
      if (block && /^\s*-\s*#?inline-ai\s*$/m.test(block[1])) return true;
    }
  }
  const body = fm ? content.slice(fm[0].length) : content;
  // strip fenced code so a tag inside a codeblock doesn't count
  const stripped = body.replace(/^(```|~~~)[\s\S]*?^\1/gm, "");
  return /(^|\s)#inline-ai(?![\w/-])/.test(stripped);
}
