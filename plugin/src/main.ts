import { MarkdownPostProcessorContext, MarkdownView, Notice, Plugin, TFile, getAllTags } from "obsidian";
import { parseQuestion, setAnswer } from "./parse";

export default class InlineAIPlugin extends Plugin {
  /** Set by the insert command so the next rendered empty comment grabs focus. */
  private focusNewComment = false;

  async onload() {
    this.registerMarkdownCodeBlockProcessor("comment", (src, el, ctx) => {
      const box = el.createDiv({ cls: "inline-ai inline-ai-comment" });
      box.createDiv({ cls: "inline-ai-label", text: "💬 Comment for agent" });
      const area = box.createEl("textarea", { cls: "inline-ai-textarea", attr: { placeholder: "Write your instruction for the agent…", rows: "1" } });
      const original = src.replace(/\s+$/, "");
      area.value = original;
      const fit = () => { area.style.height = "auto"; area.style.height = area.scrollHeight + "px"; };
      area.addEventListener("input", fit);
      setTimeout(fit, 0);
      if (this.focusNewComment && !original) {
        this.focusNewComment = false;
        // The widget may not be attached to the editor yet: retry briefly.
        let tries = 0;
        const grab = () => { if (area.isConnected) area.focus(); else if (tries++ < 20) setTimeout(grab, 50); };
        setTimeout(grab, 0);
      }
      // Save on blur (saving re-renders the block, so not on every keystroke).
      area.addEventListener("blur", () => {
        const text = area.value.replace(/```/g, "'''").replace(/\s+$/, "");
        if (text !== original) void this.writeBody(el, ctx, () => text);
      });
      area.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) area.blur(); });
    });

    this.registerMarkdownCodeBlockProcessor("question", (src, el, ctx) => {
      const q = parseQuestion(src);
      const box = el.createDiv({ cls: "inline-ai inline-ai-question" });
      box.createDiv({ cls: "inline-ai-label", text: "❓ Question from agent" });
      box.createDiv({ cls: "inline-ai-body", text: q.text });

      const save = async (answer: string) => {
        await this.writeBody(el, ctx, (body) => setAnswer(body, answer));
        new Notice("Inline AI: answer saved ✓");
      };

      const isOwn = (label: string) => !label.replace(/\(.*\)/, "").trim(); // empty / "(empty means own answer)"
      const hasOwn = !q.options.length || q.options.some((o) => isOwn(o.label));
      const picked = q.options.find((o) => !isOwn(o.label) && o.letter === q.answer);

      let input: HTMLInputElement | undefined;
      const makeInput = (parent: HTMLElement) => {
        input = parent.createEl("input", { type: "text", cls: "inline-ai-input", placeholder: q.options.length ? "Own answer…" : "Your answer…" });
        if (q.answer && !picked) input.value = q.answer;
        input.onkeydown = (e) => { if (e.key === "Enter") submit(); };
      };
      const submit = () => { const v = input?.value.trim(); if (v) void save(v); };

      if (q.options.length) {
        const list = box.createDiv({ cls: "inline-ai-options" });
        for (const o of q.options) {
          if (isOwn(o.label)) { makeInput(list); continue; } // own-answer slot: input takes its place
          const btn = list.createEl("button", { text: `${o.letter}) ${o.label}`, cls: picked === o ? "mod-cta" : "" });
          btn.onclick = () => void save(o.letter);
        }
      } else {
        makeInput(box.createDiv({ cls: "inline-ai-options" }));
      }

      if (hasOwn) {
        const row = box.createDiv({ cls: "inline-ai-answer" });
        const ok = row.createEl("button", { text: q.answer ? "Update answer" : "Answer", cls: "mod-cta" });
        ok.onclick = () => { ok.setText("Saving…"); ok.disabled = true; submit(); setTimeout(() => { ok.setText("Answer"); ok.disabled = false; }, 1500); };
      }
    });

    // Banner at the top of notes tagged #inline-ai (frontmatter or inline).
    const refresh = () => this.app.workspace.getLeavesOfType("markdown").forEach((l) => this.updateBanner(l.view));
    this.registerEvent(this.app.metadataCache.on("changed", refresh));
    this.registerEvent(this.app.workspace.on("layout-change", refresh));
    this.registerEvent(this.app.workspace.on("file-open", refresh));
    this.registerEvent(this.app.workspace.on("active-leaf-change", refresh));
    this.app.workspace.onLayoutReady(refresh);

    this.addCommand({ id: "insert-comment", name: "Insert comment block", editorCallback: (ed) => {
      this.focusNewComment = true;
      setTimeout(() => (this.focusNewComment = false), 3000); // don't steal focus from later renders
      ed.replaceSelection("```comment\n\n```\n");
    } });
    this.addCommand({ id: "insert-tag", name: "Insert #inline-ai tag", editorCallback: (ed) => ed.replaceSelection("#inline-ai ") });
  }

  onunload() {
    document.querySelectorAll(".inline-ai-banner").forEach((el) => el.remove());
  }

  private updateBanner(view: unknown) {
    if (!(view instanceof MarkdownView)) return;
    const parent = view.contentEl.parentElement;
    if (!parent) return;
    const existing = parent.querySelector(":scope > .inline-ai-banner");
    const cache = view.file ? this.app.metadataCache.getFileCache(view.file) : null;
    const tagged = !!cache && (getAllTags(cache) ?? []).some((t) => t.toLowerCase() === "#inline-ai");
    if (!tagged) return void existing?.remove();
    if (existing) return;
    const banner = createDiv({ cls: "inline-ai-banner", attr: { role: "status" } });
    banner.createSpan({ cls: "inline-ai-pulse" });
    const text = banner.createDiv({ cls: "inline-ai-banner-text" });
    text.createSpan({ cls: "inline-ai-banner-title", text: "Inline AI will process this note" });
    text.createSpan({ cls: "inline-ai-banner-detail", text: "Keep editing: it starts after you pause. Remove #inline-ai to hold it back." });
    parent.insertBefore(banner, view.contentEl);
  }

  private async writeBody(el: HTMLElement, ctx: MarkdownPostProcessorContext, transform: (body: string) => string) {
    const info = ctx.getSectionInfo(el);
    const file = this.app.vault.getAbstractFileByPath(ctx.sourcePath);
    if (!info || !(file instanceof TFile)) return new Notice("Inline AI: cannot locate block");
    await this.app.vault.process(file, (data) => {
      const lines = data.split("\n");
      // section lines: fence open at lineStart, close at lineEnd
      const body = lines.slice(info.lineStart + 1, info.lineEnd).join("\n");
      const updated = transform(body).split("\n");
      lines.splice(info.lineStart + 1, info.lineEnd - info.lineStart - 1, ...updated);
      return lines.join("\n");
    });
  }
}
