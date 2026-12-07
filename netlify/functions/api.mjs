// La Fresca – IVECO jídelní lístek: API (Netlify Functions v2 + Netlify Blobs).
// Public: GET  /api/data                 – all saved weeks + shared settings
// Admin:  POST /api/admin/login          – password -> session cookie
//         POST /api/admin/logout
//         GET  /api/admin/me             – {admin: true|false}
//         PUT  /api/admin/tyden          – save one week (body = week, key = its Monday "od")
//         DELETE /api/admin/tyden?od=…   – remove one saved week
//         PUT  /api/admin/nastaveni      – save lines, prices and texts
import { getStore } from "@netlify/blobs";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import SEED from "./seed.json" with { type: "json" };

export const config = { path: "/api/*" };

const SESSION_HOURS = 12;
const MAX_BODY = 200 * 1024;

const tydny = () => getStore({ name: "tydny", consistency: "strong" });
const meta = () => getStore({ name: "meta", consistency: "strong" });

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });

const env = (k) => (globalThis.Netlify?.env?.get(k) ?? process.env[k] ?? "").trim();

/* ---------- session ---------- */
function secret() {
  const pw = env("ADMIN_PASSWORD");
  if (!pw) return null;
  return env("SESSION_SECRET") || createHash("sha256").update("lf-iveco|" + pw).digest("hex");
}
const b64 = (s) => Buffer.from(s).toString("base64url");
function sign(payload) {
  const body = b64(JSON.stringify(payload));
  return body + "." + createHmac("sha256", secret()).update(body).digest("base64url");
}
function verify(token) {
  const key = secret();
  if (!key || !token || !token.includes(".")) return false;
  const [body, sig] = token.split(".");
  const good = createHmac("sha256", key).update(body).digest("base64url");
  if (!sig || sig.length !== good.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return false;
  try { return JSON.parse(Buffer.from(body, "base64url").toString()).exp > Date.now(); } catch { return false; }
}
const cookieOf = (req) => (req.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith("lf_iveco="))?.slice(9);
const cookie = (val, maxAge) => `lf_iveco=${val}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
function samePw(a, b) {
  const x = createHash("sha256").update(a).digest(), y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}

/* ---------- login throttling: 8 wrong passwords in 15 min locks login for 15 min ---------- */
async function loginBlocked() {
  const s = (await meta().get("login", { type: "json" })) || { fails: [] };
  return s.fails.filter((t) => t > Date.now() - 15 * 60e3).length >= 8;
}
async function noteFail() {
  const m = meta();
  const s = (await m.get("login", { type: "json" })) || { fails: [] };
  s.fails = [...s.fails.filter((t) => t > Date.now() - 15 * 60e3), Date.now()];
  await m.setJSON("login", s);
}

/* ---------- data ---------- */
const OD = /^\d{4}-\d{2}-\d{2}$/;

// first run: copy the weeks saved in the Claude version, once
async function ensureSeed() {
  const m = meta();
  if (await m.get("seeded")) return;
  const st = tydny();
  for (const w of SEED) if (OD.test(w.od) && !(await st.get(w.od))) await st.setJSON(w.od, w);
  await m.set("seeded", new Date().toISOString());
}

async function allWeeks() {
  const st = tydny();
  const out = [];
  for await (const page of st.list({ paginate: true })) {
    for (const b of page.blobs) {
      const w = await st.get(b.key, { type: "json" });
      if (w) out.push(w);
    }
  }
  return out.sort((a, b) => a.od.localeCompare(b.od));
}

async function readBody(req) {
  const t = await req.text();
  if (t.length > MAX_BODY) throw Object.assign(new Error("Data jsou moc velká."), { status: 413 });
  try { return JSON.parse(t); } catch { throw Object.assign(new Error("Neplatná data."), { status: 400 }); }
}

function cleanWeek(w) {
  if (!w || typeof w !== "object" || !OD.test(String(w.od))) return null;
  if (!w.c || typeof w.c !== "object" || !Array.isArray(w.z)) return null;
  return { od: w.od, c: w.c, z: w.z.slice(0, 5), zdroj: w.zdroj ?? null, upraveno: new Date().toISOString() };
}

export default async (req) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "");
  const m = req.method;

  try {
    if (path === "/api/data" && m === "GET") {
      await ensureSeed();
      return json({ tydny: await allWeeks(), nastaveni: await meta().get("nastaveni", { type: "json" }) });
    }

    if (!path.startsWith("/api/admin/")) return json({ error: "Nenalezeno." }, 404);
    if (path === "/api/admin/me" && m === "GET") return json({ admin: verify(cookieOf(req)) });
    if (!secret()) return json({ error: "Úpravy nejsou nastavené: chybí proměnná ADMIN_PASSWORD." }, 503);

    if (path === "/api/admin/login" && m === "POST") {
      if (await loginBlocked()) return json({ error: "Příliš mnoho pokusů. Zkuste to znovu za 15 minut." }, 429);
      const body = await readBody(req).catch(() => ({}));
      if (!samePw(String(body.heslo || ""), env("ADMIN_PASSWORD"))) {
        await noteFail();
        await new Promise((r) => setTimeout(r, 700));
        return json({ error: "Nesprávné heslo." }, 401);
      }
      const token = sign({ exp: Date.now() + SESSION_HOURS * 3600e3 });
      return json({ ok: true }, 200, { "Set-Cookie": cookie(token, SESSION_HOURS * 3600) });
    }
    if (path === "/api/admin/logout" && m === "POST") return json({ ok: true }, 200, { "Set-Cookie": cookie("", 0) });

    if (!verify(cookieOf(req))) return json({ error: "Nejste přihlášená." }, 401);

    if (path === "/api/admin/tyden" && m === "PUT") {
      const w = cleanWeek(await readBody(req));
      if (!w) return json({ error: "Týden nemá správný tvar." }, 400);
      await tydny().setJSON(w.od, w);
      return json({ ok: true, od: w.od });
    }
    if (path === "/api/admin/tyden" && m === "DELETE") {
      const od = url.searchParams.get("od") || "";
      if (!OD.test(od)) return json({ error: "Chybí datum týdne." }, 400);
      await tydny().delete(od);
      return json({ ok: true });
    }
    if (path === "/api/admin/nastaveni" && m === "PUT") {
      const s = await readBody(req);
      if (!s || typeof s !== "object" || !Array.isArray(s.lines)) return json({ error: "Nastavení nemá správný tvar." }, 400);
      s.upraveno = new Date().toISOString();
      await meta().setJSON("nastaveni", s);
      return json({ ok: true });
    }
    return json({ error: "Nenalezeno." }, 404);
  } catch (err) {
    return json({ error: err.message || "Chyba serveru." }, err.status || 500);
  }
};
