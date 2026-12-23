// Community features without accounts: live stats, leaderboards, tournaments (series) and player reports.
const fs = require("fs");
const path = require("path");
const R = require("./rooms");
const mod = require("./moderation");

const DATA = process.env.DATA_DIR || path.join(__dirname, "../../data");
const LB_FILE = path.join(DATA, "leaderboard.json");
const REPORTS = path.join(DATA, "reports.jsonl");
const GAMES = ["cricket", "ludo", "car", "space", "tic", "uno", "rps", "candy", "quiz", "sudoku", "blocks"];

// ---------- leaderboard storage ----------
let lb = { players: {} };
try { lb = JSON.parse(fs.readFileSync(LB_FILE, "utf8")); if (!lb.players) lb = { players: {} }; } catch (e) { /* first run */ }
let dirty = false;
const dayKey = (t = Date.now()) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);   // India time
function weekKeys() { const out = []; for (let i = 0; i < 7; i++) out.push(dayKey(Date.now() - i * 864e5)); return out; }
function flush() {
  if (!dirty) return;
  try {
    const cut = dayKey(Date.now() - 45 * 864e5);
    for (const p of Object.values(lb.players)) for (const d of Object.keys(p.days || {})) if (d < cut) delete p.days[d];
    fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(LB_FILE + ".tmp", JSON.stringify(lb)); fs.renameSync(LB_FILE + ".tmp", LB_FILE); dirty = false;
  } catch (e) { /* read-only disk is fine */ }
}
setInterval(flush, 20000).unref();

function submit(socket, d) {
  if (!d || typeof d !== "object") return;
  const dev = String(d.device || "").replace(/[^a-z0-9-]/gi, "").slice(0, 40);
  if (dev.length < 8 || !GAMES.includes(d.game)) return;
  if (!mod.rateOk(socket, "lb", 6, 60000)) return;
  const gems = Math.max(0, Math.min(400, Math.round(Number(d.gems) || 0)));
  const now = Date.now(), p = lb.players[dev] || (lb.players[dev] = { name: "", avatar: "😀", all: { gems: 0, wins: 0, games: 0 }, days: {}, last: 0, games: {} });
  if (now - p.last < 3000) return;                                // one result at a time
  p.last = now;
  p.name = mod.censor(String(d.name || "Player")).replace(/[<>]/g, "").slice(0, 18) || "Player";
  p.avatar = R.AVATARS.includes(d.avatar) ? d.avatar : "😀";
  const won = d.won ? 1 : 0, day = p.days[dayKey()] || (p.days[dayKey()] = { gems: 0, wins: 0, games: 0 });
  for (const b of [p.all, day]) { b.gems += gems; b.wins += won; b.games += 1; }
  const g = p.games[d.game] || (p.games[d.game] = { gems: 0, wins: 0, games: 0 }); g.gems += gems; g.wins += won; g.games += 1;
  plays.push([now, d.game]); if (plays.length > 3000) plays.splice(0, 500);
  dirty = true;
}
function score(p, period, game) {
  if (game && game !== "all") { const g = p.games[game]; return g ? { gems: g.gems, wins: g.wins, games: g.games } : { gems: 0, wins: 0, games: 0 }; }
  if (period === "all") return p.all;
  const keys = period === "day" ? [dayKey()] : weekKeys(), t = { gems: 0, wins: 0, games: 0 };
  for (const k of keys) { const d = p.days[k]; if (d) { t.gems += d.gems; t.wins += d.wins; t.games += d.games; } }
  return t;
}
function board(period, game, device) {
  const rows = Object.entries(lb.players).map(([dev, p]) => ({ dev, name: p.name, avatar: p.avatar, ...score(p, period, game) })).filter(r => r.gems > 0 || r.wins > 0)
    .sort((a, b) => b.gems - a.gems || b.wins - a.wins);
  const me = rows.findIndex(r => r.dev === device);
  return { top: rows.slice(0, 20).map((r, i) => ({ rank: i + 1, name: r.name, avatar: r.avatar, gems: r.gems, wins: r.wins, games: r.games, me: r.dev === device })), me: me >= 0 ? { rank: me + 1, ...rows[me], dev: undefined } : null, total: rows.length };
}

// ---------- live stats ----------
const plays = [];   // [time, game] of recent finished games
function zoneStats(io) {
  const per = {}; let inRooms = 0;
  for (const r of R.rooms.values()) { const humans = [...r.players.values()].filter(p => !p.bot && p.connected).length; if (!humans) continue; inRooms += humans; const g = r.game || (r.target && r.target.game); if (g) per[g] = (per[g] || 0) + humans; }
  const cutoff = Date.now() - 24 * 3600e3, recent = {};
  for (const [t, g] of plays) if (t > cutoff) recent[g] = (recent[g] || 0) + 1;
  const heat = {}; for (const g of GAMES) heat[g] = (per[g] || 0) * 4 + (recent[g] || 0);
  const top = Object.entries(heat).sort((a, b) => b[1] - a[1])[0];
  const pod = board("day", "all", "").top[0] || null;
  return { online: io.engine ? io.engine.clientsCount : 0, inRooms, rooms: R.rooms.size, playing: per, trending: top && top[1] > 0 ? top[0] : null, pod: pod ? { name: pod.name, avatar: pod.avatar, gems: pod.gems } : null, at: Date.now() };
}

function mount(app, io) {
  app.get("/api/zone", (req, res) => { res.set("Cache-Control", "no-store"); res.json(zoneStats(io)); });
  app.get("/api/status", (req, res) => { res.set("Cache-Control", "no-store"); res.json({ ok: true, uptime: Math.round(process.uptime()) }); });
  setInterval(() => { try { io.emit("zone:stats", zoneStats(io)); } catch (e) { /* ignore */ } }, 8000).unref();
}

function register(socket) {
  socket.on("lb:submit", d => submit(socket, d));
  socket.on("lb:get", (d, cb) => {
    if (typeof cb !== "function") return;
    if (!mod.rateOk(socket, "lbget", 20, 30000)) return cb({ top: [], me: null, total: 0 });
    const period = ["day", "week", "all"].includes(d && d.period) ? d.period : "week";
    const game = GAMES.includes(d && d.game) ? d.game : "all";
    cb(board(period, game, String((d && d.device) || "")));
  });

  // ---- tournament (series): the host sets the number of rounds, the host's browser reports each round's points ----
  socket.on("series:set", d => {
    const room = R.getRoom(socket); if (!room || room.hostId !== R.getPlayerId(socket)) return;
    const rounds = [0, 3, 5, 7].includes(d && d.rounds) ? d.rounds : 0;
    room.series = rounds ? { rounds, played: 0, pts: {}, names: {}, keys: [], champion: null, startedAt: Date.now() } : null;
    R.emitRoom(room);
  });
  socket.on("series:result", d => {
    const room = R.getRoom(socket); if (!room || !room.series || room.hostId !== R.getPlayerId(socket)) return;
    const s = room.series, key = String((d && d.key) || "").slice(0, 120);
    if (!key || s.keys.includes(key) || s.champion) return;
    s.keys.push(key); if (s.keys.length > 30) s.keys.shift();
    const pts = (d && d.pts) || {};
    for (const [id, v] of Object.entries(pts)) { const p = room.players.get(id); if (!p) continue; s.pts[id] = (s.pts[id] || 0) + Math.max(0, Math.min(10, Math.round(Number(v) || 0))); s.names[id] = p.name; }
    s.played++;
    if (s.played >= s.rounds) {
      const sorted = Object.entries(s.pts).sort((a, b) => b[1] - a[1]);
      s.champion = sorted.length ? { id: sorted[0][0], name: s.names[sorted[0][0]], pts: sorted[0][1] } : null;
    }
    R.emitRoom(room);
  });

  // ---- report a player ----
  socket.on("report:player", d => {
    if (!mod.rateOk(socket, "rp", 4, 60000)) return R.sendError(socket, "Please wait before sending another report.");
    const room = R.getRoom(socket), rec = { at: new Date().toISOString(), kind: "player", room: room ? room.code : "", target: String((d && d.id) || "").slice(0, 40), name: mod.censor(String((d && d.name) || "")).slice(0, 30), why: mod.censor(String((d && d.why) || "")).slice(0, 200), by: String(R.getPlayerId(socket) || "").slice(0, 40) };
    try { fs.mkdirSync(DATA, { recursive: true }); fs.appendFileSync(REPORTS, JSON.stringify(rec) + "\n"); } catch (e) { console.log("report:", rec); }
  });
}

module.exports = { mount, register, board, zoneStats };
