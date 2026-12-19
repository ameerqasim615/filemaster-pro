// FileMaster Pro API — Cloudflare Worker + D1 (fm_ prefixed tables in shared DB)
// Auth: PBKDF2-SHA256 hashed passwords, HMAC JWT. Tools run client-side;
// this API only stores accounts + processing history metadata (no files).
const enc = new TextEncoder();
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function hashPassword(password, saltHex) {
  const salt = saltHex ? Uint8Array.from(saltHex.match(/../g).map((h) => parseInt(h, 16)))
    : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  return { hash: hex(bits), salt: hex(salt) };
}
async function signJwt(payload, secret) {
  const head = b64url(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}
async function verifyJwt(token, secret) {
  const [head, body, sig] = (token || "").split(".");
  if (!head || !body || !sig) return null;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("HMAC", key, fromB64url(sig), enc.encode(`${head}.${body}`));
  if (!ok) return null;
  const payload = JSON.parse(new TextDecoder().decode(fromB64url(body)));
  if (payload.exp < Math.floor(Date.now() / 1000)) return null;
  return payload;
}

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization" };
const json = (data, status = 200) => new Response(JSON.stringify(data),
  { status, headers: { "Content-Type": "application/json", ...cors } });

let tablesReady=false;
async function ensureTables(db) {
  if (tablesReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS fm_users (id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, salt TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS fm_processing_jobs (id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES fm_users(id), tool TEXT NOT NULL, file_name TEXT,
      status TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS fm_file_metadata (id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER REFERENCES fm_processing_jobs(id), file_name TEXT, file_size INTEGER, mime_type TEXT)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS fm_user_activity (id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER, action TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')))`),
  ]);
  tablesReady = true;
}
const rate = new Map();
function rateLimited(ip) {
  const now = Date.now(); const hits = (rate.get(ip) || []).filter((t) => now - t < 60000);
  hits.push(now); rate.set(ip, hits); return hits.length > 60;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (rateLimited(request.headers.get("cf-connecting-ip") || "local")) return json({ error: "Bohat zyada requests, thodi dair rukain." }, 429);
    if (!env.JWT_SECRET) return json({ error: "Server misconfigured" }, 500);
    try {
      await ensureTables(env.DB);
      if (url.pathname === "/api/health") return json({ ok: true, service: "filemaster-api" });

      if (url.pathname === "/api/auth/register" && request.method === "POST") {
        const { name, email, password } = await request.json();
        if (!name?.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || "") || (password || "").length < 6)
          return json({ error: "Naam, sahi email aur kam az kam 6 characters ka password dein." }, 400);
        const exists = await env.DB.prepare("SELECT id FROM fm_users WHERE email=?").bind(email.toLowerCase()).first();
        if (exists) return json({ error: "Yeh email pehle se registered hai. Login karein." }, 409);
        const { hash, salt } = await hashPassword(password);
        const res = await env.DB.prepare("INSERT INTO fm_users (name,email,password_hash,salt) VALUES (?,?,?,?)")
          .bind(name.trim(), email.toLowerCase(), hash, salt).run();
        const user = { id: res.meta.last_row_id, name: name.trim(), email: email.toLowerCase() };
        await env.DB.prepare("INSERT INTO fm_user_activity (user_id,action) VALUES (?,?)").bind(user.id, "register").run();
        const token = await signJwt({ sub: user.id, email: user.email, exp: Math.floor(Date.now()/1000) + 7*86400 }, env.JWT_SECRET);
        return json({ token, user }, 201);
      }
      if (url.pathname === "/api/auth/login" && request.method === "POST") {
        const { email, password } = await request.json();
        const row = await env.DB.prepare("SELECT * FROM fm_users WHERE email=?").bind((email || "").toLowerCase()).first();
        if (!row) return json({ error: "Email ya password ghalat hai." }, 401);
        const { hash } = await hashPassword(password || "", row.salt);
        if (hash !== row.password_hash) return json({ error: "Email ya password ghalat hai." }, 401);
        const user = { id: row.id, name: row.name, email: row.email };
        const token = await signJwt({ sub: user.id, email: user.email, exp: Math.floor(Date.now()/1000) + 7*86400 }, env.JWT_SECRET);
        return json({ token, user });
      }
      const authz = request.headers.get("Authorization") || "";
      const payload = await verifyJwt(authz.replace("Bearer ", ""), env.JWT_SECRET);
      if (url.pathname === "/api/history" && request.method === "GET") {
        if (!payload) return json({ error: "Login zaroori hai." }, 401);
        const { results } = await env.DB.prepare(
          "SELECT id, tool, file_name, status, created_at FROM fm_processing_jobs WHERE user_id=? ORDER BY id DESC LIMIT 100")
          .bind(payload.sub).all();
        return json({ history: results });
      }
      if (url.pathname === "/api/history" && request.method === "POST") {
        if (!payload) return json({ error: "Login zaroori hai." }, 401);
        const { tool, file_name, status } = await request.json();
        if (!tool) return json({ error: "Tool name zaroori hai." }, 400);
        await env.DB.prepare("INSERT INTO fm_processing_jobs (user_id,tool,file_name,status) VALUES (?,?,?,?)")
          .bind(payload.sub, String(tool).slice(0, 80), String(file_name || "").slice(0, 200), status === "failed" ? "failed" : "success").run();
        return json({ ok: true }, 201);
      }
      if (url.pathname === "/api/profile" && request.method === "GET") {
        if (!payload) return json({ error: "Login zaroori hai." }, 401);
        const row = await env.DB.prepare("SELECT id,name,email,created_at FROM fm_users WHERE id=?").bind(payload.sub).first();
        return json({ user: row });
      }
      return json({ error: "Not found" }, 404);
    } catch (e) {
      return json({ error: "Server error: " + e.message }, 500);
    }
  },
};
