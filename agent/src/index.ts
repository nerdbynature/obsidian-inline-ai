import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import { mkdirSync, copyFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import chokidar from "chokidar";
import { hasInlineAiTag } from "./tag.js";

const sh = promisify(execFile);
const VAULTS_DIR = process.env.VAULTS_DIR ?? "/vaults";
const DEBOUNCE_MS = Number(process.env.DEBOUNCE_SECONDS ?? 10) * 1000;
const OPENCODE_CMD = process.env.OPENCODE_CMD ?? "opencode";
const OPENCODE_MODEL = process.env.OPENCODE_MODEL; // e.g. anthropic/claude-sonnet-4-5
const DEVICE_NAME = process.env.DEVICE_NAME ?? "inline-ai-agent";

interface VaultCfg { name: string; password?: string }

/** OBSIDIAN_VAULTS: JSON array (["A", {"name":"B","password":"x"}]) or CSV "A,B". */
export function parseVaults(raw: string | undefined): VaultCfg[] {
  if (!raw?.trim()) return [];
  if (raw.trim().startsWith("[")) {
    return (JSON.parse(raw) as (string | VaultCfg)[]).map((v) => (typeof v === "string" ? { name: v } : v));
  }
  return raw.split(",").map((s) => s.trim()).filter(Boolean).map((name) => ({ name }));
}

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

async function setupVault(v: VaultCfg): Promise<string> {
  const dir = path.join(VAULTS_DIR, v.name);
  mkdirSync(dir, { recursive: true });
  let local = "";
  try { local = (await sh("ob", ["sync-list-local"])).stdout; } catch { /* none yet */ }
  if (!local.includes(dir)) {
    const pw = v.password ?? process.env[`VAULT_PASSWORD_${v.name.toUpperCase().replace(/\W/g, "_")}`];
    const args = ["sync-setup", "--vault", v.name, "--path", dir, "--device-name", DEVICE_NAME];
    if (pw) args.push("--password", pw);
    log("setting up", v.name);
    await sh("ob", args);
  }
  return dir;
}

function startSync(dir: string) {
  const run = () => {
    const p = spawn("ob", ["sync", "--path", dir, "--continuous"], { stdio: "inherit" });
    p.on("exit", (c) => { log("ob sync exited", c, "- restarting in 10s"); setTimeout(run, 10_000); });
  };
  run();
}

function runAgent(dir: string, file: string): Promise<void> {
  const rel = path.relative(dir, file);
  const prompt =
    `Use the obsidian-inline-ai skill to process the note "${rel}" in this vault. ` +
    `Handle all comment blocks and answered question blocks, then remove the #inline-ai tag.`;
  const args = ["run", ...(OPENCODE_MODEL ? ["--model", OPENCODE_MODEL] : []), prompt];
  return new Promise((resolve) => {
    const p = spawn(OPENCODE_CMD, args, { cwd: dir, stdio: "inherit" });
    p.on("exit", (c) => { log("agent done", rel, "code", c); resolve(); });
    p.on("error", (e) => { log("agent failed", e.message); resolve(); });
  });
}

function watchVault(dir: string) {
  const timers = new Map<string, NodeJS.Timeout>();
  const running = new Set<string>();
  const dirty = new Set<string>();

  const process_ = async (file: string) => {
    if (running.has(file)) { dirty.add(file); return; } // re-run after current finishes
    let content: string;
    try { content = await readFile(file, "utf8"); } catch { return; }
    if (!hasInlineAiTag(content)) return;
    running.add(file);
    try { await runAgent(dir, file); } finally {
      running.delete(file);
      if (dirty.delete(file)) schedule(file); // change arrived mid-run (user edit or agent's own write)
    }
  };
  const schedule = (file: string) => {
    clearTimeout(timers.get(file));
    timers.set(file, setTimeout(() => { timers.delete(file); void process_(file); }, DEBOUNCE_MS));
  };

  chokidar
    .watch(dir, { ignored: (p) => /(^|[\\/])\.[^\\/]+/.test(path.relative(dir, p)), ignoreInitial: false, awaitWriteFinish: { stabilityThreshold: 1000 } })
    .on("add", (f) => f.endsWith(".md") && schedule(f))
    .on("change", (f) => f.endsWith(".md") && schedule(f));
  log("watching", dir);
}

/** Copy the bundled skill into opencode's global config dir (survives user-mounted config dirs and volume reuse). */
function installSkill() {
  const src = process.env.SKILL_SRC ?? "/opt/inline-ai/skill/SKILL.md";
  const cfg = process.env.OPENCODE_CONFIG_HOME ?? path.join(os.homedir(), ".config", "opencode");
  const dest = path.join(cfg, "skills", "obsidian-inline-ai");
  mkdirSync(dest, { recursive: true });
  copyFileSync(src, path.join(dest, "SKILL.md"));
  log("skill installed in", dest);
}

async function main() {
  installSkill();
  const vaults = parseVaults(process.env.OBSIDIAN_VAULTS);
  if (!vaults.length) { log("OBSIDIAN_VAULTS is empty"); process.exit(1); }
  for (const v of vaults) {
    const dir = await setupVault(v);
    startSync(dir);
    watchVault(dir);
  }
}
if (process.argv[1]?.endsWith("index.js")) main().catch((e) => { console.error(e); process.exit(1); });
