// Build the frontend (`npm run build` at the repo root).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { FRONTEND_DIR, fail, log, runNpm } from "./lib.mjs";

if (!existsSync(join(FRONTEND_DIR, "node_modules"))) {
  fail("ยังไม่ได้ติดตั้ง dependencies ของ frontend — รัน `npm run setup` ก่อนครับ");
  process.exit(1);
}

log("กำลัง build หน้าเว็บ (frontend → frontend/dist)...");
const result = runNpm(["run", "build"], FRONTEND_DIR);
if (result.status !== 0) {
  fail("build ไม่สำเร็จ — ดูข้อความด้านบน");
  process.exit(result.status || 1);
}
log("build หน้าเว็บเสร็จแล้ว: frontend/dist");
