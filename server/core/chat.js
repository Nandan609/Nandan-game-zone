// Room chat
const { rooms, io, getRoom, getPlayerId, sendError } = require("./rooms");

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
    const now = Date.now();
    if (now - (socket.lastChatAt || 0) < 500) return sendError(socket, "Slow down a little.");
    const clean = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (!clean) return;
    socket.lastChatAt = now;
    const msg = { id: now.toString(36) + Math.random().toString(36).slice(2, 6), pid, name: player.name, text: clean, t: now };
    (room.chat ||= []).push(msg);
    if (room.chat.length > 80) room.chat.shift();
    io().to(room.code).emit("chat:msg", msg);
  });
}

module.exports = { register };
