# FileMaster Pro — All-in-One File & Document Tools

15 free file tools ek professional website mein. **Live:**
https://filemaster-pro-az8.pages.dev · API: https://filemaster-api.aq043518.workers.dev

## Tools (15)
PDF: Merger, Splitter, Compressor, PDF to Word, Word to PDF, Excel to PDF ·
Image: Converter, Compressor, Background Remover ·
Document: OCR Scanner, Translator, PDF to Text, Comparator, Smart File Organizer, Duplicate Finder

## Architecture (honest)
- **Live site:** React + Vite + Tailwind (Cloudflare Pages, free).
  File processing **browser mein** hoti hai (pdf-lib, pdf.js, mammoth, SheetJS,
  Tesseract.js, JSZip, canvas) — files server par upload/store nahi hotin, private hai.
- **API:** Cloudflare Worker + D1 (free) — register/login (PBKDF2 + JWT),
  profile, processing history. Sirf metadata store hota hai, files nahi.
  D1 free limit (10 DB) ki wajah se `fm_` prefixed tables shared DB mein hain.
- **Python backend:** `backend-python/` mein FastAPI version bhi hai jo wohi
  tools REST API se deta hai (Render free par deploy ho sakta hai). Live site
  isay use nahi karti.
- **Translator:** free MyMemory API (roz ki limit hai; limit khatam ho to saaf error).
- **Background Remover:** plain/saada background removal (corner-colour).
  Complex background par AI model (rembg/@imgly) chahiye jo free hosting par
  bhaari hai — limitation tool page par likhi hai, fake nahi kiya.
- **PDF to Word / Word to PDF / Excel to PDF:** text-based conversion,
  complex layout bilkul waisa nahi rehta.

## Chalana (local)
```bash
cd frontend && npm install && npm run dev
# Python backend (optional):
cd backend-python && pip install -r requirements.txt && uvicorn main:app --reload
```

## Deploy (free)
- Frontend: Cloudflare Pages (`frontend/dist`)
- API: Cloudflare Worker (`worker/`, `JWT_SECRET` secret binding)
- Env: `.env.example` dekhein. Koi paid plan/card/API nahi.

## Security
50MB file limit, extension validation, hashed passwords, JWT auth,
rate limiting, files permanently store nahi hotin, uploaded file kabhi execute nahi hoti.

## Tests
- `tests/test-tools.mjs` — core logic tests (merge/split/compress/text/docx/excel/zip/hash/compare/translate)
- API live tests: health, register, login, wrong password, history, profile, no-auth
- Responsive: 360/390/768/1440px, sab pages, no horizontal overflow
