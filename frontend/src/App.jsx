import React, { useState, useEffect, useRef } from "react";
import { Routes, Route, Link, NavLink, useParams, useNavigate } from "react-router-dom";
import { FileText, Scissors, Minimize2, FileType, FileDown, Table, Image as ImageIcon,
  ImageDown, Eraser, ScanText, Languages, FileSearch, GitCompare, FolderTree, Copy,
  Upload, Download, RotateCcw, Search, ShieldCheck, Zap, Lock, User, LogOut, History,
  CheckCircle2, AlertCircle, Loader2, X, ArrowUp, ArrowDown } from "lucide-react";
let T = null;
const loadTools = async () => { if (!T) T = await import("./tools.js"); return T; };
const MAX_MB = 50;
const human = (n) => { for (const u of ["B","KB","MB","GB"]) { if (n < 1024) return `${n.toFixed(1)} ${u}`; n /= 1024; } return `${n.toFixed(1)} TB`; };

const API = import.meta.env.VITE_API_URL || "https://filemaster-api.aq043518.workers.dev";

export const TOOLS = [
  { id:"pdf-merger", cat:"PDF Tools", icon:FileText, name:"PDF Merger", desc:"Multiple PDF files ko ek PDF mein jodein, order badal kar.", exts:["pdf"], multiple:true },
  { id:"pdf-splitter", cat:"PDF Tools", icon:Scissors, name:"PDF Splitter", desc:"Page ranges se PDF split karein ya pages nikaalein.", exts:["pdf"] },
  { id:"pdf-compressor", cat:"PDF Tools", icon:Minimize2, name:"PDF Compressor", desc:"PDF ka size kam karein, pehle/baad ka size dekhein.", exts:["pdf"] },
  { id:"pdf-to-word", cat:"PDF Tools", icon:FileType, name:"PDF to Word", desc:"PDF ko editable DOCX mein badlein.", exts:["pdf"] },
  { id:"word-to-pdf", cat:"PDF Tools", icon:FileDown, name:"Word to PDF", desc:"DOCX file ko PDF mein convert karein.", exts:["docx"] },
  { id:"excel-to-pdf", cat:"PDF Tools", icon:Table, name:"Excel to PDF", desc:"XLSX/XLS spreadsheet ko PDF banayein.", exts:["xlsx","xls"] },
  { id:"image-converter", cat:"Image Tools", icon:ImageIcon, name:"Image Converter", desc:"JPG, PNG, WEBP formats mein convert karein.", exts:["jpg","jpeg","png","webp","gif","bmp"] },
  { id:"image-compressor", cat:"Image Tools", icon:ImageDown, name:"Image Compressor", desc:"Quality chun kar image compress karein, preview ke saath.", exts:["jpg","jpeg","png","webp"] },
  { id:"background-remover", cat:"Image Tools", icon:Eraser, name:"Background Remover", desc:"Saada (plain) background hata kar transparent PNG banayein.", exts:["jpg","jpeg","png","webp"] },
  { id:"ocr-scanner", cat:"Document Tools", icon:ScanText, name:"OCR Scanner", desc:"Image ya scanned PDF se text nikaalein.", exts:["jpg","jpeg","png","webp","pdf"] },
  { id:"document-translator", cat:"Document Tools", icon:Languages, name:"Document Translator", desc:"TXT/DOCX/PDF ka tarjuma karein (Urdu, English, Arabic...).", exts:["txt","docx","pdf"] },
  { id:"pdf-to-text", cat:"Document Tools", icon:FileSearch, name:"PDF to Text", desc:"PDF ka saara text nikaal kar TXT download karein.", exts:["pdf"] },
  { id:"document-comparator", cat:"Document Tools", icon:GitCompare, name:"Document Comparator", desc:"Do documents compare karein, farq highlight ho.", exts:["txt","docx","pdf"], multiple:true },
  { id:"file-organizer", cat:"Document Tools", icon:FolderTree, name:"Smart File Organizer", desc:"Files type ke hisaab se folders mein sort kar ke ZIP lein.", multiple:true },
  { id:"duplicate-finder", cat:"Document Tools", icon:Copy, name:"Duplicate File Finder", desc:"Hash se duplicate files pehchanein.", multiple:true },
];

const auth = {
  get token() { return localStorage.getItem("fm_token"); },
  get user() { try { return JSON.parse(localStorage.getItem("fm_user")); } catch { return null; } },
  set(token, user) { localStorage.setItem("fm_token", token); localStorage.setItem("fm_user", JSON.stringify(user)); },
  clear() { localStorage.removeItem("fm_token"); localStorage.removeItem("fm_user"); },
};
async function api(path, opts = {}) {
  const r = await fetch(API + path, { ...opts, headers: { "Content-Type": "application/json",
    ...(auth.token ? { Authorization: `Bearer ${auth.token}` } : {}), ...(opts.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Server error ${r.status}`);
  return j;
}
function logHistory(tool, fileName, status) {
  if (!auth.token) return;
  api("/api/history", { method: "POST", body: JSON.stringify({ tool, file_name: fileName, status }) }).catch(() => {});
}

function Header() {
  const [user, setUser] = useState(auth.user);
  const nav = useNavigate();
  useEffect(() => { const f = () => setUser(auth.user); window.addEventListener("fm-auth", f); return () => window.removeEventListener("fm-auth", f); }, []);
  const link = ({ isActive }) => `px-3 py-2 rounded-lg text-sm font-medium ${isActive ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:text-slate-900"}`;
  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center gap-2">
        <Link to="/" className="flex items-center gap-2 mr-4">
          <span className="w-9 h-9 rounded-xl bg-[#0a1f44] text-white grid place-items-center font-bold">F</span>
          <span className="font-bold text-lg text-[#0a1f44]">FileMaster <span className="text-blue-600">Pro</span></span>
        </Link>
        <nav className="hidden lg:flex items-center gap-1 flex-1">
          <NavLink className={link} to="/">Home</NavLink>
          <NavLink className={link} to="/tools">All Tools</NavLink>
          <NavLink className={link} to="/category/PDF Tools">PDF Tools</NavLink>
          <NavLink className={link} to="/category/Image Tools">Image Tools</NavLink>
          <NavLink className={link} to="/category/Document Tools">Document Tools</NavLink>
          <NavLink className={link} to="/my-files">My Files</NavLink>
          <NavLink className={link} to="/about">About</NavLink>
          <NavLink className={link} to="/contact">Contact</NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {user ? <>
            <span className="hidden sm:flex items-center gap-1 text-sm text-slate-600"><User size={16}/>{user.name}</span>
            <button className="flex items-center gap-1 text-sm px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200"
              onClick={() => { auth.clear(); window.dispatchEvent(new Event("fm-auth")); nav("/"); }}><LogOut size={16}/> Logout</button>
          </> : <>
            <Link to="/login" className="text-sm font-medium px-3 py-2 text-slate-700">Login</Link>
            <Link to="/register" className="text-sm font-medium px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700">Sign Up Free</Link>
          </>}
        </div>
      </div>
      <nav className="lg:hidden flex gap-1 px-4 pb-2 overflow-x-auto">
        {[["Home","/"],["All Tools","/tools"],["PDF","/category/PDF Tools"],["Image","/category/Image Tools"],["Document","/category/Document Tools"],["My Files","/my-files"],["About","/about"],["Contact","/contact"]]
          .map(([n,p]) => <NavLink key={p} className={link} to={p}>{n}</NavLink>)}
      </nav>
    </header>
  );
}
function Footer() {
  return (
    <footer className="bg-[#0a1f44] text-slate-300 mt-20">
      <div className="max-w-7xl mx-auto px-4 py-12 grid sm:grid-cols-3 gap-8">
        <div><div className="font-bold text-white text-lg mb-2">FileMaster Pro</div>
          <p className="text-sm">15 free file &amp; document tools ek hi jagah. Files aap ke browser mein process hoti hain — server par upload nahi hotin (Translator ke ilawa).</p></div>
        <div><div className="font-semibold text-white mb-2">Popular Tools</div>
          {TOOLS.slice(0,5).map(t => <Link key={t.id} to={`/tool/${t.id}`} className="block text-sm py-0.5 hover:text-white">{t.name}</Link>)}</div>
        <div><div className="font-semibold text-white mb-2">Privacy</div>
          <p className="text-sm">Uploaded files permanently store nahi hotin. Processing aap ke device par hoti hai. Account sirf history ke liye hai.</p>
          <Link to="/about" className="text-sm text-blue-300">About</Link>{" · "}
          <Link to="/contact" className="text-sm text-blue-300">Contact</Link></div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs">© 2026 FileMaster Pro — Built by Ameer Qasim</div>
    </footer>
  );
}
function ToolCard({ t }) {
  const Icon = t.icon;
  return (
    <Link to={`/tool/${t.id}`} className="group bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition">
      <span className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 grid place-items-center group-hover:bg-blue-600 group-hover:text-white transition"><Icon size={22}/></span>
      <div className="font-semibold text-[#0a1f44] mt-3">{t.name}</div>
      <p className="text-sm text-slate-500 mt-1">{t.desc}</p>
      <span className="inline-block mt-3 text-xs font-medium text-blue-600">{t.cat}</span>
    </Link>
  );
}
function Home() {
  const [q, setQ] = useState("");
  const filtered = TOOLS.filter(t => (t.name + t.desc + t.cat).toLowerCase().includes(q.toLowerCase()));
  return (
    <main>
      <section className="bg-gradient-to-b from-blue-50 to-white">
        <div className="max-w-4xl mx-auto px-4 py-16 text-center">
          <h1 className="text-4xl sm:text-5xl font-extrabold text-[#0a1f44]">Everything You Need to Manage Your Files</h1>
          <p className="text-lg text-slate-600 mt-4">Convert, compress, organize, and manage your documents in one place.</p>
          <div className="mt-8 flex items-center gap-2 bg-white border border-slate-300 rounded-2xl px-4 py-3 shadow-sm max-w-xl mx-auto">
            <Search className="text-slate-400" size={20}/>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Tool search karein… masalan PDF merge"
              className="flex-1 outline-none text-slate-800" aria-label="Search tools"/>
          </div>
          <div className="flex flex-wrap justify-center gap-6 mt-8 text-sm text-slate-600">
            <span className="flex items-center gap-1"><Zap size={16} className="text-amber-500"/> Fast, browser mein process</span>
            <span className="flex items-center gap-1"><ShieldCheck size={16} className="text-emerald-600"/> Private — files upload nahi hotin</span>
            <span className="flex items-center gap-1"><Lock size={16} className="text-blue-600"/> 100% Free, koi card nahi</span>
          </div>
        </div>
      </section>
      <section className="max-w-7xl mx-auto px-4 py-10">
        <h2 className="text-2xl font-bold text-[#0a1f44] mb-5">{q ? `Results (${filtered.length})` : "All 15 Tools"}</h2>
        {filtered.length === 0 && <p className="text-slate-500">Koi tool nahi mila. Doosra lafz try karein.</p>}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {filtered.map(t => <ToolCard key={t.id} t={t}/>)}
        </div>
      </section>
      <section className="max-w-7xl mx-auto px-4 py-8">
        <h2 className="text-2xl font-bold text-[#0a1f44] mb-5">Categories</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          {["PDF Tools","Image Tools","Document Tools"].map(c => (
            <Link key={c} to={`/category/${c}`} className="bg-[#0a1f44] text-white rounded-2xl p-6 hover:bg-[#12295c] transition">
              <div className="font-bold text-lg">{c}</div>
              <p className="text-slate-300 text-sm mt-1">{TOOLS.filter(t=>t.cat===c).length} tools — sab free</p>
            </Link>))}
        </div>
      </section>
      <section className="max-w-7xl mx-auto px-4 py-8">
        <h2 className="text-2xl font-bold text-[#0a1f44] mb-5">How It Works</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          {[["1. File chunein","Drag & drop karein ya select karein. 50MB tak free."],
            ["2. Process karein","Tool aap ke browser mein kaam karta hai, file server par nahi jati."],
            ["3. Download karein","Result preview dekhein aur ek click mein download karein."]]
            .map(([h,p]) => <div key={h} className="bg-white border border-slate-200 rounded-2xl p-6"><div className="font-semibold text-[#0a1f44]">{h}</div><p className="text-sm text-slate-500 mt-1">{p}</p></div>)}
        </div>
      </section>
      <section className="max-w-3xl mx-auto px-4 py-8">
        <h2 className="text-2xl font-bold text-[#0a1f44] mb-5">FAQ</h2>
        {[["Kya yeh waqai free hai?","Haan, sab 15 tools free hain. Koi card ya paid plan nahi."],
          ["Meri files kahan jati hain?","Processing aap ke browser mein hoti hai, files server par upload/store nahi hotin. Sirf Document Translator text ko free translation API par bhejta hai."],
          ["Account zaroori hai?","Nahi, tools baghair account ke chalte hain. Account se sirf processing history save hoti hai."],
          ["File size limit?","Har file 50MB tak."]]
          .map(([q,a]) => <details key={q} className="bg-white border border-slate-200 rounded-xl p-4 mb-2">
            <summary className="font-medium cursor-pointer text-[#0a1f44]">{q}</summary><p className="text-sm text-slate-600 mt-2">{a}</p></details>)}
      </section>
    </main>
  );
}
function CategoryPage() {
  const { name = "All" } = useParams();
  const list = name === "All" ? TOOLS : TOOLS.filter(t => t.cat === name);
  return (
    <main className="max-w-7xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-bold text-[#0a1f44] mb-6">{name === "All" ? "All Tools" : name}</h1>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">{list.map(t => <ToolCard key={t.id} t={t}/>)}</div>
    </main>
  );
}

function ToolPage() {
  const { id } = useParams();
  const tool = TOOLS.find(t => t.id === id);
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null); // {blob,name,text,note,preview}
  const [drag, setDrag] = useState(false);
  const [opt, setOpt] = useState({ range: "1-2", format: "image/png", quality: 70, tolerance: 42, from: "en", to: "ur", prefix: "" });
  const inputRef = useRef();
  if (!tool) return <main className="max-w-3xl mx-auto px-4 py-16">Tool nahi mila. <Link className="text-blue-600" to="/tools">All tools</Link></main>;
  const Icon = tool.icon;

  function validate(arr) {
    if (!arr.length) throw new Error("Pehle file select karein.");
    for (const f of arr) {
      if (f.size > MAX_MB * 1024 * 1024) throw new Error(`${f.name}: ${MAX_MB}MB se bari file allowed nahi.`);
      const ext = f.name.split(".").pop().toLowerCase();
      if (tool.exts && !tool.exts.includes(ext)) throw new Error(`${f.name}: sirf ${tool.exts.join(", ").toUpperCase()} files allowed hain.`);
    }
  }
  function addFiles(list) {
    const arr = [...list];
    try { validate(arr); setError(""); setFiles(tool.multiple ? [...files, ...arr] : arr.slice(0, 1)); setResult(null); }
    catch (e) { setError(e.message); }
  }
  function move(i, dir) {
    const a = [...files]; const j = i + dir;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]]; setFiles(a);
  }
  async function run() {
    setBusy(true); setError(""); setResult(null); setProgress(null);
    try {
      await loadTools(); validate(files);
      const f = files[0]; const base = f.name.replace(/\.[^.]+$/, "");
      let r = null;
      switch (tool.id) {
        case "pdf-merger": if (files.length < 2) throw new Error("Kam az kam 2 PDF select karein."); r = { blob: await T.pdfMerge(files), name: "merged.pdf" }; break;
        case "pdf-splitter": { const s = await T.pdfSplit(f, opt.range); r = { blob: s.blob, name: `${base}-pages.pdf`, note: `${s.pages} pages nikaale (kul ${s.total})` }; break; }
        case "pdf-compressor": { const b = await T.pdfCompress(f); r = { blob: b, name: `${base}-compressed.pdf`, note: `${human(f.size)} → ${human(b.size)}` }; break; }
        case "pdf-to-word": r = { blob: await T.pdfToWord(f), name: `${base}.docx`, note: "Text-based conversion — complex layout bilkul waisa nahi rehta." }; break;
        case "word-to-pdf": r = { blob: await T.wordToPdf(f), name: `${base}.pdf` }; break;
        case "excel-to-pdf": r = { blob: await T.excelToPdf(f), name: `${base}.pdf` }; break;
        case "image-converter": { const ext = opt.format.split("/")[1].replace("jpeg","jpg"); const b = await T.imageConvert(f, opt.format); r = { blob: b, name: `${base}.${ext}`, preview: URL.createObjectURL(b) }; break; }
        case "image-compressor": { const b = await T.imageCompress(f, opt.quality / 100); r = { blob: b, name: `${base}-compressed.jpg`, note: `${human(f.size)} → ${human(b.size)}`, preview: URL.createObjectURL(b) }; break; }
        case "background-remover": { const b = await T.removeBackground(f, +opt.tolerance); r = { blob: b, name: `${base}-no-bg.png`, preview: URL.createObjectURL(b), note: "Saada/plain background par best result. Complex background par kinare reh sakte hain." }; break; }
        case "ocr-scanner": { const text = await T.ocrFile(f, setProgress); r = { text, name: `${base}-ocr.txt` }; break; }
        case "pdf-to-text": { const text = await T.pdfToText(f); r = { text, name: `${base}.txt` }; break; }
        case "document-translator": {
          const src = await T.extractAnyText(f);
          const text = await T.translateText(src, opt.from, opt.to);
          r = { text, name: `${base}-translated.txt`, note: "Free MyMemory API — roz ki limit hai, lambi file ka pehla hissa translate hota hai." }; break; }
        case "document-comparator": {
          if (files.length < 2) throw new Error("2 documents select karein.");
          const [a, b] = [await T.extractAnyText(files[0]), await T.extractAnyText(files[1])];
          const d = T.compareTexts(a, b);
          r = { compare: d, note: `Pehli file ${d.linesA} lines, doosri ${d.linesB} lines. ${d.added.length} added, ${d.removed.length} removed.` }; break; }
        case "file-organizer": { const o = await T.organizeZip(files, opt.prefix.trim()); r = { blob: o.blob, name: "organized-files.zip", note: Object.entries(o.summary).map(([k,v]) => `${k}: ${v}`).join(" · ") }; break; }
        case "duplicate-finder": { const groups = await T.findDuplicates(files);
          r = { dupes: groups, note: groups.length ? `${groups.length} duplicate groups mile.` : "Koi duplicate nahi mila. 🎉" }; break; }
        default: throw new Error("Tool nahi mila.");
      }
      setResult(r); logHistory(tool.name, f.name, "success");
    } catch (e) { setError(e.message || "Processing fail ho gayi."); logHistory(tool.name, files[0]?.name || "", "failed"); }
    setBusy(false); setProgress(null);
  }

  const sel = "border border-slate-300 rounded-lg px-3 py-2 bg-white";
  return (
    <main className="max-w-3xl mx-auto px-4 py-10">
      <div className="flex items-center gap-3">
        <span className="w-12 h-12 rounded-2xl bg-blue-600 text-white grid place-items-center"><Icon size={26}/></span>
        <div><h1 className="text-3xl font-bold text-[#0a1f44]">{tool.name}</h1><p className="text-slate-500">{tool.desc}</p></div>
      </div>

      <div onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
        onClick={() => inputRef.current.click()}
        className={`mt-8 border-2 border-dashed rounded-3xl p-10 text-center cursor-pointer transition ${drag ? "border-blue-600 bg-blue-50" : "border-slate-300 bg-white hover:border-blue-400"}`}>
        <Upload className="mx-auto text-blue-600" size={40}/>
        <p className="font-medium mt-3 text-[#0a1f44]">Files yahan drag &amp; drop karein</p>
        <p className="text-sm text-slate-500">ya click kar ke select karein · {tool.exts ? tool.exts.join(", ").toUpperCase() : "koi bhi file"} · max {MAX_MB}MB</p>
        <input ref={inputRef} type="file" hidden multiple={!!tool.multiple}
          accept={tool.exts ? tool.exts.map(e => "." + e).join(",") : undefined}
          onChange={e => addFiles(e.target.files)}/>
      </div>

      {files.length > 0 && (
        <ul className="mt-4 space-y-2">
          {files.map((f, i) => (
            <li key={i} className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm">
              <FileText size={16} className="text-blue-600"/>
              <span className="flex-1 truncate">{f.name}</span><span className="text-slate-400">{human(f.size)}</span>
              {tool.id === "pdf-merger" && <>
                <button aria-label="Upar" onClick={() => move(i, -1)} className="p-1 hover:bg-slate-100 rounded"><ArrowUp size={15}/></button>
                <button aria-label="Neeche" onClick={() => move(i, 1)} className="p-1 hover:bg-slate-100 rounded"><ArrowDown size={15}/></button></>}
              <button aria-label="Remove" onClick={() => setFiles(files.filter((_, j) => j !== i))} className="p-1 hover:bg-red-50 text-red-500 rounded"><X size={15}/></button>
            </li>))}
        </ul>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {tool.id === "pdf-splitter" && <label className="text-sm">Pages: <input className={sel} value={opt.range} onChange={e => setOpt({...opt, range: e.target.value})} placeholder="1-3,5"/></label>}
        {tool.id === "image-converter" && <label className="text-sm">Format: <select className={sel} value={opt.format} onChange={e => setOpt({...opt, format: e.target.value})}>
          <option value="image/png">PNG</option><option value="image/jpeg">JPG</option><option value="image/webp">WEBP</option></select></label>}
        {tool.id === "image-compressor" && <label className="text-sm">Quality {opt.quality}% <input type="range" min="10" max="95" value={opt.quality} onChange={e => setOpt({...opt, quality: e.target.value})}/></label>}
        {tool.id === "background-remover" && <label className="text-sm">Tolerance {opt.tolerance} <input type="range" min="10" max="120" value={opt.tolerance} onChange={e => setOpt({...opt, tolerance: e.target.value})}/></label>}
        {tool.id === "document-translator" && <>
          <label className="text-sm">From: <select className={sel} value={opt.from} onChange={e => setOpt({...opt, from: e.target.value})}>
            <option value="en">English</option><option value="ur">Urdu</option><option value="ar">Arabic</option><option value="hi">Hindi</option></select></label>
          <label className="text-sm">To: <select className={sel} value={opt.to} onChange={e => setOpt({...opt, to: e.target.value})}>
            <option value="ur">Urdu</option><option value="en">English</option><option value="ar">Arabic</option><option value="hi">Hindi</option></select></label></>}
        {tool.id === "file-organizer" && <label className="text-sm">Rename prefix (optional): <input className={sel} value={opt.prefix} onChange={e => setOpt({...opt, prefix: e.target.value})} placeholder="masalan myfiles"/></label>}
      </div>

      <div className="mt-5 flex gap-3">
        <button onClick={run} disabled={busy || !files.length}
          className="flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-40">
          {busy ? <Loader2 className="animate-spin" size={18}/> : <Zap size={18}/>}
          {busy ? (progress !== null ? `Processing ${progress}%…` : "Processing…") : "Process Karein"}
        </button>
        <button onClick={() => { setFiles([]); setResult(null); setError(""); }}
          className="flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 font-medium"><RotateCcw size={18}/> Reset</button>
      </div>
      {busy && <div className="mt-4 h-2 bg-slate-200 rounded-full overflow-hidden"><div className="h-full bg-blue-600 transition-all" style={{ width: `${progress ?? 60}%` }}/></div>}
      {error && <div className="mt-4 flex gap-2 bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm"><AlertCircle size={18}/>{error}</div>}

      {result && (
        <div className="mt-6 bg-emerald-50 border border-emerald-200 rounded-2xl p-5">
          <div className="flex items-center gap-2 font-semibold text-emerald-800"><CheckCircle2 size={20}/> Ho gaya!</div>
          {result.note && <p className="text-sm text-emerald-700 mt-1">{result.note}</p>}
          {result.preview && <img src={result.preview} alt="Result preview" className="mt-4 max-h-72 rounded-xl border bg-[repeating-conic-gradient(#e2e8f0_0_25%,#fff_0_50%)] bg-[length:20px_20px]"/>}
          {result.text !== undefined && <>
            <textarea readOnly value={result.text} className="w-full h-56 mt-4 border rounded-xl p-3 text-sm bg-white"/>
            <div className="flex gap-3 mt-3">
              <button className="px-4 py-2 rounded-lg bg-white border font-medium text-sm" onClick={() => navigator.clipboard.writeText(result.text)}>Copy Text</button>
              <button className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white font-medium text-sm"
                onClick={async () => (await loadTools()).download(new Blob([result.text], { type: "text/plain" }), result.name)}><Download size={16}/> TXT Download</button>
            </div></>}
          {result.blob && <button className="flex items-center gap-2 mt-4 px-6 py-3 rounded-xl bg-emerald-600 text-white font-medium hover:bg-emerald-700"
            onClick={async () => (await loadTools()).download(result.blob, result.name)}><Download size={18}/> {result.name} Download ({human(result.blob.size)})</button>}
          {result.compare && <div className="grid sm:grid-cols-2 gap-4 mt-4 text-sm">
            <div><div className="font-medium text-red-700 mb-1">Removed ({result.compare.removed.length})</div>
              {result.compare.removed.slice(0,50).map((l,i) => <div key={i} className="bg-red-100 rounded px-2 py-1 mb-1">− {l}</div>)}</div>
            <div><div className="font-medium text-emerald-700 mb-1">Added ({result.compare.added.length})</div>
              {result.compare.added.slice(0,50).map((l,i) => <div key={i} className="bg-emerald-100 rounded px-2 py-1 mb-1">+ {l}</div>)}</div>
          </div>}
          {result.dupes && result.dupes.map((g, i) => (
            <div key={i} className="mt-3 bg-white border rounded-xl p-3 text-sm">
              <div className="font-medium">Group {i+1} · {human(g.size)} har file · hash {g.hash}…</div>
              {g.files.map((f, j) => <div key={j} className="flex justify-between py-0.5"><span>{j === 0 ? "✅ rakhein: " : "🗑 duplicate: "}{f.name}</span>
                {j > 0 && <button className="text-red-500" onClick={() => setFiles(files.filter(x => x !== f))}>Session se hatao</button>}</div>)}
            </div>))}
        </div>
      )}
      <p className="text-xs text-slate-400 mt-6 flex items-center gap-1"><ShieldCheck size={14}/> Privacy: file aap ke browser mein process hoti hai, server par upload nahi hoti{tool.id === "document-translator" ? " (tarjume ke liye text free API par jata hai)" : ""}.</p>
    </main>
  );
}

function AuthPage({ mode }) {
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const j = await api(mode === "register" ? "/api/auth/register" : "/api/auth/login",
        { method: "POST", body: JSON.stringify(form) });
      auth.set(j.token, j.user); window.dispatchEvent(new Event("fm-auth")); nav("/my-files");
    } catch (err) { setError(err.message); }
    setBusy(false);
  }
  const inp = "w-full border border-slate-300 rounded-xl px-4 py-3 outline-none focus:border-blue-500";
  return (
    <main className="max-w-md mx-auto px-4 py-14">
      <h1 className="text-3xl font-bold text-[#0a1f44]">{mode === "register" ? "Account Banayein" : "Login"}</h1>
      <p className="text-slate-500 mt-1 mb-6">Account se processing history save hoti hai. Tools baghair account bhi chalte hain.</p>
      <form onSubmit={submit} className="space-y-3 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        {mode === "register" && <input className={inp} placeholder="Naam" required value={form.name} onChange={e => setForm({...form, name: e.target.value})}/>}
        <input className={inp} type="email" placeholder="Email" required value={form.email} onChange={e => setForm({...form, email: e.target.value})}/>
        <input className={inp} type="password" placeholder="Password (kam az kam 6 characters)" required minLength={6} value={form.password} onChange={e => setForm({...form, password: e.target.value})}/>
        {error && <div className="text-red-600 text-sm bg-red-50 rounded-lg p-3">{error}</div>}
        <button disabled={busy} className="w-full py-3 rounded-xl bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50">
          {busy ? "Please wait…" : mode === "register" ? "Sign Up" : "Login"}</button>
      </form>
      <p className="text-sm text-slate-500 mt-4 text-center">
        {mode === "register" ? <>Pehle se account hai? <Link className="text-blue-600" to="/login">Login</Link></>
          : <>Account nahi hai? <Link className="text-blue-600" to="/register">Sign up</Link></>}</p>
    </main>
  );
}
function MyFiles() {
  const [rows, setRows] = useState(null); const [error, setError] = useState("");
  const user = auth.user;
  useEffect(() => { if (user) api("/api/history").then(j => setRows(j.history)).catch(e => setError(e.message)); }, []);
  if (!user) return (
    <main className="max-w-2xl mx-auto px-4 py-16 text-center">
      <History className="mx-auto text-slate-300" size={56}/>
      <h1 className="text-2xl font-bold text-[#0a1f44] mt-4">My Files</h1>
      <p className="text-slate-500 mt-2">Processing history dekhne ke liye login karein. Files khud store nahi hotin, sirf history record hota hai.</p>
      <Link to="/login" className="inline-block mt-5 px-6 py-3 rounded-xl bg-blue-600 text-white font-medium">Login</Link>
    </main>);
  return (
    <main className="max-w-4xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-bold text-[#0a1f44]">My Files — History</h1>
      <p className="text-slate-500 mt-1">{user.name} ({user.email})</p>
      {error && <div className="mt-4 text-red-600 bg-red-50 rounded-xl p-4 text-sm">{error}</div>}
      {rows === null && !error && <p className="mt-6 text-slate-500">Loading…</p>}
      {rows && rows.length === 0 && <p className="mt-6 text-slate-500">Abhi koi history nahi. Koi tool use karein, yahan record aa jayega.</p>}
      {rows && rows.length > 0 && (
        <div className="mt-6 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <table className="w-full text-sm"><thead className="bg-slate-50 text-left"><tr>
            <th className="p-3">Tool</th><th className="p-3">File</th><th className="p-3">Status</th><th className="p-3">Time</th></tr></thead>
            <tbody>{rows.map(r => <tr key={r.id} className="border-t">
              <td className="p-3 font-medium">{r.tool}</td><td className="p-3">{r.file_name}</td>
              <td className="p-3">{r.status === "success" ? "✅" : "❌"} {r.status}</td>
              <td className="p-3 text-slate-500">{new Date(r.created_at).toLocaleString()}</td></tr>)}</tbody></table>
        </div>)}
    </main>
  );
}
function SimplePage({ title, children }) {
  return <main className="max-w-3xl mx-auto px-4 py-12"><h1 className="text-3xl font-bold text-[#0a1f44] mb-4">{title}</h1>
    <div className="text-slate-600 space-y-3">{children}</div></main>;
}
export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Header/>
      <div className="flex-1">
        <Routes>
          <Route path="/" element={<Home/>}/>
          <Route path="/tools" element={<CategoryPage/>}/>
          <Route path="/category/:name" element={<CategoryPage/>}/>
          <Route path="/tool/:id" element={<ToolPage/>}/>
          <Route path="/login" element={<AuthPage mode="login"/>}/>
          <Route path="/register" element={<AuthPage mode="register"/>}/>
          <Route path="/my-files" element={<MyFiles/>}/>
          <Route path="/about" element={<SimplePage title="About FileMaster Pro">
            <p>FileMaster Pro 15 free file aur document tools ek hi jagah deta hai: PDF, image aur document processing, baghair software install kiye.</p>
            <p>Processing aap ke browser mein hoti hai, is liye files private rehti hain aur server par store nahi hotin. Sirf Document Translator text ko free MyMemory API par bhejta hai.</p>
            <p>Banaya gaya: Ameer Qasim — full-stack developer (React, TypeScript, Node.js, Python, n8n automation).</p></SimplePage>}/>
          <Route path="/contact" element={<SimplePage title="Contact">
            <p>Sawal ya suggestion ke liye portfolio se rabta karein:</p>
            <p><a className="text-blue-600" href="https://ameer-qasim-portfolio.pages.dev" target="_blank" rel="noreferrer">ameer-qasim-portfolio.pages.dev</a></p>
            <p>GitHub: <a className="text-blue-600" href="https://github.com/ameerqasim615" target="_blank" rel="noreferrer">github.com/ameerqasim615</a></p></SimplePage>}/>
        </Routes>
      </div>
      <Footer/>
    </div>
  );
}
