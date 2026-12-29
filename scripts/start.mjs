// Production-style local start: serves the built frontend + API from one FastAPI process.
//   npm start [-- --build]
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  BACKEND_DIR,
  FRONTEND_DIR,
  VENV_PY,
  childEnv,
  fail,
  log,
  parseEnvFile,
  runNpm,
  venvExists,
  ENV_FILE,
} from "./lib.mjs";

const flags = new Set(process.argv.slice(2));
const distIndex = join(FRONTEND_DIR, "dist", "index.html");

if (!venvExists()) {
  fail("ยังไม่ได้ติดตั้ง — รัน `npm run setup` ก่อนครับ");
  process.exit(1);
}

if (flags.has("--build") || !existsSync(distIndex)) {
  log("กำลัง build หน้าเว็บก่อนเริ่มเซิร์ฟเวอร์...");
  const built = runNpm(["run", "build"], FRONTEND_DIR);
  if (built.status !== 0) {
    fail("build หน้าเว็บไม่สำเร็จ — รัน `npm run setup` หรือ `npm run build` แล้วตรวจสอบข้อผิดพลาด");
    process.exit(built.status || 1);
  }
}

const env = childEnv();
const fileEnv = parseEnvFile(ENV_FILE);
const host = process.env.HOST || fileEnv.HOST || "0.0.0.0";
const port = process.env.PORT || fileEnv.PORT || "8000";

log(`กำลังเปิดเซิร์ฟเวอร์ไมค์ทอง 90 ที่ http://localhost:${port}`);
if (host === "0.0.0.0") log("เครื่องอื่นในวง LAN เดียวกัน (เช่น มือถือ/แท็บเล็ต) เปิดผ่าน http://<ไอพีเครื่องนี้>:" + port + " ได้");
log("กด Ctrl+C เพื่อหยุดเซิร์ฟเวอร์");

let stopping = false;

const child = spawn(VENV_PY, ["-m", "uvicorn", "app.main:app", "--host", host, "--port", String(port)], {
  cwd: BACKEND_DIR,
  env,
  stdio: "inherit",
});

child.on("error", (error) => {
  fail(`เริ่ม backend ไม่สำเร็จ: ${error.message}`);
  process.exit(1);
});

child.on("exit", (code, signal) => {
  if (stopping || signal) process.exit(0);
  if (code && code !== 0) {
    fail(`backend หยุดทำงาน (exit ${code}) — หากพอร์ต ${port} ถูกใช้อยู่ ให้ตั้งค่า PORT ใน .env`);
  }
  process.exit(code ?? 0);
});

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    stopping = true;
    if (!child.killed) child.kill();
    setTimeout(() => process.exit(0), 800).unref();
  });
}
