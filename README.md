<div align="center">

# 🎤 ไมค์ทอง 90

**คาราโอเกะไทยสไตล์วิดีโอซีดียุค 90** — ค้นหาเพลงจาก YouTube → AI แยกเสียง 6 แทร็ก → ตัดเสียงร้อง → ปรับคีย์ → มิกซ์เอง → เนื้อร้องวิ่งซิงก์แบบคาราโอเกะไทย

React 19 · Vite 6 · TypeScript · FastAPI · Demucs 4.1 (htdemucs_6s) · yt-dlp · FFmpeg · SoundTouchJS

</div>

---

## ✨ ฟีเจอร์หลัก

- **ค้นหา / วางลิงก์ YouTube** — พิมพ์ชื่อเพลง นักร้อง หรือวาง URL ก็ได้ (รองรับ watch, youtu.be, Shorts, live, embed)
- **AI แยกเสียง 6 แทร็ก** — `เสียงร้องนำ · กลอง · เบส · กีตาร์ · เปียโน/คีย์บอร์ด · เครื่องดนตรีอื่น ๆ` ด้วย Demucs `htdemucs_6s`
- **ตัดเสียงร้องในคลิกเดียว** — โหมดคาราโอเกะตั้งเสียงร้องเป็น 0% โดยอัตโนมัติ หรือเปิดเป็นเสียงนำเบา ๆ เพื่อฝึกร้อง
- **มิกเซอร์ 6 ช่อง** — ปรับระดับเสียงแต่ละแทร็ก, Mute (M), Solo (S), มาตรวัดพลังงานเสียงวิ่งตามจังหวะจริง, ชุดมิกซ์สำเร็จรูป 4 แบบ (คาราโอเกะ / ต้นฉบับ / ฝึกร้องตาม / อะคูสติก) และเสียงมาสเตอร์
- **ปรับคีย์ ±6 ครึ่งเสียง** — เปลี่ยนคีย์โดย**ไม่เปลี่ยนความเร็วหรือจังหวะ** (SoundTouch AudioWorklet)
- **เวทีเนื้อร้องสไตล์ VCD 90** — ตัวอักษรไทยหนา ขอบดำ ไล่สีชมพู/ทองตามจังหวะร้อง, โชว์บรรทัดก่อนหน้า/ปัจจุบัน/ถัดไป, หน้าจอเปิดเพลง (title slate) และหน้าจบเพลงพร้อมปรบมือ
- **เนื้อร้อง**
  - ดึงคำบรรยายจาก YouTube อัตโนมัติเมื่อมี (manual/auto captions) — คำบรรยายอัตโนมัติจะถูกตัดแท็กเสียงอย่าง `[เพลง]`, `[เสียงร้องเพลง]`, `>>` ออก และจัดบรรทัดใหม่ระดับคำโดยไม่ตัดกลางคำ
  - **แก้ทีละท่อน** ในหน้าต่างเนื้อร้อง: แก้ข้อความ/เวลาเริ่มของแต่ละท่อน, ลบทีละท่อน, เพิ่มท่อน, ลบท่อนว่าง และเรียงตามเวลาให้เมื่อบันทึก
  - **จับเวลาแบบแตะ ("ใช้เวลานี้")**: เล่น/หยุดเพลงและเลื่อน ±5 วินาทีจากแถบเครื่องเล่นในหน้าต่างเนื้อร้อง แล้วกด "ใช้เวลานี้" ที่ท่อนนั้นขณะเพลงร้องถึงท่อนพอดี
  - แท็บ **วางข้อความ / LRC**: รองรับ **LRC** (`[mm:ss.xx]ข้อความ`), **ข้อความธรรมดา** (ระบบเฉลี่ยเวลาให้อัตโนมัติทั้งเพลง), นำเข้าไฟล์ `.lrc` / `.txt`, ลบแท็กเวลา และล้างทั้งหมด
  - ปรับ **offset เนื้อร้อง ±5 วินาที** แยกตามแต่ละเพลง (บันทึกไว้ในเบราว์เซอร์)
  - แก้ไข/บันทึกทับ/ยกเลิกได้ตลอดเวลา (กด `Esc` เพื่อปิดโดยไม่บันทึก)
- **คลังเพลง (ห้องเพลงของฉัน)** — เก็บเพลงที่แยกเสียงเสร็จแล้วไว้เล่นซ้ำได้ทันที ลบได้ (กดยืนยัน 2 ครั้ง), เพลงเดโมต้นฉบับลบไม่ได้
- **PWA ติดตั้งได้** — manifest, ไอคอนครบ, service worker แคชเฉพาะหน้าเว็บ/ไฟล์สแตติก (ไม่แตะ API หรือไฟล์เสียง)
- **รองรับทุกขนาดจอ** — มือถือ 360–430px, แท็บเล็ต 768–1024px, เดสก์ท็อป 1440px+ พร้อมคีย์ลัดบนคีย์บอร์ด
- **เพลงเดโมต้นฉบับ** — สังเคราะห์ใหม่ทั้งหมดด้วยโค้ด (เสียงและเนื้อร้องเป็นต้นฉบับใหม่ทั้งหมด) ไม่มีลิขสิทธิ์ติดมา ใช้ทดลองได้ทันทีโดยไม่ต้องต่อ YouTube

---

## 🧱 สถาปัตยกรรม

```
micthong90/
├─ frontend/                     React 19 + Vite 6 + TypeScript (SPA + PWA)
│  ├─ public/                    manifest.webmanifest, sw.js, icons/
│  ├─ src/
│  │  ├─ screens/                Home, Processing, Player
│  │  ├─ components/             LyricsStage, LyricsModal, Mixer, Logo
│  │  ├─ audio/                  engine.ts (Web Audio + SoundTouch), mixer.ts (ค่ามิกซ์/preset)
│  │  ├─ styles/                 global.css + CSS Modules ต่อหน้าจอ
│  │  └─ api.ts, types.ts, App.tsx, main.tsx
│  └─ dist/                      ผลลัพธ์ build (สร้างใหม่ได้, ไม่ commit)
├─ backend/                      FastAPI + worker thread
│  ├─ app/
│  │  ├─ main.py                 API + เสิร์ฟ SPA ที่ build แล้ว + /media
│  │  ├─ pipeline.py             คิวงาน, yt-dlp, ffmpeg, แยกเสียง, บันทึก meta/energy
│  │  ├─ captions.py             ดึง/แกะคำบรรยาย YouTube + parse LRC/ข้อความธรรมดา
│  │  ├─ separator.py            lazy loader ของ Demucs (เลือก CUDA/CPU อัตโนมัติ)
│  │  └─ config.py               path, env, ค้นหา FFmpeg
│  ├─ scripts/generate_demo.py   ตัวสร้างเพลงเดโมต้นฉบับ (numpy)
│  ├─ seed/demo/                 ไฟล์เพลงเดโม (commit ไว้ใน repo, ~5.9 MB)
│  ├─ data/                      คลังเพลง/ไฟล์ชั่วคราวตอนรัน (ไม่ commit)
│  └─ requirements.txt
├─ scripts/                      ตัวช่วยรันด้วย Node (setup, dev, start, build, demo)
├─ Dockerfile · docker-compose.yml · .dockerignore
├─ .env.example
├─ package.json                  สคริปต์หลักที่รากโปรเจกต์
└─ start.bat                     ตัวเริ่มแบบคลิกเดียวสำหรับ Windows
```

**เส้นทางการทำงาน**

1. ผู้ใช้ค้นหา → `GET /api/search` (yt-dlp) → เลือกเพลง → `POST /api/tracks` สร้างงานในคิว
2. Worker (ทีละงาน) ดึงข้อมูล + คำบรรยาย → ดาวน์โหลดเสียงด้วย yt-dlp → FFmpeg แปลงเป็น WAV 44.1 kHz → Demucs แยก 6 แทร็ก → เข้ารหัส MP3 160 kbps + วิเคราะห์พลังงานเสียง 4 ครั้ง/วินาที → บันทึก `meta.json` ลงคลัง
3. หน้า `/processing/:id` โพลสถานะทุก ~0.6 วินาที แสดง 5 ขั้นตอนและ % ความคืบหน้า → เสร็จแล้วพาไป `/play/:id`
4. Player โหลดสคริปต์ 6 แทร็กเข้าสู่ Web Audio Graph:
   `AudioBufferSource ×6 → Gain ต่อแทร็ก → Mix Gain → SoundTouchNode (playbackRate/pitch) → Master Gain → DynamicsCompressor → ลำโพง`
   ทุกครั้งที่เล่น/กระโดดเวลา จะสร้าง worklet session ใหม่ที่ตำแหน่งเวลานั้น ๆ
5. Routing ฝั่งหน้าเว็บเป็น custom History API: `/`, `/processing/:id`, `/play/:id` (backend fallback มาที่ `index.html`)

---

## 💻 ความต้องการของระบบ

| รายการ | ขั้นต่ำ | แนะนำ |
| --- | --- | --- |
| Node.js | 20 | 22 หรือใหม่กว่า (ทดสอบกับ 26) |
| Python | 3.10 | 3.12 (รองรับถึง 3.13) |
| FFmpeg | มีในเครื่อง หรือให้ `npm run setup` ดาวน์โหลดให้ (Windows/Linux) | 6.0+ |
| RAM | 4 GB (CPU ช้ามาก) | 8–16 GB |
| GPU | ไม่มีก็ใช้ได้ (CPU) | NVIDIA + CUDA 12.8 (เช่น RTX 20xx ขึ้นไป) |
| ดิสก์ | ~4 GB (deps + โมเดล) | เหลือพื้นที่ให้คลังเพลง ~40–80 MB ต่อเพลง |
| เบราว์เซอร์ | Chrome / Edge / Safari / Firefox รุ่นใหม่ | Chrome หรือ Edge บนเดสก์ท็อป, Safari บน iPhone/iPad |

> **หมายเหตุ GPU:** เครื่องที่มี `nvidia-smi` จะถูกติดตั้ง PyTorch เวอร์ชัน CUDA 12.8 โดยอัตโนมัติ (ต้องมีไดรเวอร์ NVIDIA ที่รองรับ CUDA 12.8) ถ้าไม่สำเร็จสคริปต์จะถอยไปใช้เวอร์ชัน CPU ให้เอง — ดูหัวข้อ [GPU / CPU](#-gpu--cpu) ด้านล่าง

---

## 🚀 เริ่มต้นใช้งาน (Quick start)

### Windows — คลิกเดียว

```powershell
git clone <URL ของ repo คุณ> micthong90
cd micthong90
.\start.bat
```

`start.bat` จะรัน `npm run setup` ให้ครั้งแรก (ติดตั้ง Python venv + PyTorch + FFmpeg + build หน้าเว็บ) แล้วตามด้วย `npm start` — เปิดเบราว์เซอร์ที่ **http://localhost:8000**

### ทุกแพลตฟอร์ม (แนะนำ)

```bash
git clone <URL ของ repo คุณ> micthong90
cd micthong90
npm run setup     # ครั้งแรกครั้งเดียว (ซ้ำได้ ปลอดภัย)
npm start         # เปิด http://localhost:8000
```

`npm run setup` จะทำสิ่งต่อไปนี้ (ข้ามของที่มีอยู่แล้วโดยอัตโนมัติ):

1. สร้าง `backend/.venv` (ใช้ `uv` ถ้ามีในเครื่อง เพื่อความเร็ว — ไม่มีก็ใช้ `python -m venv`)
2. ติดตั้ง **PyTorch + torchaudio** — เลือก CUDA 12.8 wheel ถ้าพบ NVIDIA GPU, ไม่งั้นใช้ CPU wheel (macOS ใช้ wheel ปกติจาก PyPI)
3. ติดตั้งไลบรารีใน `backend/requirements.txt` (FastAPI, Uvicorn, Demucs, yt-dlp, soundfile, scipy, lameenc, …)
4. หา **FFmpeg** — ถ้าไม่มีในเครื่อง/ไม่ได้ตั้ง `FFMPEG_PATH` จะดาวน์โหลด static build ไปไว้ที่ `.tools/ffmpeg/`
5. `npm ci` ใน `frontend/` (ถ้ายังไม่มี `node_modules`)
6. `npm run build` → `frontend/dist`

ตัวเลือกเสริม: `npm run setup -- --skip-frontend` (เฉพาะ backend) หรือ `-- --no-build`

### ตั้งค่า (ไม่บังคับ)

คัดลอก `.env.example` เป็น `.env` ที่โฟลเดอร์ราก แล้วแก้ค่าตามต้องการ:

```bash
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
```

สคริปต์ `dev`/`start` จะอ่าน `.env` และส่งต่อให้ backend ให้เอง (environment variable ของระบบจะมีความสำคัญสูงกว่า `.env`)

### เปิดใช้งาน

| คำสั่ง | ทำอะไร |
| --- | --- |
| `npm start` | เสิร์ฟหน้าเว็บที่ build แล้ว + API ที่ `http://localhost:<PORT>` (ค่าเริ่มต้น 8000, ผูกกับ `0.0.0.0` ให้มือถือในวง LAN เข้าถึงได้) |
| `npm start -- --build` | build หน้าเว็บใหม่ก่อนเริ่มเซิร์ฟเวอร์ |
| `npm run dev` | โหมดพัฒนา: Vite HMR ที่ `http://localhost:5173` (proxy `/api`, `/media` ไป backend) + Uvicorn `--reload` ที่ `127.0.0.1:8000` |
| `npm run build` | build frontend อย่างเดียว |
| `npm run typecheck` | ตรวจชนิด TypeScript (`tsc --noEmit`) |
| `npm run demo:generate` | สร้างเพลงเดโมต้นฉบับใหม่ใน `backend/seed/demo` |

> ครั้งแรกที่แยกเสียง โมเดล `htdemucs_6s` (~80 MB) จะถูกดาวน์โหลดเข้า cache ของ PyTorch (`~/.cache/torch` หรือ `TORCH_HOME`) — ใช้เวลาเพิ่มเล็กน้อยเฉพาะครั้งแรก

### ติดตั้งเป็นแอป (PWA)

- **เดสก์ท็อป (Chrome/Edge):** เปิดผ่าน `http://localhost:8000` หรือ HTTPS → กดไอคอนติดตั้งในแถบที่อยู่ → Install
- **iPhone/iPad (Safari):** แชร์ → เพิ่มไปที่หน้าจอโฮม
- Service worker ลงทะเบียนเฉพาะ production build หลังโหลดหน้าเสร็จ 2.5 วินาที และแคชเฉพาะหน้าเว็บ/ไฟล์ static ไม่แตะ `/api` หรือ `/media`
- PWA installation ต้องเป็น **HTTPS หรือ localhost** — ถ้าเปิดผ่าน `http://<ไอพี LAN>:8000` บนมือถือ แอปยังใช้งานได้ครบแต่จะไม่ขึ้นปุ่มติดตั้ง (ใช้ reverse proxy + HTTPS เช่น Caddy/Nginx ด้านหน้าเมื่อต้องใช้งานจริงบนมือถือ)

---

## 🎤 วิธีใช้งาน

1. **ค้นหาเพลง** ที่หน้าแรก — พิมพ์ชื่อเพลง/นักร้อง/ลิงก์ YouTube แล้วกด "ค้นหา" (มีคำค้นยอดนิยมให้กดเร็ว ๆ)
2. **กด "สร้างคาราโอเกะ"** ที่ผลลัพธ์ → ไปหน้า Processing
   - 5 ขั้นตอน: ดึงข้อมูลและเนื้อร้อง → ดาวน์โหลดเสียง → โหลดโมเดล → แยกเสียง 6 แทร็ก → แปลงไฟล์และเตรียมเวที
   - ถ้าพลาดจะมีปุ่ม "ลองอีกครั้ง" / "เลือกเพลงอื่น" พร้อมคำอธิบายภาษาไทย
3. **เวทีคาราโอเกะ** — กดปุ่ม PLAY วงกลมสีชมพู/ทอง
   - แถบเลื่อนเวลา, ปุ่มย้อน/ไป ข้างละ 5 วินาที, ปุ่ม "-5/+5" รอบปุ่ม PLAY
   - **คีย์:** ปุ่ม − / + ปรับได้ ±6 ครึ่งเสียง (ไม่เปลี่ยนความเร็ว) พร้อมปุ่ม "รีเซ็ต"
   - **เสียงร้องนำ:** ปุ่มตัด/เปิดเสียงร้องนำในคลิกเดียว (ค่าเริ่มต้นเมื่อแทร็กใหม่พร้อมเล่น = ตัดออก; เพลงที่เคยเปิดแล้วระบบจำค่าที่คุณตั้งไว้ในเบราว์เซอร์)
   - **offset เนื้อร้อง:** ปุ่ม − / + ข้าง "offset" (±5 วินาที, จำแยกตามเพลง)
   - **จบเพลง:** หน้าจอปรบมือ + "ร้องอีกรอบ" / "เลือกเพลงใหม่"
4. **AI STEM MIXER (ด้านขวาบนจอใหญ่ / ด้านล่างจอบนมือถือ)**
   - ชุดมิกซ์สำเร็จรูป: **คาราโอเกะ** (ตัดเสียงร้อง), **ต้นฉบับ** (ทุกแทร็ก 100%), **ฝึกร้องตาม** (เสียงร้องนำเบา ๆ 55%), **อะคูสติก** (เน้นกีตาร์/เปียโน)
   - แต่ละแทร็ก: สไลเดอร์ระดับเสียง 0–100%, ปุ่ม **M** (Mute), ปุ่ม **S** (Solo), มาตรวัดพลังงานเสียง
   - **เสียงมาสเตอร์:** สไลเดอร์ 0–100% (ค่าเริ่มต้น 80%)
5. **เนื้อร้อง (ปุ่ม "เนื้อร้อง" มุมขวาบน)** — หน้าต่างแก้ไขมี 2 แท็บ
   - **แท็บ "แก้ทีละท่อน"** (ค่าเริ่มต้นเมื่อเพลงมีเนื้อร้องอยู่แล้ว):
     - แต่ละท่อนมีช่อง **เวลาเริ่ม** (`นาที:วินาที.เศษวินาที` เช่น `01:23.45` หรือใส่เป็นวินาทีล้วน เช่น `83.5` ก็ได้), ช่อง **ข้อความ**, ปุ่ม **ใช้เวลานี้**, ปุ่ม **ลบท่อน**
     - **แถบเครื่องเล่นในหน้าต่าง:** ปุ่มเล่น/หยุดชั่วคราว, ปุ่มย้อน/ไปข้างหน้า 5 วินาที และนาฬิกาเวลาปัจจุบันของเพลง — กดเล่นแล้วฟังจนถึงต้นท่อนที่จะแก้ จากนั้นกด **"ใช้เวลานี้"** ที่ท่อนนั้น ระบบจะบันทึกเวลาปัจจุบันลงช่องเวลาเริ่มของท่อนให้ทันที
     - ปุ่ม **เพิ่มท่อน** (เพิ่มต่อท้าย โดยเริ่มจากเวลาปัจจุบันของเพลง), **ลบท่อนว่าง** และเมื่อบันทึก ระบบจะเรียงท่อนตามเวลาเริ่มให้อัตโนมัติ (แก้ข้อความที่ระบบฟังผิด, ลบแท็กเสียง/ท่อนซ้ำ หรือเพิ่มท่อนที่ขาดได้)
   - **แท็บ "วางข้อความ / LRC"**:
     - วาง **LRC**: `[00:12.50]ข้อความ` หนึ่งบรรทัดต่อท่อน (รองรับ `[mm:ss]`, `[mm:ss.xx]`, `[mm:ss.xxx]` และหลายเวลาในบรรทัดเดียว) — ถ้าใช้ LRC ต้องมีเวลาทุกบรรทัด บรรทัดที่ไม่มีเวลาจะถูกข้าม
     - หรือวาง **ข้อความธรรมดา** (หนึ่งบรรทัดต่อท่อน) ระบบจะเกลี่ยเวลาให้ทั่วทั้งเพลง
     - ปุ่มช่วยเหลือ: **นำเข้าไฟล์ .lrc / .txt** (UTF-8, สูงสุด 500 KB), **ลบแท็กเวลา** (เปลี่ยน LRC ให้เป็นข้อความธรรมดาแล้วเกลี่ยจังหวะใหม่), **ล้างทั้งหมด** (กดยืนยัน 2 ครั้ง)
     - สลับแท็บไปมาได้ ระบบจะแปลงเนื้อร้องระหว่างสองแบบให้เอง (ข้อความ ↔ รายการท่อนพร้อมเวลา)
   - กด **บันทึกเนื้อร้อง** → หน้าเวทีใช้เนื้อร้องใหม่ทันที (แทร็กที่ไม่มีเนื้อร้องมีปุ่มลัดบนเวทีให้เปิดหน้าต่างนี้ได้เลย — จะเปิดที่แท็บวางข้อความให้พร้อมพิมพ์)
   - หากเพลงนั้นดึงคำบรรยายจาก YouTube มาได้ จะแสดงที่มา (ทางการ/อัตโนมัติ) และแก้ไขทับได้ — เพลงเดโมเป็นตัวอย่างต้นฉบับจึงดูได้แต่แก้ไม่ได้
6. **ห้องเพลงของฉัน** — การ์ดเพลงที่ประมวลผลแล้ว กด "ขึ้นเวทีร้อง" เพื่อเล่นซ้ำ, ปุ่ม "ลบ" ต้องกดยืนยัน 2 ครั้ง, ปุ่มลูกศรเปิดต้นฉบับบน YouTube (เพลงเดโมไม่มีปุ่มลบ)

### คีย์ลัด (หน้าจอ Player)

| ปุ่ม | การทำงาน |
| --- | --- |
| `Space` | เล่น / หยุดชั่วคราว |
| `←` / `→` | ย้อน / ไปข้างหน้า 5 วินาที |
| `↑` / `↓` | เปลี่ยนคีย์ +1 / −1 ครึ่งเสียง |
| `M` | ตัด / เปิดเสียงร้องนำ |
| `F` | เข้า / ออกโหมดเต็มจอ |

(คีย์ลัดจะไม่ทำงานขณะพิมพ์ในช่องข้อความหรือเปิดหน้าต่างเนื้อร้องอยู่)

---

## 🎵 เพลงเดโมต้นฉบับ

repo นี้แนบเพลงเดโม **"สาวนาทีทอง (เดโมต้นฉบับ)"** โดยวง "ไมค์ทอง 90" มาด้วย (~79 วินาที, 112 BPM, A minor, 6 แทร็ก + เนื้อร้องต้นฉบับ 14 บรรทัด) ทุกอย่าง**สังเคราะห์ด้วยโค้ด** ใน `backend/scripts/generate_demo.py` (numpy/scipy + FFmpeg เข้ารหัส MP3) — ไม่มีเสียงหรือเนื้อร้องที่มีลิขสิทธิ์ใด ๆ ทั้งสิ้น

- เก็บอยู่ใน `backend/seed/demo/` และถูกคัดลอกเข้า `backend/data/library/demo` อัตโนมัติเมื่อ backend เริ่มทำงาน
- อยากสร้างใหม่: `npm run demo:generate` (ต้องติดตั้ง dependencies ก่อน) — ต้องรีสตาร์ต backend เพื่อให้คัดลอกเวอร์ชันใหม่เข้าไลบรารี
- ใช้สาธิตการตัดเสียงร้อง ปรับคีย์ มิกเซอร์ 6 แทร็ก และเนื้อร้องวิ่งได้ทันทีโดยไม่ต้องต่อ YouTube

> ห้าม commit เพลงที่ดาวน์โหลด/แยกเสียงจาก YouTube ลง repo (`backend/data/` อยู่ใน `.gitignore` แล้ว)

---

## ⚙️ ตัวแปรสภาพแวดล้อม (Environment variables)

ตั้งได้ทั้งใน `.env` (ที่โฟลเดอร์ราก), environment ของระบบ, หรือผ่าน `docker run -e` / `docker-compose.yml`

| ตัวแปร | ค่าเริ่มต้น | คำอธิบาย |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | ที่อยู่ที่ `npm start` ใช้ผูก Uvicorn (ใช้โดย `scripts/start.mjs`) |
| `PORT` | `8000` | พอร์ตของ `npm start` / คอนเทนเนอร์ |
| `MICTHONG_DATA_DIR` | `backend/data` | ที่เก็บคลังเพลง (`library/<id>`) และไฟล์ชั่วคราว (`tmp/`) |
| `DEMUCS_MODEL` | `htdemucs_6s` | โมเดล Demucs (`htdemucs_6s` = 6 แทร็ก; `htdemucs` = 4 แทร็ก จะไม่มี guitar/piano → แทร็กนั้นเงียบ) |
| `DEMUCS_DEVICE` | อัตโนมัติ | บังคับอุปกรณ์: `cuda`, `cpu`, `mps` |
| `FFMPEG_PATH` | อัตโนมัติ | พาธไฟล์ ffmpeg (ถ้าไม่ตั้ง จะหาใน PATH → `.tools/ffmpeg/**/bin/ffmpeg(.exe)`) |
| `YTDLP_COOKIES` | – | พาธไฟล์ `cookies.txt` (Netscape format) สำหรับวิดีโอที่ YouTube จำกัดสิทธิ์/ต้องยืนยันตัวตน |
| `YTDLP_PROXY` | – | พร็อกซี่สำหรับ yt-dlp เช่น `http://127.0.0.1:8080`, `socks5://127.0.0.1:1080` |
| `CORS_ORIGINS` | `*` | รายการ origin ที่อนุญาต คั่นด้วย `,` (ควรจำกัดเมื่อเปิดบนอินเทอร์เน็ต) |
| `VITE_API_BASE_URL` | ว่าง (same-origin) | **ระดับ build ของ frontend** — ใช้เมื่อโฮสต์ frontend แยกจาก backend เช่น `https://api.example.com` |
| `TORCH_INDEX_URL` | CUDA 12.8 / CPU อัตโนมัติ | ใช้ตอน `npm run setup` ถ้าต้องการระบุ index ของ PyTorch เอง |
| `PYTHON` | อัตโนมัติ | ระบุ interpreter ที่จะใช้สร้าง venv ตอน setup |

---

## 🎮 GPU / CPU

- **เลือกอัตโนมัติ:** `separator.py` ใช้ CUDA ถ้า `torch.cuda.is_available()` ไม่งั้นใช้ CPU และถ้า CUDA ใช้งานไม่ได้กลางทางจะถอยไป CPU ให้
- **ตรวจสถานะ:** `GET /api/health` แสดง `separator.device`, `separator.cuda`, `separator.torch`, `separator.loaded` และ `ffmpeg`
- **ประสิทธิภาพโดยประมาณ (อ้างอิงจากเครื่องทดสอบ RTX 3070 Ti):** เพลง 4.5 นาที ใช้เวลาตั้งแต่เริ่มดาวน์โหลดจนขึ้นเวที ~40–50 วินาที (รวมดาวน์โหลด + แยกเสียง + เข้ารหัส 6 MP3) — บน CPU ล้วนจะช้ากว่ามาก (หลายนาทีต่อเพลง) ขึ้นกับจำนวนคอร์
- ระบบประมวลผล **ทีละเพลง** (worker เดียว) เพื่อไม่ให้แย่ง RAM/VRAM; คำขออื่นจะเข้าคิวอัตโนมัติ
- **CPU ล้วน:** ตั้ง `DEMUCS_DEVICE=cpu` หรือปล่อยอัตโนมัติถ้าไม่มี GPU — แนะนำอย่างน้อย 4 vCPU / 8 GB RAM
- **CUDA:** ต้องมีไดรเวอร์ NVIDIA ที่รองรับ CUDA 12.8; ถ้าใช้การ์ด/Xavier อื่นให้ตั้ง `TORCH_INDEX_URL=https://download.pytorch.org/whl/cu126` (หรือรุ่นที่เหมาะสม) ตอน `npm run setup`
- **macOS Apple Silicon:** ใช้ CPU ได้ (หรือ `DEMUCS_DEVICE=mps` สำหรับบางโมเดล; `htdemucs_6s` รองรับไม่สมบูรณ์ทุกเวอร์ชัน — ถ้าเจอปัญหาให้ใช้ CPU)

---

## ⚠️ ข้อควรรู้เกี่ยวกับ YouTube (สำคัญมาก)

1. **yt-dlp เป็นเครื่องมือภายนอก** ที่เปลี่ยนบ่อยตามมาตรการของ YouTube — พฤติกรรมหลักถูกต้อง แต่บางคลิปอาจดาวน์โหลดไม่ได้
2. **HTTP 403 Forbidden / วิดีโอถูกจำกัดสิทธิ์:** พบบ่อยกับเพลงจากค่ายใหญ่/วิดีโอมีลิขสิทธิ์บางรายการ แอปจะแสดงข้อความภาษาไทยบอกสาเหตุและแนะนำวิธีแก้:
   - ลองเลือกคลิปอื่นที่มีอยู่ในผลการค้นหา (บางคลิปเล่นได้ บางคลิปไม่ได้ ขึ้นกับเจ้าของสิทธิ์)
   - ตั้งค่า `YTDLP_COOKIES` เป็นไฟล์ `cookies.txt` ที่ส่งออกจากเบราว์เซอร์ที่ล็อกอิน YouTube อยู่ (เช่น ส่วนขยาย "Get cookies.txt LOCALLY") — **ห้าม commit ไฟล์คุกกี้**
   - ตั้งค่า `YTDLP_PROXY` หากเครือข่ายของคุณถูกจำกัด
   - อัปเดต yt-dlp: `uv pip install --python backend/.venv/Scripts/python.exe -U yt-dlp` (Windows) หรือ `backend/.venv/bin/python -m pip install -U yt-dlp` (macOS/Linux)
3. **เนื้อร้องจาก YouTube:** ระบบดึงเฉพาะคำบรรยาย (captions) ที่ YouTube มีให้ ถ้าคลิปไม่มีคำบรรยายเลย (พบบ่อยในมิวสิกวิดีโอเพลง) จะได้ 0 บรรทัด แล้วแต่ผู้ใช้เพิ่มเองผ่านหน้าต่างเนื้อร้อง — คำบรรยายอัตโนมัติของ YouTube เป็นเสียงถอดความ (ASR) จึงอาจได้คำผิดหรือคำเพี้ยนอยู่บ้างแม้ระบบจะตัดแท็กเสียงอย่าง `[เพลง]`/`[เสียงร้องเพลง]` และจัดบรรทัดใหม่ให้แล้วก็ตาม: เปิดหน้าต่าง "เนื้อร้อง" → แท็บ "แก้ทีละท่อน" เพื่อแก้เฉพาะท่อนที่ผิดและกด "ใช้เวลานี้" จับเวลาใหม่ได้ทันที หรือจะวางเนื้อเพลงที่ถูกต้องทับในแท็บ "วางข้อความ / LRC" ก็ได้ (ไม่มีการดึงเนื้อเพลงจากเว็บไซต์เนื้อเพลงอื่นโดยอัตโนมัติ เพราะทั้งข้อจำกัดด้านลิขสิทธิ์และความไม่แน่นอนของแหล่งข้อมูล)
4. **ลิขสิทธิ์และข้อกำหนดการใช้งาน:** เครื่องมือนี้มีไว้เพื่อการเรียนรู้และใช้งานส่วนตัวเท่านั้น การดาวน์โหลด/แยกเสียงจาก YouTube ต้องเป็นไปตามข้อกำหนดการใช้งานและลิขสิทธิ์ของเนื้อหานั้น ๆ ผู้พัฒนาไม่สนับสนุนการเผยแพร่หรือให้บริการเนื้อหาที่มีลิขสิทธิ์ต่อสาธารณะ และไม่รับผิดชอบต่อการใช้งานของผู้ใช้
5. ไฟล์เสียงและเนื้อเพลงที่ประมวลผลแล้วจะถูกเก็บไว้ในเครื่อง/เซิร์ฟเวอร์ของคุณเองใต้ `MICTHONG_DATA_DIR` (ค่าเริ่มต้น `backend/data/`) ไม่มีการอัปโหลดไปที่อื่น

---

## 🐳 การติดตั้งบน Docker / VPS

> **GitHub Pages โฮสต์ backend ไม่ได้** — GitHub Pages เสิร์ฟได้เฉพาะไฟล์ static เท่านั้น ไม่สามารถรัน FastAPI, yt-dlp, Demucs หรือ FFmpeg ได้ ดังนั้นการเล่นฟีเจอร์เต็มรูปแบบ (ค้นหา → แยกเสียง → เล่น) ต้องมีเซิร์ฟเวอร์/เครื่องที่รัน backend ได้ (คอมพิวเตอร์ของคุณ, VPS, Docker host)

### Docker (แนะนำสำหรับ VPS)

```bash
docker compose up -d --build
# เปิด http://<ไอพีเซิร์ฟเวอร์>:8000
```

หรือใช้ Docker โดยตรง:

```bash
docker build -t micthong90 .
docker run -d --name micthong90 -p 8000:8000 \
  -v micthong90_data:/data \
  --restart unless-stopped \
  micthong90
```

- **อิมเมจเริ่มต้นเป็น CPU** (เล็กกว่า ~2 GB) เหมาะกับ VPS — ขอ RAM อย่างน้อย 4–8 GB และดิสก์เหลือให้คลังเพลง
- **ถ้าใช้ GPU NVIDIA:** ติดตั้ง NVIDIA Container Toolkit บน host แล้ว build/run ด้วย:
  ```bash
  docker build --build-arg TORCH_INDEX_URL=https://download.pytorch.org/whl/cu128 -t micthong90:gpu .
  docker run -d --gpus all -p 8000:8000 -v micthong90_data:/data micthong90:gpu
  ```
- **ข้อมูลถาวรอยู่ที่ volume `/data`** — คลังเพลง, ไฟล์ชั่วคราว, cache โมเดล (`TORCH_HOME`/`HF_HOME` ชี้เข้า `/data/models`) รอดจากการสร้าง container ใหม่
- **คุกกี้ YouTube:** วาง `cookies.txt` แล้วเพิ่มใน compose:
  ```yaml
  environment:
    YTDLP_COOKIES: /data/cookies.txt
  volumes:
    - micthong90_data:/data
    - ./cookies.txt:/data/cookies.txt:ro
  ```
- **พอร์ต:** ค่าเริ่มต้นแมป `8000:8000` ถ้าต้องการเปลี่ยนพอร์ตภายนอกให้แก้ `ports` ใน compose

### โดเมน + HTTPS (reverse proxy)

PWA (ติดตั้งแอป) และการใช้งานบนมือถือจริงควรมี HTTPS — ตัวอย่าง Caddy (ได้ Let's Encrypt ฟรีอัตโนมัติ):

```caddy
karaoke.example.com {
    reverse_proxy 127.0.0.1:8000
}
```

หรือ Nginx:

```nginx
server {
    listen 443 ssl http2;
    server_name karaoke.example.com;
    # ssl_certificate ... ; ssl_certificate_key ... ;
    client_max_body_size 2m;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;
    }
}
```

> แอปไม่มีการยืนยันตัวตน ( login ) — ถ้าจะเปิดบนอินเทอร์เน็ตสาธารณะ ควรจำกัดการเข้าถึงด้วย Basic Auth ของ reverse proxy, VPN หรือ firewall และตั้ง `CORS_ORIGINS` ให้เจาะจง origin ของคุณ; อย่าเปิดเซิร์ฟเวอร์ให้คนทั้งอินเทอร์เน็ตใช้ฟรีเพราะมีค่า GPU/แบนด์วิดท์และค่าลิขสิทธิ์

### GitHub Pages (ข้อจำกัด)

- GitHub Pages เสิร์ฟได้แค่ไฟล์ static → **ไม่สามารถรัน `/api/search`, การดาวน์โหลด, การแยกเสียง หรือเก็บคลังเพลงได้**
- ถ้าต้องการโฮสต์ UI บน GitHub Pages จริง ๆ ทำได้เพียง build frontend ด้วย `VITE_API_BASE_URL=https://api.your-domain.example npm run build` แล้วนำ `frontend/dist` ขึ้น Pages — โดย backend ต้องรันที่อื่นและตั้ง `CORS_ORIGINS` ให้อนุญาต origin ของ Pages ข้อจำกัด: service worker/PWA manifest ทำงานใน scope ของ Pages ได้ แต่ฟีเจอร์ทั้งหมดจะพังถ้า backend ไม่ได้ออนไลน์แบบ HTTPS
- **วิธีที่ตรงไปตรงมาและแนะนำ:** ใช้ GitHub เก็บโค้ด + Deploy backend ผ่าน Docker/VPS (หรือเครื่องของคุณเอง) ตามด้านบน

---

## ☁️ อัปโหลดขึ้น GitHub

Repo นี้ตั้งค่า `.gitignore` ไว้แล้วเพื่อไม่ให้ commit: `backend/.venv/`, `frontend/node_modules/`, `frontend/dist/`, `backend/data/`, `.tools/`, `.env`, คุกกี้ และไฟล์ model/เสียงที่ดาวน์โหลดมา (มีเพียง `backend/seed/demo/` ที่ commit ได้)

```bash
cd micthong90
git init
git add .
git status                 # ตรวจว่ามีแต่ซอร์สโค้ด + เอกสาร + เพลงเดโมต้นฉบับ
git commit -m "feat: ไมค์ทอง 90 — Thai 90s VCD-style AI karaoke web app"
git branch -M main
git remote add origin https://github.com/<username>/micthong90.git
git push -u origin main
```

ก่อน push ควรตรวจ:
- ไม่มี `.env` จริง หรือ `cookies.txt` หลุดเข้า staging
- ไม่มีไฟล์เพลงจาก YouTube ใต้ `backend/data/` (ถูก ignore ไว้แล้ว)
- ไม่มี absolute path ของเครื่องตัวเองในไฟล์ที่ commit (paths ทั้งหมดอ้างอิงจากตำแหน่งไฟล์/ตัวแปรสภาพแวดล้อม)

---

## 🔌 API สรุป

| Method | Path | คำอธิบาย |
| --- | --- | --- |
| `GET` | `/api/health` | สถานะระบบ, ffmpeg, yt-dlp, separator (cuda/device/model), จำนวนเพลง |
| `GET` | `/api/search?q=...&limit=12` | ค้นหา YouTube ผ่าน yt-dlp (คืน `id, title, displayTitle, channel, duration, thumbnail, ...`) |
| `GET` | `/api/library` | รายการเพลงที่พร้อมเล่นในคลัง |
| `POST` | `/api/tracks` `{ "url": "..." }` | สร้าง/คืนงานประมวลผลสำหรับลิงก์ YouTube (202) |
| `GET` | `/api/tracks/{id}/status` | สถานะงาน: `status`, `step`, `progress`, `message`, `error`, `detail` |
| `GET` | `/api/tracks/{id}` | `meta.json` ของเพลง (404 ถ้าไม่มี, 409 กำลังทำ, 422 ถ้าล้มเหลว) |
| `PUT` | `/api/tracks/{id}/lyrics` `{ "text": "..." }` | บันทึกเนื้อร้องใหม่ (LRC หรือข้อความธรรมดา) — คืน meta ที่อัปเดต |
| `DELETE` | `/api/tracks/{id}` | ลบเพลงออกจากคลัง (ยกเว้น `demo` → 400) |
| `GET` | `/media/{id}/...` | ไฟล์เสียง/ปก (static) |
| `GET` | `/api/docs` | เอกสาร OpenAPI แบบโต้ตอบ |

โครงสร้าง `meta.json` ที่สำคัญ: `id, title, artist, duration, thumbnail, stems{vocals,drums,bass,guitar,piano,other}, energy{...}, energyRate, bpm, key, lyrics[{start,end,text}], lyricsSource, hasLyrics, demo, sourceUrl, createdAt, ...`

---

## 🗂️ ข้อมูลที่จัดเก็บ

```
backend/data/
├─ library/
│  └─ <videoId>/
│     ├─ meta.json           ข้อมูลเพลง + เนื้อร้อง + energy
│     ├─ cover.svg (เดโม)
│     └─ stems/{vocals,drums,bass,guitar,piano,other}.mp3
└─ tmp/                      ไฟล์ระหว่างประมวลผล (ล้างเองเมื่อเสร็จ/ล้มเหลว)
```

- เปลี่ยนที่เก็บได้ด้วย `MICTHONG_DATA_DIR` (ใน Docker ใช้ `/data`)
- งานที่ค้าง/ไฟล์ชั่วคราวจากรอบก่อนจะถูกจัดเก็บกวาดเมื่อ backend เริ่มทำงาน (`reset_stale_jobs`)

---

## 🧪 แก้ปัญหา (Troubleshooting)

| อาการ | วิธีแก้ |
| --- | --- |
| `เชื่อมต่อเซิร์ฟเวอร์ไม่ได้` | ยังไม่ได้รัน `npm start`/`npm run dev` หรือพอร์ตไม่ตรง — ตรวจ `PORT` และเปิด `http://localhost:8000/api/health` |
| หน้าเว็บขึ้น "ยังไม่ได้ build หน้าเว็บ" | รัน `npm run build` หรือ `npm start -- --build` |
| `ไม่พบ FFmpeg` | รัน `npm run setup` ซ้ำ (จะดาวน์โหลดให้เฉพาะ Windows/Linux) หรือติดตั้ง FFmpeg แล้วตั้ง `FFMPEG_PATH` (macOS: `brew install ffmpeg`) |
| `YouTube ปฏิเสธการดาวน์โหลดเสียง (403 Forbidden)` | คลิปนั้นถูกจำกัดสิทธิ์ — เลือกคลิปอื่น, ตั้ง `YTDLP_COOKIES` (cookies.txt), `YTDLP_PROXY`, หรืออัปเดต yt-dlp |
| ค้นหาไม่เจอ / ถูกจำกัดจำนวนคำขอ | รอสักครู่แล้วลองใหม่, ตรวจอินเทอร์เน็ต, อัปเดต yt-dlp, ลองใช้ `YTDLP_PROXY` |
| เพลงไม่มีเนื้อร้อง | คลิปนั้นไม่มีคำบรรยายบน YouTube — กดปุ่ม "เพิ่มเนื้อร้อง (LRC / ข้อความ)" บนเวทีหรือไอคอน "เนื้อร้อง" แล้ววางเนื้อเพลงเอง หรือนำเข้าไฟล์ `.lrc` / `.txt` |
| เนื้อร้องอัตโนมัติจาก YouTube เพี้ยน/มีแท็ก `[เพลง]` | ระบบใหม่ตัดแท็กเสียงและจัดบรรทัดใหม่ให้แล้ว (เพลงที่นำเข้าหลังอัปเดตจะได้ผลลัพธ์นี้ทันที) — เปิด "เนื้อร้อง" → "แก้ทีละท่อน" แก้ข้อความ/ลบหรือเพิ่มท่อน/กด "ใช้เวลานี้" จับเวลาใหม่ หรือวางเนื้อเพลงที่ถูกต้องในแท็บ "วางข้อความ / LRC" |
| ปรับคีย์แล้วเสียงเพี้ยน/ไม่มีเสียง | ตรวจว่าเบราว์เซอร์รองรับ AudioWorklet (Chrome/Edge/Safari/Firefox รุ่นใหม่) และไม่ได้เปิดโหมดปิดเสียงของแท็บ; ลองรีโหลดหน้า |
| เสียงไม่ดัง | ตรวจเสียงมาสเตอร์ในมิกเซอร์, ระดับเสียงแต่ละแทร็ก, ปุ่ม Mute/Solo, และระดับเสียงเครื่อง |
| ติดตั้ง PyTorch ไม่สำเร็จ | ตรวจ Python (แนะนำ 3.12), ไดรเวอร์ NVIDIA, ลอง `TORCH_INDEX_URL=https://download.pytorch.org/whl/cpu npm run setup` |
| อยากเริ่มคลังเพลงใหม่ | ปิด backend แล้วลบโฟลเดอร์ `backend/data/library/*` ยกเว้น `demo` (หรือลบทั้ง `backend/data` — เดโมจะถูก seed ใหม่เอง) |
| Windows PowerShell แสดงภาษาไทยเป็น `?` ใน log | เป็นการแสดงผลของคอนโซล ไม่ใช่ข้อมูลเสีย — รัน `[Console]::OutputEncoding=[Text.Encoding]::UTF8` หรือใช้ Windows Terminal |
| เปิดจากมือถือในวง LAN ไม่ได้ | ตรวจ firewall ของ Windows ให้อนุญาตพอร์ต 8000 (Private network) และมือถืออยู่ Wi-Fi เดียวกัน แล้วเปิด `http://<ไอพีคอมพิวเตอร์>:8000` |

---

## 📜 สิทธิ์การใช้งานและเครดิต

ซอร์สโค้ดของโปรเจกต์นี้เผยแพร่ภายใต้ **MIT License** (ดูไฟล์ [`LICENSE`](./LICENSE)) — เฉพาะโค้ดที่เขียนขึ้นในโปรเจกต์นี้เท่านั้น ไม่ครอบคลุมไลบรารี โมเดล หรือสื่อของบุคคลที่สาม ซึ่งลิขสิทธิ์เป็นของแต่ละโปรเจกต์:

- [Demucs](https://github.com/facebookresearch/demucs) (Meta) — โมเดลแยกเสียง; โมเดล `htdemucs_6s` มีเงื่อนไขการใช้งานของตัวเอง โปรดตรวจสอบก่อนใช้เชิงพาณิชย์
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) · [FFmpeg](https://ffmpeg.org/) · [FastAPI](https://fastapi.tiangolo.com/) · [Uvicorn](https://www.uvicorn.org/)
- [React](https://react.dev/) · [Vite](https://vite.dev/) · [Lucide Icons](https://lucide.dev/) · [SoundTouchJS](https://github.com/cutterbl/SoundTouchJS)
- ฟอนต์ [Kanit](https://fonts.google.com/specimen/Kanit) และ [Noto Sans Thai](https://fonts.google.com/noto/specimen/Noto+Sans+Thai) ผ่าน `@fontsource` — อยู่ภายใต้ SIL Open Font License

**ไม่มีการแนบไฟล์เสียง เนื้อเพลง รูปภาพ หรือวิดีโอที่มีลิขสิทธิ์ใด ๆ ใน repo** — เพลงเดโม ไอคอน และกราฟิกทั้งหมดในโปรเจกต์สร้างขึ้นใหม่ด้วยโค้ด

> ไมค์ทอง 90 เป็นโปรเจกต์เพื่อการเรียนรู้/สาธิต ไม่มีความเกี่ยวข้องกับ YouTube, Google, Meta หรือเจ้าของลิขสิทธิ์เพลงใด ๆ
