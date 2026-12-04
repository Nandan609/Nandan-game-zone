// Room lifecycle: create / join / resume / ready / start / change game / late-join approval / leave.
const R = require("./rooms");
const { GAMES } = require("../games");
const {
  rooms, validTarget, minStartFor, emitRoom, sendError, getRoom, getPlayerId,
  cleanName, resetRoomGame, attachPlayer, newRoom, publicRoom, hostSocketId
} = R;

const io = () => R.io();
const gameName = id => ({ rps: "Rock Paper Scissors", tic: "Tic Tac Toe", space: "Space Shooter", car: "Car Racing", ludo: "Ludo", cricket: "Cricket" }[id] || id);

function cleanDisplayName(value) {
  const blocked = /\b(fuck|shit|bitch|asshole|bastard|cunt|nigger|faggot)\b/ig;
  return cleanName(value).replace(blocked, "•••");
}
function allowRoomAction(socket, action) {
  const now = Date.now(), key = action === "create" ? "roomCreates" : "roomJoins";
  const recent = (socket.data[key] || []).filter(t => now - t < 60000);
  const limit = action === "create" ? 4 : 12;
  if (recent.length >= limit) return false;
  recent.push(now); socket.data[key] = recent; return true;
}
function joinPlayer(socket, room, playerId, name, profile = {}) {
  const avatars = new Set(["🚀","🦊","🐼","🐯","🐸","👾","🐱","🐲"]);
  const colors = new Set(["#5b7cff","#e0475b","#12a36b","#f59e0b","#8a5cff","#0ea5a4"]);
  const player = { id: playerId, name, avatar: avatars.has(profile.avatar) ? profile.avatar : "🚀", color: colors.has(profile.color) ? profile.color : "#5b7cff", ready: false, connected: true, socketId: socket.id };
  room.players.set(playerId, player);
  attachPlayer(socket, room, player);
  socket.emit("room:joined", publicRoom(room, playerId));
  emitRoom(room);
  announceIfFull(room);
}

function announceIfFull(room) {
  if (!room.game && room.phase === "lobby" && room.players.size === room.target.size) {
    io().to(room.code).emit("room:full", { game: room.target.game, size: room.target.size });
  }
}

function cancelInvite(room, message) {
  if (room.phase !== "invite") return;
  room.phase = "lobby";
  room.invite = null;
  io().to(room.code).emit("game:invite-cancelled", { message });
  emitRoom(room);
}

function startMatch(room) {
  room.invite = null;
  room.meta = {};                 // per-match extras (e.g. UNO scoreboard)
  room.phase = "playing";
  room.game = room.target.game;
  resetRoomGame(room);
  emitRoom(room);
}

// Late joiners waiting at the door become ordinary lobby members once the match is over.
function flushPending(room) {
  for (const p of [...room.pending.values()]) {
    room.pending.delete(p.id);
    const sock = io().sockets.sockets.get(p.socketId);
    if (!sock || room.players.size >= room.target.size) {
      if (sock) { sock.emit("join:denied", { message: "The match ended and the room is full." }); sock.data.pendingCode = null; }
      continue;
    }
    sock.data.pendingCode = null;
    const player = { id: p.id, name: p.name, avatar: p.avatar || "🚀", color: p.color || "#5b7cff", ready: false, connected: true, socketId: sock.id };
    room.players.set(p.id, player);
    attachPlayer(sock, room, player);
    sock.emit("room:joined", publicRoom(room, p.id));
  }
}

function endMatch(room, message) {
  room.game = null;
  room.state = null;
  room.phase = "lobby";
  room.invite = null;
  for (const p of room.players.values()) p.ready = false;
  flushPending(room);
  io().to(room.code).emit("game:ended", { message });
  emitRoom(room);
  announceIfFull(room);
}

function removePlayer(room, playerId) {
  const player = room.players.get(playerId);
  if (!player) return;
  const name = player.name;
  const wasPlaying = !!room.game;
  const wasInvite = room.phase === "invite";

  room.players.delete(playerId);

  if (!room.players.size) {
    for (const p of room.pending.values()) {
      const sock = io().sockets.sockets.get(p.socketId);
      if (sock) { sock.emit("join:denied", { message: "The room was closed." }); sock.data.pendingCode = null; }
    }
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === playerId) room.hostId = room.players.keys().next().value;
  for (const p of room.players.values()) p.ready = false;

  if (wasPlaying) {
    const g = GAMES[room.game];
    // 3+ players: the match goes on without the player who left (as long as 2 remain and the game supports it).
    if (g && g.removePlayer && room.players.size >= 2) {
      const res = g.removePlayer(room, playerId, name);
      if (res && res.end) return endMatch(room, res.end);
      io().to(room.code).emit("room:notice", { message: name + " left. The match continues with " + room.players.size + " players." });
      return emitRoom(room);
    }
    const message = room.players.size === 1
      ? name + " left the game. You win by walkover!"
      : name + " left the game, so the match ended.";
    endMatch(room, message);
    return;
  }
  if (wasInvite) {
    room.phase = "lobby";
    room.invite = null;
    io().to(room.code).emit("game:invite-cancelled", { message: name + " left the room." });
  } else {
    io().to(room.code).emit("room:notice", { message: name + " left the room." });
  }
  emitRoom(room);
}

function seatsFreeForPending(room) {
  const approved = [...room.pending.values()].filter(p => p.status === "approved").length;
  return room.target.size - room.players.size - approved;
}

function register(socket) {
  // CREATE ROOM (private, for one game and one maximum player count)
  socket.on("room:create", ({ name, playerId, game, size, avatar, color }) => {
    if (!allowRoomAction(socket, "create")) return sendError(socket, "Too many rooms created. Please wait a minute.");
    playerId = String(playerId || "").trim();
    if (!/^[a-zA-Z0-9_-]{8,80}$/.test(playerId)) return sendError(socket, "Player identity is invalid. Refresh the page.");
    if (socket.data.roomCode) return sendError(socket, "Leave your current room first.");
    const target = validTarget(game, size);
    if (!target) return sendError(socket, "Choose a game and a valid number of players.");
    const room = newRoom(playerId, target);
    rooms.set(room.code, room);
    joinPlayer(socket, room, playerId, cleanDisplayName(name), { avatar, color });
  });

  // JOIN BY CODE. Before the match: normal seat. During the match: ask the host for approval.
  socket.on("room:join", ({ code: rawCode, name, playerId, avatar, color }) => {
    if (!allowRoomAction(socket, "join")) return sendError(socket, "Too many join attempts. Please wait a minute.");
    const room = rooms.get(String(rawCode || "").toUpperCase().trim());
    playerId = String(playerId || "").trim();
    if (!room) return sendError(socket, "Room not found. Check the room code.");
    if (!/^[a-zA-Z0-9_-]{8,80}$/.test(playerId)) return sendError(socket, "Player identity is invalid. Refresh the page.");
    if (socket.data.roomCode || socket.data.pendingCode) return sendError(socket, "You are already in a room. Leave it first.");
    if (room.players.has(playerId)) return sendError(socket, "You are already in this room. Try refreshing.");

    if (room.phase === "invite") return sendError(socket, "The host is starting the game. Try again in a few seconds.");

    if (room.game) {
      const g = GAMES[room.game];
      if (!g.midJoin) return sendError(socket, g.id === "tic" || g.id === "rps" ? "This is a 2-player match and it has already started." : "The game has already started in this room.");
      if (seatsFreeForPending(room) <= 0) return sendError(socket, "This room is full (" + room.target.size + "/" + room.target.size + ").");
      if (room.pending.has(playerId)) return sendError(socket, "You already asked to join. Wait for the host.");
      const entry = { id: playerId, name: cleanDisplayName(name), avatar, color, socketId: socket.id, status: "waiting", at: Date.now() };
      room.pending.set(playerId, entry);
      socket.data.pendingCode = room.code;
      socket.data.playerId = playerId;
      const host = room.players.get(room.hostId);
      socket.emit("join:waiting", { code: room.code, game: room.game, hostName: host ? host.name : "the host" });
      if (hostSocketId(room)) io().to(hostSocketId(room)).emit("join:request", { id: playerId, name: entry.name });
      emitRoom(room);
      setTimeout(() => {
        const r = rooms.get(room.code);
        const p = r && r.pending.get(playerId);
        if (p && p.status === "waiting" && p === entry) {
          r.pending.delete(playerId);
          const s = io().sockets.sockets.get(p.socketId);
          if (s) { s.data.pendingCode = null; s.emit("join:denied", { message: "The host did not answer in time." }); }
          emitRoom(r);
        }
      }, R.PENDING_TIMEOUT);
      return;
    }

    if (room.players.size >= room.target.size) {
      return sendError(socket, "This room is full (" + room.target.size + "/" + room.target.size + ").");
    }
    joinPlayer(socket, room, playerId, cleanDisplayName(name), { avatar, color });
  });

  // HOST ANSWERS A LATE-JOIN REQUEST
  socket.on("join:decide", ({ id, allow }) => {
    const room = getRoom(socket);
    if (!room || room.hostId !== getPlayerId(socket)) return;
    const p = room.pending.get(String(id));
    if (!p || p.status !== "waiting") return;
    const joinerSocket = io().sockets.sockets.get(p.socketId);
    if (!allow) {
      room.pending.delete(p.id);
      if (joinerSocket) { joinerSocket.data.pendingCode = null; joinerSocket.emit("join:denied", { message: "The host did not allow you to join this match." }); }
      return emitRoom(room);
    }
    if (seatsFreeForPending(room) <= 0) return sendError(socket, "No free seats left in this room.");
    p.status = "approved";
    if (joinerSocket) joinerSocket.emit("join:approved", { game: room.game, name: gameName(room.game) });
    emitRoom(room);
  });

  // APPROVED PLAYER PRESSES "JOIN GAME" → enters the running match
  socket.on("join:enter", () => {
    const code = socket.data.pendingCode;
    const room = code && rooms.get(code);
    const p = room && room.pending.get(socket.data.playerId);
    if (!room || !p || p.status !== "approved") return sendError(socket, "The host has not approved you yet.");
    if (!room.game) { // match ended meanwhile: they simply join the lobby
      room.pending.delete(p.id);
      socket.data.pendingCode = null;
      return joinPlayer(socket, room, p.id, p.name);
    }
    if (room.players.size >= room.target.size) {
      room.pending.delete(p.id); socket.data.pendingCode = null;
      socket.emit("join:denied", { message: "The room is full." });
      return emitRoom(room);
    }
    room.pending.delete(p.id);
    socket.data.pendingCode = null;
    const player = { id: p.id, name: p.name, avatar: p.avatar || "🚀", color: p.color || "#5b7cff", ready: true, connected: true, socketId: socket.id };
    room.players.set(p.id, player);
    attachPlayer(socket, room, player);
    GAMES[room.game].addPlayer(room, p.id);
    socket.emit("room:joined", publicRoom(room, p.id));
    io().to(room.code).emit("room:notice", { message: p.name + " joined the match!" });
    emitRoom(room);
  });

  socket.on("join:cancel", () => {
    const code = socket.data.pendingCode;
    const room = code && rooms.get(code);
    if (room) { room.pending.delete(socket.data.playerId); emitRoom(room); }
    socket.data.pendingCode = null;
  });


  socket.on("room:kick", ({ id }) => {
    const room = getRoom(socket);
    if (!room || room.hostId !== getPlayerId(socket)) return sendError(socket, "Only the host can remove players.");
    const targetId = String(id || "");
    if (!targetId || targetId === room.hostId) return sendError(socket, "You cannot remove the host.");
    const target = room.players.get(targetId);
    if (!target) return;
    const targetSocket = target.socketId && io().sockets.sockets.get(target.socketId);
    if (targetSocket) {
      targetSocket.emit("room:kicked", { message: "The host removed you from the room." });
      targetSocket.leave(room.code);
      targetSocket.data.roomCode = null;
      targetSocket.data.playerId = null;
    }
    removePlayer(room, targetId);
    emitRoom(room);
  });

  socket.on("room:ready", value => {
    const room = getRoom(socket);
    const player = room && room.players.get(getPlayerId(socket));
    if (!player || room.phase !== "lobby") return;
    player.ready = !!value;
    emitRoom(room);
  });

  socket.on("room:resume", ({ roomCode, playerId }) => {
    roomCode = String(roomCode || "").toUpperCase().trim();
    playerId = String(playerId || "").trim();
    const room = rooms.get(roomCode);
    if (!room || !playerId) return socket.emit("room:resume-failed");
    const player = room.players.get(playerId);
    if (!player) return socket.emit("room:resume-failed");
    attachPlayer(socket, room, player);
    socket.emit("room:joined", publicRoom(room, playerId));
    emitRoom(room);
  });

  // HOST CHANGES THE GAME (and/or the player limit) without leaving the room
  socket.on("room:change-game", ({ game, size }) => {
    const room = getRoom(socket);
    if (!room) return sendError(socket, "Join a room first.");
    if (room.hostId !== getPlayerId(socket)) return sendError(socket, "Only the host can change the game.");
    const target = validTarget(game, size);
    if (!target) return sendError(socket, "Choose a game and a valid number of players.");
    if (room.players.size > target.size) {
      return sendError(socket, room.players.size + " players are in the room. Choose " + room.players.size + " or more seats.");
    }
    if (room.target.game === target.game && room.target.size === target.size && !room.game) {
      return sendError(socket, "That game is already selected.");
    }
    const wasPlaying = !!room.game;
    room.game = null;
    room.state = null;
    room.phase = "lobby";
    room.invite = null;
    room.target = target;
    for (const p of room.players.values()) p.ready = false;
    flushPending(room);
    const host = room.players.get(room.hostId);
    io().to(room.code).emit("room:notice", {
      message: (host ? host.name : "The host") + " changed the game to " + gameName(target.game) + (wasPlaying ? " (the previous match was ended)." : ".")
    });
    emitRoom(room);
    announceIfFull(room);
  });

  // HOST PRESSES START: works as soon as the minimum number of players is in; everyone else must press "Join game"
  socket.on("game:start", () => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);
    if (!room) return sendError(socket, "Join a room first.");
    if (room.hostId !== playerId) return sendError(socket, "Only the host can start the game.");
    if (room.game || room.phase !== "lobby") return sendError(socket, "A game is already starting.");
    const min = minStartFor(room);
    if (room.players.size < min) {
      return sendError(socket, "You need at least " + min + " players. Waiting for " + (min - room.players.size) + " more.");
    }
    if ([...room.players.values()].some(p => !p.connected)) {
      return sendError(socket, "A player is reconnecting. Try again in a moment.");
    }
    // Solo-capable games start immediately when the room contains only the host.
    if (room.players.size === 1 && min === 1) {
      startMatch(room);
      return;
    }
    const inviteId = Date.now();
    room.phase = "invite";
    room.invite = { id: inviteId, by: playerId, accepted: new Set([playerId]) };
    emitRoom(room);
    io().to(room.code).emit("game:invite", { game: room.target.game, size: room.target.size, count: room.players.size });
    setTimeout(() => {
      const r = rooms.get(room.code);
      if (r && r.phase === "invite" && r.invite && r.invite.id === inviteId) {
        cancelInvite(r, "Not everyone joined in time. Press Start to try again.");
      }
    }, R.INVITE_TIMEOUT);
  });

  socket.on("game:join", () => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);
    if (!room || room.phase !== "invite" || !room.players.has(playerId)) return;
    room.invite.accepted.add(playerId);
    if ([...room.players.keys()].every(id => room.invite.accepted.has(id))) startMatch(room);
    else emitRoom(room);
  });

  socket.on("game:decline", () => {
    const room = getRoom(socket);
    const player = room && room.players.get(getPlayerId(socket));
    if (!player || room.phase !== "invite") return;
    cancelInvite(room, player.name + " is not ready yet. The start was cancelled.");
  });

  socket.on("game:cancel-start", () => {
    const room = getRoom(socket);
    if (!room || room.phase !== "invite" || room.hostId !== getPlayerId(socket)) return;
    cancelInvite(room, "The host cancelled the start.");
  });

  // Lobby button: the host (or either player of a 2-player match) ends the match for everyone.
  // In a 3+ player match other players use "Leave" and the match continues without them.
  socket.on("game:back-to-lobby", () => {
    const room = getRoom(socket);
    const player = room && room.players.get(getPlayerId(socket));
    if (!player || !room.game) return;
    const g = GAMES[room.game];
    if (room.players.size >= 3 && g && g.removePlayer && room.hostId !== player.id) {
      return sendError(socket, "Only the host can end the match. Use Leave to quit; the others will keep playing.");
    }
    endMatch(room, player.name + " returned to the lobby, so the match ended.");
  });

  // HOST POWER: skip the current player's turn (e.g. they left their phone) and nudge them first.
  socket.on("game:host-skip", () => {
    const room = getRoom(socket);
    if (!room || !room.game || room.hostId !== getPlayerId(socket)) return;
    const g = GAMES[room.game];
    if (!g || !g.hostSkip) return sendError(socket, "This game has no turns to skip.");
    const msg = g.hostSkip(room);
    if (msg) io().to(room.code).emit("room:notice", { message: msg });
    emitRoom(room);
  });
  socket.on("game:nudge", ({ id }) => {
    const room = getRoom(socket);
    if (!room || !room.game || room.hostId !== getPlayerId(socket)) return;
    const target = room.players.get(String(id));
    if (!target || !target.socketId) return;
    if (Date.now() - (target.lastNudge || 0) < 4000) return sendError(socket, "Nudge already sent. Give them a few seconds.");
    target.lastNudge = Date.now();
    const host = room.players.get(room.hostId);
    io().to(target.socketId).emit("game:nudged", { by: host ? host.name : "The host" });
    socket.emit("room:notice", { message: "Nudge sent to " + target.name + "." });
  });

  socket.on("game:reset", () => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);
    if (!room) return;
    if (room.hostId !== playerId) return sendError(socket, "Only the host can restart the game.");
    if (!room.game) return;
    if (room.game === "tic" && room.players.size > 1) {
      room.ticOffset = ((room.ticOffset || 0) + 1) % room.players.size;
    }
    resetRoomGame(room);
    emitRoom(room);
  });

  socket.on("room:leave", () => {
    const code = socket.data.pendingCode;
    if (code && rooms.get(code)) { rooms.get(code).pending.delete(socket.data.playerId); emitRoom(rooms.get(code)); socket.data.pendingCode = null; }
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);
    if (!room || !playerId) return;
    const player = room.players.get(playerId);
    socket.leave(room.code);
    if (player && player.socketId === socket.id) removePlayer(room, playerId);
    socket.data.roomCode = null;
    socket.data.playerId = null;
  });

  socket.on("disconnect", () => {
    const pc = socket.data.pendingCode;
    if (pc && rooms.get(pc)) { rooms.get(pc).pending.delete(socket.data.playerId); emitRoom(rooms.get(pc)); }
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);
    if (!room || !playerId) return;
    const player = room.players.get(playerId);
    if (!player || player.socketId !== socket.id) return;
    player.connected = false;
    emitRoom(room);
    setTimeout(() => {
      const current = rooms.get(room.code);
      if (!current) return;
      const cp = current.players.get(playerId);
      if (cp && cp.socketId === socket.id && !cp.connected) removePlayer(current, playerId);
    }, R.RECONNECT_GRACE);
  });
}

module.exports = { register, endMatch, removePlayer };
