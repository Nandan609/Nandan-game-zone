// Health check and a small private dashboard (/admin?key=ADMIN_KEY). Disabled until ADMIN_KEY is set.
const R = require("./rooms");
const stats = { started: {}, errors: 0, since: Date.now(), connections: 0 };

function count(game) { stats.started[game] = (stats.started[game] || 0) + 1; }
function error() { stats.errors++; }
function connection() { stats.connections++; }

function recentReports() {
  try { const f = require("path").join(process.env.DATA_DIR || require("path").join(__dirname, "../../data"), "reports.jsonl"); return require("fs").readFileSync(f, "utf8").trim().split("\n").slice(-10).join("\n") || "None"; } catch (e) { return "None"; }
}
function mount(app) {
  app.get("/health", (req, res) => res.json({ ok: true, rooms: R.rooms.size, uptime: Math.floor(process.uptime()) }));
  app.get("/admin", (req, res) => {
    const key = process.env.ADMIN_KEY;
    if (!key || req.query.key !== key) return res.status(404).send("Not found");
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const rows = [...R.rooms.values()].map(r => `<tr><td>${r.code}</td><td>${esc(r.game || (r.target.game ? r.target.game + " (lobby)" : "no game yet"))}</td><td>${r.players.size}/${r.target.size}</td><td>${r.phase}</td></tr>`).join("");
    const pop = Object.entries(stats.started).sort((a, b) => b[1] - a[1]).map(([g, n]) => `<li>${esc(g)}: ${n}</li>`).join("") || "<li>No matches yet</li>";
    res.send(`<!doctype html><meta name=viewport content="width=device-width"><title>Admin</title><body style="font-family:system-ui;padding:16px;background:#0b1020;color:#eef"><h1>Game Zone admin</h1><p>Rooms online: <b>${R.rooms.size}</b> · Connections since start: ${stats.connections} · Errors: ${stats.errors} · Uptime ${Math.floor(process.uptime() / 60)} min</p><h3>Popular games</h3><ul>${pop}</ul><h3>Latest problem reports</h3><pre style="white-space:pre-wrap">${esc(recentReports())}</pre><h3>Rooms</h3><table border=1 cellpadding=6><tr><th>Code</th><th>Game</th><th>Players</th><th>Phase</th></tr>${rows}</table>`);
  });
}
module.exports = { mount, count, error, connection, stats };
