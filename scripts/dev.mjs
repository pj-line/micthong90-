// Development mode: FastAPI (auto-reload) on :8000 + Vite dev server on :5173 (proxying /api and /media).
//   npm run dev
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
  spawnNpm,
  venvExists,
  warn,
} from "./lib.mjs";

if (!venvExists()) {
  fail("ยังไม่ได้ติดตั้ง backend — รัน `npm run setup` ก่อนครับ");
  process.exit(1);
}
if (!existsSync(join(FRONTEND_DIR, "node_modules"))) {
  fail("ยังไม่ได้ติดตั้ง frontend dependencies — รัน `npm run setup` ก่อนครับ");
  process.exit(1);
}

const env = childEnv();
const children = [];
let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      try {
        child.kill();
      } catch {
        // already gone
      }
    }
  }
  setTimeout(() => process.exit(code), 300);
}

const backend = spawn(
  VENV_PY,
  ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--reload", "--reload-dir", "app"],
  { cwd: BACKEND_DIR, env, stdio: "inherit" },
);
children.push(backend);

const frontend = spawnNpm(["run", "dev"], FRONTEND_DIR, { env, stdio: "inherit" });
children.push(frontend);

backend.on("exit", (code) => {
  if (!shuttingDown) {
    warn(`backend หยุดทำงาน (exit ${code ?? 0})`);
    shutdown(code ?? 1);
  }
});
frontend.on("exit", (code) => {
  if (!shuttingDown) shutdown(code ?? 0);
});
for (const child of children) {
  child.on("error", (error) => {
    fail(`เริ่มโปรเซสไม่สำเร็จ: ${error.message}`);
    shutdown(1);
  });
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => shutdown(0));

log("โหมดพัฒนา: เปิดเว็บที่ http://localhost:5173 (API อยู่ที่ http://127.0.0.1:8000)");
