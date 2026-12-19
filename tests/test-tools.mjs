import { createRequire } from "node:module";
const require = createRequire(new URL("../frontend/package.json", import.meta.url));
const { PDFDocument, StandardFonts } = require("pdf-lib");
const mammoth = require("mammoth");
const XLSX = require("xlsx");
const JSZip = require("jszip");
const { Document, Packer, Paragraph } = require("docx");
let pass=0, fail=0;
const t=(name,cond)=>{ cond?pass++:fail++; console.log(cond?"PASS":"FAIL",name); };
async function makePdf(text){ const d=await PDFDocument.create(); const f=await d.embedFont(StandardFonts.Helvetica);
  for(let i=0;i<3;i++){ const p=d.addPage([595,842]); p.drawText(`${text} page ${i+1}`,{x:50,y:800,size:14,font:f}); } return d.save(); }
const a=await makePdf("Alpha"), b=await makePdf("Beta");
// merge
{ const out=await PDFDocument.create(); for(const bytes of [a,b]){ const s=await PDFDocument.load(bytes);
  (await out.copyPages(s,s.getPageIndices())).forEach(p=>out.addPage(p)); }
  t("pdf merge 6 pages", out.getPageCount()===6); }
// split ranges logic
{ const parse=(spec,total)=>{const s=new Set();for(const part of spec.split(",")){const m=part.match(/(\d+)-(\d+)/);
  if(m)for(let i=+m[1];i<=+m[2];i++)s.add(i);else s.add(+part);}return[...s].filter(p=>p>=1&&p<=total);};
  t("split ranges 1-2,3", JSON.stringify(parse("1-2,3",3))==="[1,2,3]"); }
// compress (object streams)
{ const s=await PDFDocument.load(a); const bytes=await s.save({useObjectStreams:true});
  t("pdf compress produces valid pdf", bytes.length>100 && (await PDFDocument.load(bytes)).getPageCount()===3); }
// pdf to text via pdfjs
{ const pdfjs=await import(new URL("../frontend/node_modules/pdfjs-dist/build/pdf.mjs", import.meta.url));
  const doc=await pdfjs.getDocument({data:a}).promise; const page=await doc.getPage(1);
  const tc=await page.getTextContent(); const text=tc.items.map(i=>i.str).join(" ");
  t("pdf to text extracts", text.includes("Alpha")); }
// pdf to word (docx generation)
{ const doc=new Document({sections:[{children:[new Paragraph("Hello FileMaster")]}]});
  const blob=await Packer.toBlob(doc); t("pdf-to-word docx blob", blob.size>1000);
  const {value}=await mammoth.extractRawText({buffer:Buffer.from(await blob.arrayBuffer())});
  t("word extract text (word-to-pdf input)", value.includes("Hello FileMaster")); }
// excel
{ const ws=XLSX.utils.aoa_to_sheet([["Name","Price"],["Pen",50]]); const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,"Sheet1"); const buf=XLSX.write(wb,{type:"array",bookType:"xlsx"});
  const wb2=XLSX.read(buf,{type:"array"}); const rows=XLSX.utils.sheet_to_json(wb2.Sheets.Sheet1,{header:1});
  t("excel read rows", rows[1][0]==="Pen" && rows[1][1]===50); }
// organizer zip + categorize
{ const zip=new JSZip(); zip.file("Images/a.jpg","x"); zip.file("Documents/b.pdf","y");
  const blob=await zip.generateAsync({type:"blob"}); const z2=await JSZip.loadAsync(await blob.arrayBuffer());
  t("organizer zip folders", !!z2.file("Images/a.jpg") && !!z2.file("Documents/b.pdf")); }
// duplicates hash
{ const h=async(s)=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))].map(x=>x.toString(16)).join("");
  t("duplicate hash equal/diff", (await h("same"))===(await h("same")) && (await h("same"))!==(await h("diff"))); }
// comparator
{ const A=new Set("a\nb\nc".split("\n")), B=new Set("a\nb\nd".split("\n"));
  t("comparator added/removed", [...B].filter(l=>!A.has(l)).join()==="d" && [...A].filter(l=>!B.has(l)).join()==="c"); }
// translator live free API
{ try{ const r=await fetch("https://api.mymemory.translated.net/get?q="+encodeURIComponent("Hello, how are you?")+"&langpair=en|ur");
  const j=await r.json(); console.log("translate sample:", j.responseData?.translatedText);
  t("translator MyMemory live", !!j.responseData?.translatedText); }catch(e){ t("translator MyMemory live", false); } }
console.log(`\nTOTAL: ${pass} pass, ${fail} fail`);
process.exit(fail?1:0);
