"""FileMaster Pro — Python FastAPI backend (alternative/server deployment).

Live site browser mein process karti hai (private + free). Yeh backend wohi
tools REST API se deta hai agar aap server par chalana chahen (Render free).
Chalayein: pip install -r requirements.txt && uvicorn main:app --reload
"""
import hashlib, io, os, sqlite3, zipfile, difflib, secrets, hmac
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from pypdf import PdfReader, PdfWriter
from PIL import Image
import docx

app = FastAPI(title="FileMaster Pro API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
MAX = 50 * 1024 * 1024
DB = os.path.join(os.path.dirname(__file__), "filemaster.db")
SECRET = os.environ.get("JWT_SECRET", "dev-only-change-me")

def db():
    con = sqlite3.connect(DB); con.row_factory = sqlite3.Row
    con.executescript("""
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, password_hash TEXT, salt TEXT);
    CREATE TABLE IF NOT EXISTS processing_jobs(id INTEGER PRIMARY KEY, user_id INTEGER, tool TEXT, file_name TEXT, status TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS file_metadata(id INTEGER PRIMARY KEY, job_id INTEGER, file_name TEXT, file_size INTEGER, mime_type TEXT);
    CREATE TABLE IF NOT EXISTS user_activity(id INTEGER PRIMARY KEY, user_id INTEGER, action TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    """)
    return con

async def read(f: UploadFile) -> bytes:
    data = await f.read()
    if len(data) > MAX: raise HTTPException(413, "File 50MB se bari hai")
    return data

def send(data: bytes, name: str, mime: str):
    return StreamingResponse(io.BytesIO(data), media_type=mime,
        headers={"Content-Disposition": f'attachment; filename="{name}"'})

@app.get("/api/health")
def health(): return {"ok": True, "service": "filemaster-python-api"}

# ---- Auth (PBKDF2 + simple signed token) ----
def pw_hash(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 100_000).hex()
def make_token(uid):
    sig = hmac.new(SECRET.encode(), str(uid).encode(), hashlib.sha256).hexdigest()
    return f"{uid}.{sig}"
def current_user(authorization: str = Header(default="")):
    try:
        uid, sig = authorization.replace("Bearer ", "").split(".")
        if not hmac.compare_digest(sig, hmac.new(SECRET.encode(), uid.encode(), hashlib.sha256).hexdigest()):
            raise ValueError
        return int(uid)
    except Exception:
        raise HTTPException(401, "Login zaroori hai")

@app.post("/api/auth/register")
async def register(name: str = Form(...), email: str = Form(...), password: str = Form(...)):
    if len(password) < 6: raise HTTPException(400, "Password kam az kam 6 characters")
    con = db(); salt = secrets.token_hex(16)
    try:
        cur = con.execute("INSERT INTO users(name,email,password_hash,salt) VALUES(?,?,?,?)",
                          (name, email.lower(), pw_hash(password, salt), salt)); con.commit()
    except sqlite3.IntegrityError:
        raise HTTPException(409, "Email pehle se registered hai")
    return {"token": make_token(cur.lastrowid), "user": {"id": cur.lastrowid, "name": name, "email": email.lower()}}

@app.post("/api/auth/login")
async def login(email: str = Form(...), password: str = Form(...)):
    row = db().execute("SELECT * FROM users WHERE email=?", (email.lower(),)).fetchone()
    if not row or pw_hash(password, row["salt"]) != row["password_hash"]:
        raise HTTPException(401, "Email ya password ghalat hai")
    return {"token": make_token(row["id"]), "user": {"id": row["id"], "name": row["name"], "email": row["email"]}}

@app.get("/api/history")
def history(uid: int = Depends(current_user)):
    rows = db().execute("SELECT * FROM processing_jobs WHERE user_id=? ORDER BY id DESC LIMIT 100", (uid,)).fetchall()
    return {"history": [dict(r) for r in rows]}

# ---- PDF tools ----
@app.post("/api/pdf/merge")
async def pdf_merge(files: list[UploadFile] = File(...)):
    writer = PdfWriter()
    for f in files:
        for page in PdfReader(io.BytesIO(await read(f))).pages: writer.add_page(page)
    out = io.BytesIO(); writer.write(out)
    return send(out.getvalue(), "merged.pdf", "application/pdf")

@app.post("/api/pdf/split")
async def pdf_split(file: UploadFile = File(...), pages: str = Form("1")):
    reader = PdfReader(io.BytesIO(await read(file))); writer = PdfWriter()
    wanted = set()
    for part in pages.split(","):
        if "-" in part:
            a, b = part.split("-"); wanted.update(range(int(a), int(b) + 1))
        elif part.strip(): wanted.add(int(part))
    for p in sorted(wanted):
        if 1 <= p <= len(reader.pages): writer.add_page(reader.pages[p - 1])
    out = io.BytesIO(); writer.write(out)
    return send(out.getvalue(), "split.pdf", "application/pdf")

@app.post("/api/pdf/compress")
async def pdf_compress(file: UploadFile = File(...)):
    reader = PdfReader(io.BytesIO(await read(file))); writer = PdfWriter()
    for page in reader.pages:
        page.compress_content_streams(); writer.add_page(page)
    out = io.BytesIO(); writer.write(out)
    return send(out.getvalue(), "compressed.pdf", "application/pdf")

def pdf_text(data: bytes) -> str:
    return "\n\n".join((p.extract_text() or "") for p in PdfReader(io.BytesIO(data)).pages)

@app.post("/api/pdf/to-text")
async def pdf_to_text(file: UploadFile = File(...)):
    return {"text": pdf_text(await read(file))}

@app.post("/api/pdf/to-word")
async def pdf_to_word(file: UploadFile = File(...)):
    doc = docx.Document()
    for line in pdf_text(await read(file)).split("\n"):
        if line.strip(): doc.add_paragraph(line)
    out = io.BytesIO(); doc.save(out)
    return send(out.getvalue(), "converted.docx",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document")

# ---- Image tools ----
@app.post("/api/image/convert")
async def image_convert(file: UploadFile = File(...), format: str = Form("PNG")):
    img = Image.open(io.BytesIO(await read(file)))
    if format.upper() == "JPEG": img = img.convert("RGB")
    out = io.BytesIO(); img.save(out, format.upper())
    return send(out.getvalue(), f"converted.{format.lower()}", f"image/{format.lower()}")

@app.post("/api/image/compress")
async def image_compress(file: UploadFile = File(...), quality: int = Form(70)):
    img = Image.open(io.BytesIO(await read(file))).convert("RGB")
    out = io.BytesIO(); img.save(out, "JPEG", quality=max(10, min(95, quality)), optimize=True)
    return send(out.getvalue(), "compressed.jpg", "image/jpeg")

@app.post("/api/image/remove-background")
async def remove_bg(file: UploadFile = File(...), tolerance: int = Form(42)):
    """Plain-background removal (corner colour). Complex bg ke liye rembg lagayein."""
    img = Image.open(io.BytesIO(await read(file))).convert("RGBA")
    px = img.load(); w, h = img.size
    corners = [px[0, 0], px[w-1, 0], px[0, h-1], px[w-1, h-1]]
    bg = tuple(sum(c[i] for c in corners) // 4 for i in range(3))
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if ((r-bg[0])**2 + (g-bg[1])**2 + (b-bg[2])**2) ** 0.5 < tolerance:
                px[x, y] = (r, g, b, 0)
    out = io.BytesIO(); img.save(out, "PNG")
    return send(out.getvalue(), "no-bg.png", "image/png")

# ---- Document tools ----
@app.post("/api/document/ocr")
async def ocr(file: UploadFile = File(...)):
    try:
        import pytesseract
    except ImportError:
        raise HTTPException(501, "Server par tesseract install nahi. Live site ka OCR browser mein chalta hai.")
    img = Image.open(io.BytesIO(await read(file)))
    return {"text": pytesseract.image_to_string(img)}

@app.post("/api/document/compare")
async def compare(a: UploadFile = File(...), b: UploadFile = File(...)):
    ta = (await read(a)).decode("utf-8", "ignore").splitlines()
    tb = (await read(b)).decode("utf-8", "ignore").splitlines()
    diff = list(difflib.unified_diff(ta, tb, lineterm=""))
    return {"added": [l[1:] for l in diff if l.startswith("+") and not l.startswith("+++")],
            "removed": [l[1:] for l in diff if l.startswith("-") and not l.startswith("---")]}

CATS = {"Images": "jpg jpeg png gif webp svg".split(), "Documents": "pdf docx doc txt md".split(),
        "Spreadsheets": "xlsx xls csv".split(), "Audio": "mp3 wav ogg".split(),
        "Video": "mp4 mov mkv".split(), "Archives": "zip rar 7z".split()}
@app.post("/api/files/organize")
async def organize(files: list[UploadFile] = File(...)):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for f in files:
            ext = f.filename.rsplit(".", 1)[-1].lower()
            cat = next((c for c, exts in CATS.items() if ext in exts), "Other")
            z.writestr(f"{cat}/{os.path.basename(f.filename)}", await read(f))
    return send(out.getvalue(), "organized.zip", "application/zip")

@app.post("/api/files/duplicates")
async def duplicates(files: list[UploadFile] = File(...)):
    groups = {}
    for f in files:
        h = hashlib.sha256(await read(f)).hexdigest()
        groups.setdefault(h, []).append(f.filename)
    return {"duplicates": [{"hash": h[:12], "files": fs} for h, fs in groups.items() if len(fs) > 1]}
