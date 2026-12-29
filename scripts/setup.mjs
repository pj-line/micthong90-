// One-shot, idempotent project setup:
//   1. backend Python venv + requirements + PyTorch (CUDA when an NVIDIA GPU is present, else CPU)
//   2. FFmpeg (found on PATH, or downloaded as a static build into .tools/ffmpeg)
//   3. frontend dependencies (npm ci) and production build (frontend/dist)
//
// Usage: npm run setup [-- --skip-frontend] [-- --no-build]
import { createWriteStream, existsSync, mkdirSync, rmSync } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { join } from "node:path";
import {
  BACKEND_DIR,
  FRONTEND_DIR,
  IS_MAC,
  IS_WIN,
  ROOT,
  TOOLS_DIR,
  VENV_DIR,
  VENV_PY,
  capture,
  childEnv,
  fail,
  findFfmpeg,
  log,
  run,
  runNpm,
  venvExists,
  warn,
} from "./lib.mjs";

const flags = new Set(process.argv.slice(2));
const skipFrontend = flags.has("--skip-frontend");
const noBuild = flags.has("--no-build");

const CUDA_INDEX = process.env.TORCH_INDEX_URL || "https://download.pytorch.org/whl/cu128";
const CPU_INDEX = "https://download.pytorch.org/whl/cpu";

function findUv() {
  if (capture("uv", ["--version"]).status !== 0) return null;
  return "uv";
}

/** Find a Python 3.10+ interpreter and return its executable path. */
function findPython() {
  const candidates = [];
  if (process.env.PYTHON) candidates.push({ cmd: process.env.PYTHON, prefix: [] });
  if (IS_WIN) candidates.push({ cmd: "py", prefix: ["-3"] });
  candidates.push({ cmd: "python3", prefix: [] });
  candidates.push({ cmd: "python", prefix: [] });

  for (const candidate of candidates) {
    const probe = capture(candidate.cmd, [
      ...candidate.prefix,
      "-c",
      "import sys; print(sys.executable); print(sys.version_info[0]); print(sys.version_info[1])",
    ]);
    if (probe.status !== 0 || !probe.stdout) continue;
    const [exe, majorText, minorText] = probe.stdout.split(/\r?\n/).map((line) => line.trim());
    const version = Number(majorText) * 100 + Number(minorText);
    if (!exe || Number.isNaN(version)) continue;
    if (version < 310) continue;
    if (version > 314) warn(`พบ Python ${majorText}.${minorText} — แนะนำ 3.11–3.13 หากติดตั้ง PyTorch ไม่สำเร็จ`);
    return { exe, label: `${majorText}.${minorText}` };
  }
  return null;
}

function hasNvidiaGpu() {
  return !IS_MAC && capture("nvidia-smi", ["-L"]).status === 0;
}

async function downloadFile(url, destination, label) {
  log(`กำลังดาวน์โหลด ${label} ...`);
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok || !response.body) throw new Error(`ดาวน์โหลดไม่สำเร็จ (HTTP ${response.status}) — ${url}`);
  const total = Number(response.headers.get("content-length") || 0);
  let received = 0;
  let nextMilestone = 0;
  const body = Readable.fromWeb(response.body);
  body.on("data", (chunk) => {
    received += chunk.length;
    if (total && received >= nextMilestone) {
      const percent = Math.min(100, Math.round((received / total) * 100));
      process.stdout.write(`\r  ${label}: ${percent}% (${(received / 1e6).toFixed(1)}/${(total / 1e6).toFixed(1)} MB)   `);
      nextMilestone += total / 10;
    }
  });
  await pipeline(body, createWriteStream(destination));
  if (total) process.stdout.write("\n");
}

async function ensureFfmpeg() {
  if (findFfmpeg()) {
    log(`FFmpeg พร้อมใช้งาน: ${findFfmpeg()}`);
    return;
  }
  if (IS_MAC) {
    warn("ไม่พบ FFmpeg — ติดตั้งด้วย `brew install ffmpeg` แล้วรัน setup ซ้ำ (หรือตั้งค่า FFMPEG_PATH)");
    return;
  }
  const dir = join(TOOLS_DIR, "ffmpeg");
  mkdirSync(dir, { recursive: true });
  try {
    if (IS_WIN) {
      const zip = join(dir, "ffmpeg.zip");
      await downloadFile("https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip", zip, "FFmpeg (static essentials)");
      let result = run("tar", ["-xf", zip, "-C", dir]);
      if (result.status !== 0) {
        result = run("powershell", [
          "-NoProfile",
          "-Command",
          `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${dir.replace(/'/g, "''")}' -Force`,
        ]);
      }
      rmSync(zip, { force: true });
    } else {
      const arch = process.arch === "arm64" ? "arm64" : "amd64";
      const archive = join(dir, "ffmpeg.tar.xz");
      await downloadFile(
        `https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-${arch}-static.tar.xz`,
        archive,
        "FFmpeg (static build)",
      );
      run("tar", ["-xJf", archive, "-C", dir]);
      rmSync(archive, { force: true });
    }
  } catch (error) {
    warn(`ดาวน์โหลด FFmpeg อัตโนมัติไม่สำเร็จ: ${error.message}`);
    warn("กรุณาติดตั้ง FFmpeg เองแล้วเพิ่มเข้า PATH หรือตั้งค่า FFMPEG_PATH ใน .env");
    return;
  }
  const found = findFfmpeg();
  if (found) log(`ติดตั้ง FFmpeg ไว้ที่: ${found}`);
  else warn("ดาวน์โหลด FFmpeg แล้วแต่ไม่พบไฟล์ ffmpeg ใน .tools/ffmpeg — กรุณาตรวจสอบหรือตั้งค่า FFMPEG_PATH");
}

async function main() {
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  if (nodeMajor < 20) {
    fail(`ต้องใช้ Node.js 20 ขึ้นไป (ตอนนี้คือ ${process.versions.node})`);
    process.exit(1);
  }
  log(`เริ่มติดตั้งไมค์ทอง 90 (Node ${process.versions.node}, ${process.platform}-${process.arch})`);

  // ---------------------------------------------------------------- backend
  const uv = findUv();
  let python = findPython();
  if (!python && !venvExists()) {
    fail("ไม่พบ Python 3.10 ขึ้นไป — ติดตั้ง Python 3.12 (python.org / Homebrew / apt) แล้วรัน `npm run setup` อีกครั้ง");
    process.exit(1);
  }

  if (venvExists()) {
    log("มี backend virtualenv อยู่แล้ว: backend/.venv");
  } else {
    log(`สร้าง backend virtualenv (${python.label}) → backend/.venv`);
    const created = uv
      ? run(uv, ["venv", VENV_DIR, "--python", python.exe])
      : run(python.exe, ["-m", "venv", VENV_DIR]);
    if (created.status !== 0 || !venvExists()) {
      fail("สร้าง virtualenv ไม่สำเร็จ — ตรวจสอบว่า Python ติดตั้งครบ (รวมโมดูล venv) หรือติดตั้ง uv");
      process.exit(1);
    }
  }

  const env = childEnv();
  let useUv = Boolean(uv);
  const install = (packages, extraArgs = []) =>
    useUv
      ? run(uv, ["pip", "install", "--python", VENV_PY, ...extraArgs, ...packages], { env })
      : run(VENV_PY, ["-m", "pip", "install", "--disable-pip-version-check", ...extraArgs, ...packages], { env });

  // PyTorch first, so Demucs never pulls a mismatched wheel.
  const torchProbe = capture(VENV_PY, ["-c", "import torch, torchaudio; print(torch.__version__)"], { env });
  if (torchProbe.status === 0) {
    log(`PyTorch มีอยู่แล้ว: ${torchProbe.stdout.split(/\r?\n/).pop()}`);
  } else {
    const wantCuda = hasNvidiaGpu();
    log(wantCuda ? "ติดตั้ง PyTorch (CUDA 12.8 wheel) — ไฟล์ค่อนข้างใหญ่ ใช้เวลาสักครู่..." : "ติดตั้ง PyTorch (CPU wheel) — ไฟล์ค่อนข้างใหญ่ ใช้เวลาสักครู่...");
    let ok = false;
    if (IS_MAC) {
      ok = install(["torch", "torchaudio"]).status === 0;
    } else if (wantCuda) {
      ok = install(["torch", "torchaudio"], ["--index-url", CUDA_INDEX]).status === 0;
      if (!ok) {
        warn("ติดตั้ง PyTorch เวอร์ชัน CUDA ไม่สำเร็จ — จะลองเวอร์ชัน CPU แทน");
        ok = install(["torch", "torchaudio"], ["--index-url", CPU_INDEX]).status === 0;
      }
    } else {
      ok = install(["torch", "torchaudio"], ["--index-url", CPU_INDEX]).status === 0;
    }
    if (!ok) {
      fail("ติดตั้ง PyTorch ไม่สำเร็จ — ลองตั้งค่า TORCH_INDEX_URL หรืออัปเดตไดรเวอร์ NVIDIA แล้วรัน setup ใหม่");
      process.exit(1);
    }
  }

  log("ติดตั้งไลบรารี backend (fastapi, uvicorn, demucs, yt-dlp, ...)");
  let reqResult = install(["-r", join(BACKEND_DIR, "requirements.txt")]);
  if (reqResult.status !== 0 && useUv) {
    warn("uv ติดตั้งไม่สำเร็จ — ลองใหม่ด้วย pip ภายใน venv");
    useUv = false;
    reqResult = install(["-r", join(BACKEND_DIR, "requirements.txt")]);
  }
  if (reqResult.status !== 0) {
    fail("ติดตั้งไลบรารี backend ไม่สำเร็จ — ดูข้อความด้านบน");
    process.exit(1);
  }
  log("backend พร้อมใช้งาน (backend/.venv)");

  // ----------------------------------------------------------------- ffmpeg
  await ensureFfmpeg();

  // --------------------------------------------------------------- frontend
  if (!skipFrontend) {
    if (existsSync(join(FRONTEND_DIR, "node_modules"))) {
      log("frontend dependencies มีอยู่แล้ว (frontend/node_modules)");
    } else {
      log("ติดตั้ง frontend dependencies (npm ci)...");
      let frontendDeps = runNpm(["ci", "--no-audit", "--no-fund"], FRONTEND_DIR);
      if (frontendDeps.status !== 0) {
        frontendDeps = runNpm(["install", "--no-audit", "--no-fund"], FRONTEND_DIR);
      }
      if (frontendDeps.status !== 0) {
        fail("ติดตั้ง frontend dependencies ไม่สำเร็จ — ตรวจสอบการเชื่อมต่ออินเทอร์เน็ต / npm registry");
        process.exit(1);
      }
    }
    if (!noBuild) {
      log("build หน้าเว็บ (frontend → frontend/dist)...");
      const built = runNpm(["run", "build"], FRONTEND_DIR);
      if (built.status !== 0) {
        fail("build หน้าเว็บไม่สำเร็จ — ดูข้อความด้านบน");
        process.exit(1);
      }
    }
  }

  console.log("");
  log("ติดตั้งเสร็จสมบูรณ์ 🎤");
  log("เริ่มใช้งาน: npm start   →  เปิด http://localhost:8000");
  log("โหมดพัฒนา:  npm run dev  →  เปิด http://localhost:5173");
}

main().catch((error) => {
  fail(error?.stack || String(error));
  process.exit(1);
});
