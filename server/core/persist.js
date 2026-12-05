// Saves rooms to disk every few seconds so a restart does not wipe them. Running matches come back as lobbies.
const fs = require("fs");
const path = require("path");
const R = require("./rooms");
const FILE = path.join(process.env.DATA_DIR || path.join(__dirname, "../../data"), "rooms.json");
let last = "";

function snapshot() {
  return [...R.rooms.values()].filter(r => [...r.players.values()].some(p => !p.bot)).map(r => ({
    code: r.code, hostId: r.hostId, target: r.target, isPublic: r.isPublic, chat: (r.chat || []).slice(-40), at: Date.now(),
    players: [...r.players.values()].map(p => ({ id: p.id, name: p.name, bot: !!p.bot, muted: !!p.muted }))
  }));
}
function save() {
  try {
    const js = JSON.stringify(snapshot());
    if (js === last) return;
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE + ".tmp", js); fs.renameSync(FILE + ".tmp", FILE); last = js;
  } catch (e) { /* read-only disks are fine: persistence is best effort */ }
}
function load() {
  try {
    const arr = JSON.parse(fs.readFileSync(FILE, "utf8")), now = Date.now();
    for (const d of arr) {
      if (now - d.at > 6 * 3600e3 || R.rooms.has(d.code)) continue;
      const room = R.newRoom(d.hostId, d.target);
      room.code = d.code; room.isPublic = d.isPublic; room.chat = d.chat || []; room.restored = true;
      for (const p of d.players) room.players.set(p.id, { id: p.id, name: p.name, ready: false, connected: !!p.bot, socketId: null, bot: p.bot, muted: p.muted });
      R.rooms.set(d.code, room);
    }
  } catch (e) { /* no snapshot yet */ }
}
function start() {
  load();
  setInterval(save, 5000);
  const bye = () => { save(); process.exit(0); };
  process.on("SIGTERM", bye); process.on("SIGINT", bye);
}
module.exports = { start, save, load };
