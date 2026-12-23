// TFI quiz (solo). Answers stay on the server; every event replies through its ack.
const fs = require("fs"), path = require("path");
const { BANK, CATS } = require("../data/tfi-bank");
const FILE = path.join(process.env.DATA_DIR || path.join(__dirname, "../../data"), "tfi-daily.json");
const LIMIT = 15000, SPEED = 90000, LIVES = 3;
let played = {}; try { played = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) {}
const rng = s => () => (s = (s * 48271) % 2147483647) / 2147483647;
const shuffle = (a, r = Math.random) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10); // IST
const daily = date => shuffle(BANK, rng([...date].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1)).slice(0, 10);

function register(socket, ctx) {
  let g = null;
  const next = () => {
    let k = 0;
    if (g.mode === "endless") { const level = 1 + Math.min(2, Math.floor(g.right / 5)); k = g.pool.findIndex(x => x.d >= level); if (k < 0) k = 0; }
    const item = g.pool.splice(k, 1)[0];
    g.cur = item; g.opts = shuffle(item.a); g.at = Date.now();
    return { text: item.q, options: g.opts, cat: CATS[item.cat], d: item.d, n: g.total + 1, of: g.of,
      limit: g.mode === "speed" ? Math.max(0, g.end - g.at) : LIMIT, score: g.score, lives: g.mode === "endless" ? LIVES - g.wrong : null };
  };
  socket.on("tfi:start", (d, cb) => {
    if (typeof cb !== "function") return;
    const mode = ["classic", "speed", "endless", "daily"].includes(d && d.mode) ? d.mode : "classic";
    let pool;
    if (mode === "daily") {
      const date = today(), who = String(ctx.getPlayerId(socket) || "");
      if (!who) return cb({ error: "Join a room first." });
      if ((played[date] || []).includes(who)) return cb({ error: "You have already played today's challenge. Come back tomorrow." });
      played = { [date]: [...(played[date] || []), who] };
      try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(played)); } catch (e) {}
      pool = daily(date);
    } else {
      pool = shuffle(BANK.filter(x => (!CATS[d.cat] || x.cat === d.cat) && (mode === "endless" || !+d.level || x.d === +d.level)));
    }
    const of = mode === "classic" || mode === "daily" ? Math.min(10, pool.length) : null;
    g = { mode, pool, of, score: 0, right: 0, wrong: 0, total: 0, started: Date.now(), end: Date.now() + SPEED, by: {} };
    cb({ question: next() });
  });
  socket.on("tfi:answer", (d, cb) => {
    if (typeof cb !== "function" || !g || !g.cur) return;
    const now = Date.now(), took = now - g.at, item = g.cur; g.cur = null;
    const late = g.mode === "speed" ? now > g.end + 500 : took > LIMIT + 500;
    const ok = !late && g.opts[d && d.i] === item.a[0];
    let gain = 0;
    if (ok) {
      const bonus = g.mode === "speed" ? (took < 5000 ? 50 : 0) : Math.round(item.d * 25 * Math.max(0, 1 - took / LIMIT));
      gain = 50 + item.d * 50 + bonus; g.right++;
    } else g.wrong++;
    g.score += gain; g.total++;
    const c = g.by[CATS[item.cat]] || (g.by[CATS[item.cat]] = [0, 0]); c[0] += ok ? 1 : 0; c[1]++;
    const over = !g.pool.length || (g.of && g.total >= g.of) || (g.mode === "endless" && g.wrong >= LIVES) || (g.mode === "speed" && now >= g.end);
    const res = { ok, gain, correct: g.opts.indexOf(item.a[0]) };
    if (over) { res.result = { mode: g.mode, score: g.score, right: g.right, wrong: g.wrong, total: g.total, accuracy: Math.round(100 * g.right / g.total), seconds: Math.round((now - g.started) / 1000), by: g.by }; g = null; }
    else res.question = next();
    cb(res);
  });
}
module.exports = { register, daily };
