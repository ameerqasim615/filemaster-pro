import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
function execute(code) {
  const out = execFileSync("/opt/hatch/bin/cloudflare", ["execute", "--arguments-json", JSON.stringify({ code })],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const text = JSON.parse(out).content?.[0]?.text ?? "";
  try { return JSON.parse(text); } catch { return text; }
}
const workerCode = readFileSync(new URL("../worker/src/index.js", import.meta.url), "utf8");
const jwtSecret = randomBytes(48).toString("base64url");
const db = execute(`async () => {
  const accounts = await cloudflare.request({ method: "GET", path: "/accounts" });
  const accountId = accounts.result[0].id;
  const list = await cloudflare.request({ method: "GET", path: \`/accounts/\${accountId}/d1/database\` });
  const database = list.result.find((d) => d.name === "portfolio10-db");
  if (!database) throw new Error("portfolio10-db not found");
  return { accountId, databaseId: database.uuid };
}`);
console.log("d1:", JSON.stringify(db));
const worker = execute(`async () => {
  const metadata = { main_module: "index.js", compatibility_date: "2024-12-01",
    bindings: [ { type: "d1", name: "DB", id: ${JSON.stringify(db.databaseId)} },
      { type: "secret_text", name: "JWT_SECRET", text: ${JSON.stringify(jwtSecret)} } ] };
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append("index.js", new Blob([${JSON.stringify(workerCode)}], { type: "application/javascript+module" }), "index.js");
  const res = await cloudflare.request({ method: "PUT", path: \`/accounts/${db.accountId}/workers/scripts/filemaster-api\`, body: form });
  const sub = await cloudflare.request({ method: "POST", path: \`/accounts/${db.accountId}/workers/scripts/filemaster-api/subdomain\`, body: { enabled: true } });
  const accountSub = await cloudflare.request({ method: "GET", path: \`/accounts/${db.accountId}/workers/subdomain\` });
  return { script: res.result.id, subdomainEnabled: sub.result.enabled, accountSubdomain: accountSub.result.subdomain };
}`);
console.log("worker:", JSON.stringify(worker));
console.log(`API URL: https://filemaster-api.${worker.accountSubdomain}.workers.dev`);
