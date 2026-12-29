// Regenerate the original bundled demo song (synthesised from scratch, no copyrighted media).
import { join } from "node:path";
import { BACKEND_DIR, ROOT, childEnv, fail, log, run, venvExists, VENV_PY } from "./lib.mjs";

if (!venvExists()) {
  fail("ยังไม่ได้ติดตั้ง backend — รัน `npm run setup` ก่อนครับ");
  process.exit(1);
}

log("กำลังสังเคราะห์เพลงเดโมต้นฉบับ → backend/seed/demo ...");
const result = run(VENV_PY, [join(BACKEND_DIR, "scripts", "generate_demo.py"), ...process.argv.slice(2)], {
  cwd: ROOT,
  env: childEnv(),
});
if (result.status !== 0) process.exit(result.status || 1);
log("สร้างเพลงเดโมใหม่เสร็จแล้ว (จะถูกคัดลอกเข้าไลบรารีครั้งถัดไปที่ backend เริ่มทำงาน)");
