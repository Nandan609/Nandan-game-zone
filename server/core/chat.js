// Room chat
const { rooms, io, getRoom, getPlayerId, sendError } = require("./rooms");

function register(socket) {
  socket.on("chat:sync", cb => {
    const room = getRoom(socket);
    if (typeof cb === "function") cb(room ? (room.chat || []) : []);
  });

  socket.on("chat:mute", value => {
    const room = getRoom(socket);
    if (!room || room.hostId !== getPlayerId(socket)) return sendError(socket, "Only the host can mute chat.");
    room.meta ||= {};
    room.meta.chatMuted = !!value;
    io().to(room.code).emit("chat:moderation", { muted: room.meta.chatMuted });
  });

  socket.on("chat:send", text => {
    const room = getRoom(socket);
    const pid = getPlayerId(socket);
    if (!room || !pid) return;
    const player = room.players.get(pid);
    if (!player) return;
    if (room.meta && room.meta.chatMuted && room.hostId !== pid) return sendError(socket, "The host has muted room chat.");
    const now = Date.now();
    if (now - (socket.lastChatAt || 0) < 500) return sendError(socket, "Slow down a little.");
    const clean = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 300).replace(/\b(fuck|shit|bitch|asshole|bastard|cunt|nigger|faggot)\b/ig, "•••");
    if (!clean) return;
    socket.lastChatAt = now;
    const msg = { id: now.toString(36) + Math.random().toString(36).slice(2, 6), pid, name: player.name, text: clean, t: now };
    (room.chat ||= []).push(msg);
    if (room.chat.length > 80) room.chat.shift();
    io().to(room.code).emit("chat:msg", msg);
  });
}

module.exports = { register };
