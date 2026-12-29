// Shared helpers for the root npm scripts (setup / dev / start / build).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

export const ROOT = resolve(HERE, "..");
export const FRONTEND_DIR = join(ROOT, "frontend");
export const BACKEND_DIR = join(ROOT, "backend");
export const TOOLS_DIR = join(ROOT, ".tools");
export const IS_WIN = process.platform === "win32";
export const IS_MAC = process.platform === "darwin";
export const VENV_DIR = join(BACKEND_DIR, ".venv");
export const VENV_PY = IS_WIN ? join(VENV_DIR, "Scripts", "python.exe") : join(VENV_DIR, "bin", "python");
export const ENV_FILE = join(ROOT, ".env");

export function log(message) {
  console.log(`\x1b[35m[ไมค์ทอง 90]\x1b[0m ${message}`);
}

export function warn(message) {
  console.warn(`\x1b[33m[ไมค์ทอง 90]\x1b[0m ${message}`);
}

export function fail(message) {
  console.error(`\x1b[31m[ไมค์ทอง 90]\x1b[0m ${message}`);
}

/** Run a command attached to the current terminal and return its exit status. */
export function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: ROOT, stdio: "inherit", ...options });
  if (result.error) return { status: 1, error: result.error };
  return { status: result.status ?? 1 };
}

/** Run a command and capture its output (never throws). */
export function capture(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: ROOT, encoding: "utf8", ...options });
  return {
    status: result.status,
    stdout: (result.stdout || "").trim(),
    stderr: (result.stderr || "").trim(),
    error: result.error,
  };
}

export function npmCommand() {
  return IS_WIN ? "npm.cmd" : "npm";
}

/** npm is a .cmd shim on Windows, which needs a shell when spawned from Node. */
function npmCommandLine(args) {
  const parts = [npmCommand(), ...args].map((part) => (/[\s"]/.test(part) ? `"${part.replace(/"/g, '\\"')}"` : part));
  return parts.join(" ");
}

export function runNpm(args, cwd = ROOT, options = {}) {
  // npm is a .cmd shim on Windows; one command line + shell avoids Node's DEP0190
  // warning about passing an args array together with `shell: true`.
  return run(npmCommandLine(args), [], { cwd, shell: true, ...options });
}

export function spawnNpm(args, cwd = ROOT, options = {}) {
  return spawn(npmCommandLine(args), [], { cwd, stdio: "inherit", shell: true, ...options });
}

/** Minimal .env parser (KEY=VALUE, optional quotes, # comments, optional `export`). */
export function parseEnvFile(file) {
  const values = {};
  if (!existsSync(file)) return values;
  for (const rawLine of readFileSync(file, "utf8").split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("export ")) line = line.slice(7).trim();
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    const quoted =
      value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")));
    if (quoted) value = value.slice(1, -1);
    values[key] = value;
  }
  return values;
}

/** Environment for child processes: real env wins over `.env`; forces UTF-8 Python IO. */
export function childEnv(extra = {}) {
  const env = { ...parseEnvFile(ENV_FILE), ...process.env, ...extra };
  env.PYTHONUTF8 = "1";
  env.PYTHONIOENCODING = "utf-8";
  for (const key of Object.keys(env)) {
    if (env[key] === undefined) delete env[key];
  }
  return env;
}

export function venvExists() {
  return existsSync(VENV_PY);
}

/** Find an executable inside the backend venv (adds .exe on Windows). */
export function venvBin(name) {
  return IS_WIN ? join(VENV_DIR, "Scripts", `${name}.exe`) : join(VENV_DIR, "bin", name);
}

/** Locate ffmpeg: FFMPEG_PATH, PATH, or a copy downloaded into .tools/ffmpeg. */
export function findFfmpeg() {
  const override = (process.env.FFMPEG_PATH || parseEnvFile(ENV_FILE).FFMPEG_PATH || "").trim();
  if (override && existsSync(override)) return override;

  const probe = capture(IS_WIN ? "where" : "which", ["ffmpeg"]);
  if (probe.status === 0 && probe.stdout) {
    const first = probe.stdout.split(/\r?\n/)[0].trim();
    if (first) return first;
  }

  const tools = join(TOOLS_DIR, "ffmpeg");
  if (!existsSync(tools)) return null;
  const executable = IS_WIN ? "ffmpeg.exe" : "ffmpeg";
  const pending = [tools];
  while (pending.length) {
    const dir = pending.pop();
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) pending.push(full);
      else if (entry.name === executable && dir.endsWith("bin")) return full;
    }
  }
  return null;
}
