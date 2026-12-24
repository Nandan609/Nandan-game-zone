// Player accounts shared between devices. Names are case sensitive: "Ivan" and "ivan" are not the same login.
const fs = require("fs");
const path = require("path");

const DATA = process.env.DATA_DIR || path.join(__dirname, "../../data");
const FILE = path.join(DATA, "accounts.json");
const MAX_ACCOUNTS = 20000, MAX_BYTES = 300 * 1024;

let accounts = new Map(), dirty = false;
try { accounts = new Map(Object.entries(JSON.parse(fs.readFileSync(FILE, "utf8")))); }
catch (e) { if (fs.existsSync(FILE)) try { fs.copyFileSync(FILE, FILE + ".bad-" + Date.now()); } catch (x) { /* ignore */ } }

function flush() {
  if (!dirty) return;
  try {
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(FILE + ".tmp", JSON.stringify(Object.fromEntries(accounts))); fs.renameSync(FILE + ".tmp", FILE); dirty = false;
  } catch (e) { console.log("accounts not saved:", e.message); }
}
setInterval(flush, 2000).unref();
process.on("exit", flush);

// must match clean() in public/js/core/auth.js
const clean = n => String(n || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 18).trim();
const takenName = name => [...accounts.keys()].find(k => k.toLowerCase() === name.toLowerCase());
function cleanData(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  const out = {};
  for (const k of Object.keys(d).sort()) if (/^(gameZone|gz)/.test(k) && typeof d[k] === "string") out[k] = d[k];
  return JSON.stringify(out).length <= MAX_BYTES ? out : null;
}
const view = a => ({ name: a.name, data: a.data, rev: a.rev });
function create(name, data, rev) {
  if (accounts.size >= MAX_ACCOUNTS) return null;
  const a = { name, data, rev, at: Date.now() };
  accounts.set(name, a); dirty = true; return a;
}

function register(body) {
  const name = clean(body.name), data = cleanData(body.data || {});
  if (!name || !data) return [400, { error: "bad" }];
  const other = takenName(name);
  if (other) return [409, { error: "taken" }];
  const a = create(name, data, 1);
  return a ? [200, view(a)] : [503, { error: "full" }];
}
function login(body) {
  const a = accounts.get(clean(body.name));   // exact match, capitals included
  return a ? [200, view(a)] : [404, { error: "missing" }];
}
function sync(body) {
  const name = clean(body.name), data = cleanData(body.data), rev = Math.max(0, Math.floor(Number(body.rev) || 0));
  if (!name || !data) return [400, { error: "bad" }];
  let a = accounts.get(name);
  if (!a) {   // the server lost its disk, or an account made before this update: put it back
    if (takenName(name)) return [409, { error: "taken" }];
    a = create(name, data, Math.max(1, rev));
    return a ? [200, { rev: a.rev }] : [503, { error: "full" }];
  }
  const same = JSON.stringify(a.data) === JSON.stringify(data);
  if (same) return [200, { rev: a.rev }];
  if (rev < a.rev) return [200, { ...view(a), newer: true }];   // another device saved after this one last did
  a.data = data; a.rev = rev + 1; a.at = Date.now(); dirty = true;
  return [200, { rev: a.rev }];
}

const hits = new Map();
setInterval(() => hits.clear(), 60000).unref();
function limited(key, max) { const n = (hits.get(key) || 0) + 1; hits.set(key, n); return n > max; }

function mount(app, express) {
  const json = express.json({ limit: "400kb" });
  for (const [route, fn, max] of [["register", register, 20], ["login", login, 40], ["sync", sync, 600]]) {
    app.post("/api/account/" + route, json, (req, res) => {
      res.set("Cache-Control", "no-store");
      if (limited(route + req.ip, max)) return res.status(429).json({ error: "slow" });
      const [status, out] = fn(req.body || {});
      res.status(status).json(out);
    });
  }
}
module.exports = { mount, register, login, sync, flush };
