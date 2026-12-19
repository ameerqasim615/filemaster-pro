// FileMaster Pro — real client-side processing logic for all 15 tools.
// Files never leave the browser except Document Translator (MyMemory API).
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import * as pdfjs from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
import JSZip from "jszip";
import { Document, Packer, Paragraph, TextRun } from "docx";

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;

export const MAX_MB = 50;
export function validateFiles(files, exts) {
  if (!files.length) throw new Error("Pehle file select karein.");
  for (const f of files) {
    if (f.size > MAX_MB * 1024 * 1024) throw new Error(`${f.name}: ${MAX_MB}MB se bari file allowed nahi.`);
    const ext = f.name.split(".").pop().toLowerCase();
    if (exts && !exts.includes(ext)) throw new Error(`${f.name}: sirf ${exts.join(", ").toUpperCase()} files allowed hain.`);
  }
}
export const human = (n) => { for (const u of ["B","KB","MB","GB"]) { if (n < 1024) return `${n.toFixed(1)} ${u}`; n /= 1024; } return `${n.toFixed(1)} TB`; };
export function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const buf = async (f) => new Uint8Array(await f.arrayBuffer());

// ---------- PDF ----------
export async function pdfMerge(files) {
  const out = await PDFDocument.create();
  for (const f of files) {
    const src = await PDFDocument.load(await buf(f), { ignoreEncryption: true });
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return new Blob([await out.save()], { type: "application/pdf" });
}
export function parseRanges(spec, total) {
  const pages = new Set();
  for (const part of spec.split(",").map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) { for (let i = +m[1]; i <= +m[2]; i++) pages.add(i); }
    else if (/^\d+$/.test(part)) pages.add(+part);
    else throw new Error(`Range samajh nahi aaya: "${part}" (masalan 1-3,5)`);
  }
  const list = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  if (!list.length) throw new Error(`Koi valid page nahi. PDF mein ${total} pages hain.`);
  return list;
}
export async function pdfSplit(file, spec) {
  const src = await PDFDocument.load(await buf(file), { ignoreEncryption: true });
  const pages = parseRanges(spec, src.getPageCount());
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, pages.map((p) => p - 1));
  copied.forEach((p) => out.addPage(p));
  return { blob: new Blob([await out.save()], { type: "application/pdf" }), pages: pages.length, total: src.getPageCount() };
}
export async function pdfCompress(file) {
  const src = await PDFDocument.load(await buf(file), { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach((p) => out.addPage(p));
  out.setTitle(""); out.setAuthor(""); out.setSubject(""); out.setKeywords([]);
  const bytes = await out.save({ useObjectStreams: true, addDefaultPage: false });
  return new Blob([bytes], { type: "application/pdf" });
}
export async function pdfToText(file) {
  const doc = await pdfjs.getDocument({ data: await buf(file) }).promise;
  let text = "";
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    let lastY = null, line = "";
    for (const item of tc.items) {
      const y = Math.round(item.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 2) { text += line.trim() + "\n"; line = ""; }
      line += item.str + " "; lastY = y;
    }
    text += line.trim() + `\n\n--- Page ${i} end ---\n\n`;
  }
  return text.trim();
}
export async function pdfToWord(file) {
  const text = await pdfToText(file);
  const paras = text.split("\n").filter((l) => l.trim() && !l.startsWith("--- Page"))
    .map((l) => new Paragraph({ children: [new TextRun(l)] }));
  const doc = new Document({ sections: [{ children: paras.length ? paras : [new Paragraph("")] }] });
  return Packer.toBlob(doc);
}
async function textToPdf(lines, title) {
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  let page = out.addPage([595, 842]); let y = 800;
  const clean = (s) => s.replace(/[^\x20-\x7E]/g, "?");
  if (title) { page.drawText(clean(title).slice(0, 80), { x: 50, y, size: 16, font: bold, color: rgb(0.05, 0.1, 0.3) }); y -= 30; }
  for (const raw of lines) {
    const words = clean(raw).split(" "); let line = "";
    const wrapped = [];
    for (const w of words) { if ((line + " " + w).length > 95) { wrapped.push(line); line = w; } else line = line ? line + " " + w : w; }
    wrapped.push(line);
    for (const l of wrapped) {
      if (y < 50) { page = out.addPage([595, 842]); y = 800; }
      page.drawText(l, { x: 50, y, size: 11, font, color: rgb(0.1, 0.1, 0.1) }); y -= 16;
    }
  }
  return new Blob([await out.save()], { type: "application/pdf" });
}
export async function wordToPdf(file) {
  const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  if (!value.trim()) throw new Error("DOCX mein text nahi mila.");
  return textToPdf(value.split("\n"), file.name.replace(/\.docx$/i, ""));
}
export async function excelToPdf(file) {
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const lines = [];
  for (const name of wb.SheetNames) {
    lines.push(`=== Sheet: ${name} ===`);
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: "" });
    for (const r of rows) lines.push(r.map((c) => String(c)).join("  |  "));
    lines.push("");
  }
  return textToPdf(lines, file.name.replace(/\.(xlsx|xls)$/i, ""));
}

// ---------- Image ----------
function loadImage(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img); img.onerror = () => rej(new Error("Image parhi nahi gayi."));
    img.src = URL.createObjectURL(file);
  });
}
async function canvasBlob(canvas, type, quality) {
  return new Promise((res) => canvas.toBlob(res, type, quality));
}
export async function imageConvert(file, format) {
  const img = await loadImage(file);
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext("2d");
  if (format === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.drawImage(img, 0, 0);
  return canvasBlob(c, format, 0.92);
}
export async function imageCompress(file, quality) {
  const img = await loadImage(file);
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0);
  return canvasBlob(c, "image/jpeg", quality);
}
// Plain-background removal: corners ka rang sample kar ke us jaisa rang transparent.
// Honest limitation: sirf saada (white/plain) background par best kaam karta hai.
export async function removeBackground(file, tolerance = 42) {
  const img = await loadImage(file);
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  const corners = [[0,0],[c.width-1,0],[0,c.height-1],[c.width-1,c.height-1]].map(([x,y]) => {
    const i = (y * c.width + x) * 4; return [px[i], px[i+1], px[i+2]];
  });
  const bg = [0,1,2].map((k) => corners.reduce((s, col) => s + col[k], 0) / 4);
  for (let i = 0; i < px.length; i += 4) {
    const d = Math.hypot(px[i]-bg[0], px[i+1]-bg[1], px[i+2]-bg[2]);
    if (d < tolerance) px[i+3] = 0;
    else if (d < tolerance * 1.8) px[i+3] = Math.round(255 * (d - tolerance) / (tolerance * 0.8));
  }
  ctx.putImageData(data, 0, 0);
  return canvasBlob(c, "image/png");
}

// ---------- Document ----------
export async function ocrFile(file, onProgress) {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, { logger: (m) => { if (m.status === "recognizing text" && onProgress) onProgress(Math.round(m.progress * 100)); } });
  try {
    if (file.name.toLowerCase().endsWith(".pdf")) {
      const doc = await pdfjs.getDocument({ data: await buf(file) }).promise;
      let all = "";
      for (let i = 1; i <= Math.min(doc.numPages, 10); i++) {
        const page = await doc.getPage(i);
        const vp = page.getViewport({ scale: 2 });
        const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
        await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
        const { data } = await worker.recognize(c);
        all += `--- Page ${i} ---\n${data.text}\n`;
      }
      return all.trim();
    }
    const { data } = await worker.recognize(file);
    return data.text.trim();
  } finally { await worker.terminate(); }
}
export async function extractAnyText(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (ext === "pdf") return pdfToText(file);
  if (ext === "docx") return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  if (ext === "txt" || ext === "md" || ext === "csv") return file.text();
  throw new Error("Sirf TXT, DOCX ya PDF supported hai.");
}
export async function translateText(text, from, to) {
  // Free MyMemory API (anonymous limit ~5000 chars/day per IP). Chunks mein bhejo.
  const chunks = [];
  let rest = text.trim();
  while (rest.length > 450) { let cut = rest.lastIndexOf(". ", 450); if (cut < 100) cut = 450; chunks.push(rest.slice(0, cut + 1)); rest = rest.slice(cut + 1); }
  if (rest) chunks.push(rest);
  const out = [];
  for (const ch of chunks.slice(0, 20)) {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(ch)}&langpair=${from}|${to}`;
    const r = await fetch(url);
    const j = await r.json();
    if (j.responseStatus !== 200 && !j.responseData?.translatedText) throw new Error("Translation service ne jawab nahi diya (free limit khatam ho sakti hai).");
    if (/MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID/.test(j.responseData.translatedText)) throw new Error("Free translation ki roz ki limit khatam ho gayi hai, kal dobara try karein.");
    out.push(j.responseData.translatedText);
  }
  return out.join(" ");
}
export function compareTexts(a, b) {
  const la = a.split("\n"), lb = b.split("\n");
  const setA = new Map(), setB = new Map();
  la.forEach((l) => setA.set(l, (setA.get(l) || 0) + 1));
  lb.forEach((l) => setB.set(l, (setB.get(l) || 0) + 1));
  const removed = [], added = [];
  for (const [l, n] of setA) { const d = n - (setB.get(l) || 0); for (let i = 0; i < d; i++) if (l.trim()) removed.push(l); }
  for (const [l, n] of setB) { const d = n - (setA.get(l) || 0); for (let i = 0; i < d; i++) if (l.trim()) added.push(l); }
  return { added, removed, linesA: la.length, linesB: lb.length };
}
const CATEGORIES = { Images: ["jpg","jpeg","png","gif","webp","svg","bmp"], Documents: ["pdf","docx","doc","txt","md","rtf"], Spreadsheets: ["xlsx","xls","csv"], Presentations: ["pptx","ppt"], Audio: ["mp3","wav","ogg","m4a"], Video: ["mp4","mov","mkv","avi","webm"], Archives: ["zip","rar","7z","tar","gz"], Code: ["js","ts","py","html","css","json","java","php"] };
export function categorize(name) {
  const ext = name.split(".").pop().toLowerCase();
  for (const [cat, exts] of Object.entries(CATEGORIES)) if (exts.includes(ext)) return cat;
  return "Other";
}
export async function organizeZip(files, prefix) {
  const zip = new JSZip(); const summary = {};
  files.forEach((f, i) => {
    const cat = categorize(f.name);
    summary[cat] = (summary[cat] || 0) + 1;
    const name = prefix ? `${prefix}-${String(i + 1).padStart(3, "0")}-${f.name}` : f.name;
    zip.file(`${cat}/${name}`, f);
  });
  return { blob: await zip.generateAsync({ type: "blob" }), summary };
}
export async function findDuplicates(files) {
  const byHash = new Map();
  for (const f of files) {
    const hashBuf = await crypto.subtle.digest("SHA-256", await f.arrayBuffer());
    const hash = [...new Uint8Array(hashBuf)].map((b) => b.toString(16).padStart(2, "0")).join("");
    if (!byHash.has(hash)) byHash.set(hash, []);
    byHash.get(hash).push(f);
  }
  return [...byHash.entries()].filter(([, fs]) => fs.length > 1)
    .map(([hash, fs]) => ({ hash: hash.slice(0, 12), files: fs, size: fs[0].size }));
}
