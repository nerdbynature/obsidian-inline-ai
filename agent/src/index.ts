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
const OPENCODE_AGENT = process.env.OPENCODE_AGENT; // opencode agent name; unset = opencode default ("build")
const OPENCODE_MODEL = process.env.OPENCODE_MODEL; // e.g. anthropic/claude-sonnet-4-5
const DEVICE_NAME = process.env.DEVICE_NAME ?? "inline-ai-agent";

export interface VaultCfg { name: string }

/** OBSIDIAN_VAULTS: comma separated vault names, e.g. "Work,Personal". */
export function parseVaults(raw: string | undefined): VaultCfg[] {
  return (raw ?? "").split(",").map((n) => n.trim()).filter(Boolean).map((name) => ({ name }));
}

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

/** E2E password from VAULT_PASSWORD_<NAME> (name upper-cased, non-alphanumerics become _). */
export function vaultPassword(v: VaultCfg): string | undefined {
  return process.env[`VAULT_PASSWORD_${v.name.toUpperCase().replace(/\W/g, "_")}`] || undefined;
}

async function setupVault(v: VaultCfg): Promise<string> {
  const dir = path.join(VAULTS_DIR, v.name);
  mkdirSync(dir, { recursive: true });
  let local = "";
  try { local = (await sh("ob", ["sync-list-local"])).stdout; } catch { /* none yet */ }
  if (!local.includes(dir)) {
    const pw = vaultPassword(v);
    const args = ["sync-setup", "--vault", v.name, "--path", dir, "--device-name", DEVICE_NAME];
    if (pw) args.push("--password", pw);
    log("setting up", v.name);
    // Close stdin so a missing password fails fast instead of hanging on an interactive prompt.
    const run = sh("ob", args);
    run.child.stdin?.end();
    try {
      const { stdout } = await run;
      if (stdout.trim()) log(stdout.trim());
    } catch (e) {
      const err = e as { stderr?: string; message: string };
      log(`sync-setup failed for "${v.name}":`, (err.stderr || err.message).trim());
      if (!pw) log(`If "${v.name}" is end-to-end encrypted, set its password (see README: VAULT_PASSWORD_<NAME>).`);
      throw e;
    }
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
    `Use the obsidian-inline-ai skill to process the note "${file}" (vault root: "${dir}", path in vault: "${rel}"). ` +
    `Work only inside the vault root. Handle all comment blocks and answered question blocks, then remove the #inline-ai tag.`;
  // --dir + PWD + cwd: make sure opencode's project directory is the vault, not this process' /app
  const args = ["run", "--dir", dir, ...(OPENCODE_AGENT ? ["--agent", OPENCODE_AGENT] : []), ...(OPENCODE_MODEL ? ["--model", OPENCODE_MODEL] : []), prompt];
  log("running agent on", rel, "in", dir, `(agent: ${OPENCODE_AGENT ?? "opencode default"})`);
  return new Promise((resolve) => {
    const p = spawn(OPENCODE_CMD, args, { cwd: dir, env: { ...process.env, PWD: dir }, stdio: "inherit" });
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
  log(`detected ${vaults.length} vault(s):`);
  for (const v of vaults) {
    log(`  - "${v.name}": encryption password ${vaultPassword(v) ? "detected" : "not set (assuming standard encryption)"}`);
  }
  for (const v of vaults) {
    const dir = await setupVault(v);
    startSync(dir);
    watchVault(dir);
  }
}
if (process.argv[1]?.endsWith("index.js")) main().catch((e) => { console.error(e); process.exit(1); });
