import { MarkdownPostProcessorContext, Notice, Plugin, TFile } from "obsidian";
import { parseQuestion, setAnswer } from "./parse";

export default class InlineAIPlugin extends Plugin {
  async onload() {
    this.registerMarkdownCodeBlockProcessor("comment", (src, el) => {
      const box = el.createDiv({ cls: "inline-ai inline-ai-comment" });
      box.createDiv({ cls: "inline-ai-label", text: "💬 Comment for agent" });
      box.createDiv({ cls: "inline-ai-body", text: src.trim() });
    });

    this.registerMarkdownCodeBlockProcessor("question", (src, el, ctx) => {
      const q = parseQuestion(src);
      const box = el.createDiv({ cls: "inline-ai inline-ai-question" });
      box.createDiv({ cls: "inline-ai-label", text: "❓ Question from agent" });
      box.createDiv({ cls: "inline-ai-body", text: q.text });

      const save = (answer: string) => this.writeAnswer(el, ctx, answer);

      if (q.options.length) {
        const list = box.createDiv({ cls: "inline-ai-options" });
        for (const o of q.options) {
          const own = o.letter === "d" && !o.label.replace(/\(.*\)/, "").trim();
          const btn = list.createEl("button", { text: `${o.letter}) ${o.label}`, cls: q.answer === o.letter ? "mod-cta" : "" });
          if (!own) btn.onclick = () => save(o.letter);
          else btn.onclick = () => input.focus();
        }
      }
      const row = box.createDiv({ cls: "inline-ai-answer" });
      const input = row.createEl("input", { type: "text", placeholder: q.options.length ? "Own answer…" : "Your answer…" });
      if (!/^[a-d]$/.test(q.answer) || !q.options.length) input.value = q.answer;
      const ok = row.createEl("button", { text: "Answer" });
      const submit = () => input.value.trim() && save(input.value.trim());
      ok.onclick = submit;
      input.onkeydown = (e) => e.key === "Enter" && submit();
    });

    this.addCommand({ id: "insert-comment", name: "Insert comment block", editorCallback: (ed) => ed.replaceSelection("```comment\n\n```\n") });
    this.addCommand({ id: "insert-tag", name: "Insert #inline-ai tag", editorCallback: (ed) => ed.replaceSelection("#inline-ai ") });
  }

  private async writeAnswer(el: HTMLElement, ctx: MarkdownPostProcessorContext, answer: string) {
    const info = ctx.getSectionInfo(el);
    const file = this.app.vault.getAbstractFileByPath(ctx.sourcePath);
    if (!info || !(file instanceof TFile)) return new Notice("Inline AI: cannot locate block");
    await this.app.vault.process(file, (data) => {
      const lines = data.split("\n");
      // section lines: fence open at lineStart, close at lineEnd
      const body = lines.slice(info.lineStart + 1, info.lineEnd).join("\n");
      const updated = setAnswer(body, answer).split("\n");
      lines.splice(info.lineStart + 1, info.lineEnd - info.lineStart - 1, ...updated);
      return lines.join("\n");
    });
  }
}
