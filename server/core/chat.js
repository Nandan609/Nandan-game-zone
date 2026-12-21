// Room chat
const { rooms, io, getRoom, getPlayerId, sendError } = require("./rooms");
const mod = require("./moderation");

function register(socket) {
  socket.on("chat:sync", cb => {
    const room = getRoom(socket);
    if (typeof cb === "function") cb(room ? (room.chat || []) : []);
  });

  socket.on("chat:send", text => {
    const room = getRoom(socket);
    const pid = getPlayerId(socket);
    if (!room || !pid) return;
    const player = room.players.get(pid);
    if (!player) return;
    if (player.muted) return sendError(socket, "The host muted your chat.");
    const now = Date.now();
    if (now - (socket.lastChatAt || 0) < 500) return sendError(socket, "Slow down a little.");
    const clean = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (!mod.rateOk(socket, "chat", 8, 10000)) return sendError(socket, "You are sending messages too fast.");
    if (!clean) return;
    socket.lastChatAt = now;
    const msg = { id: now.toString(36) + Math.random().toString(36).slice(2, 6), pid, name: player.name, text: mod.censor(clean), t: now };
    (room.chat ||= []).push(msg);
    if (room.chat.length > 80) room.chat.shift();
    io().to(room.code).emit("chat:msg", msg);
  });
}

const fs = require("fs"), path = require("path");
const REPORTS = path.join(process.env.DATA_DIR || path.join(__dirname, "../../data"), "reports.jsonl");
function registerReports(socket) {
  socket.on("report:send", d => {
    if (!mod.rateOk(socket, "report", 3, 60000)) return sendError(socket, "Please wait before sending another report.");
    const rec = { at: new Date().toISOString(), text: mod.censor(String((d && d.text) || "")).slice(0, 800), room: String((d && d.room) || "").slice(0, 8), game: String((d && d.game) || "").slice(0, 12), ua: String((d && d.ua) || "").slice(0, 120) };
    if (!rec.text.trim()) return;
    try { fs.mkdirSync(path.dirname(REPORTS), { recursive: true }); fs.appendFileSync(REPORTS, JSON.stringify(rec) + "\n"); } catch (e) { console.log("report:", rec); }
  });
}
// Voice chat signalling: the server only relays WebRTC handshakes between players of the same room.
function registerVoice(socket) {
  socket.on("voice:join", () => {
    const room = getRoom(socket), pid = getPlayerId(socket);
    if (!room || !room.players.has(pid)) return;
    (room.voice ||= new Set()).add(pid);
    for (const id of room.voice) { if (id === pid) continue; const p = room.players.get(id); if (p && p.socketId) io().to(p.socketId).emit("voice:peer", { id: pid }); }
    socket.emit("voice:roster", { ids: [...room.voice].filter(i => i !== pid) });
  });
  socket.on("voice:leave", () => {
    const room = getRoom(socket), pid = getPlayerId(socket);
    if (!room || !room.voice) return;
    room.voice.delete(pid);
    io().to(room.code).emit("voice:gone", { id: pid });
  });
  socket.on("voice:signal", ({ to, data } = {}) => {
    const room = getRoom(socket), pid = getPlayerId(socket);
    if (!room || !room.voice || !room.voice.has(pid) || !mod.rateOk(socket, "voice", 200, 10000)) return;
    const t = room.players.get(String(to));
    if (t && t.socketId && room.voice.has(t.id)) io().to(t.socketId).emit("voice:signal", { from: pid, data });
  });
}
const REACTIONS = ["👍","😂","😮","😡","🔥","👏","🎉","😭","❤️","🤯","GG","😎","🥳","🤩","🙌","💃","🏏","🏆","💥","🎯","🌶️","😈","💀","🥵"];
function registerReactions(socket) {
  socket.on("room:react", emoji => {
    const room = getRoom(socket), pid = getPlayerId(socket);
    const p = room && room.players.get(pid);
    if (!p || !REACTIONS.includes(emoji) || p.muted) return;
    if (!mod.rateOk(socket, "react", 6, 5000)) return;
    io().to(room.code).emit("room:react", { pid, name: p.name, emoji });
  });
}
module.exports = { register(socket) { register(socket); registerReactions(socket); registerReports(socket); registerVoice(socket); } };
