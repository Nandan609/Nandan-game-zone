// Room lifecycle: create / join / resume / ready / start / change game / late-join approval / leave.
const R = require("./rooms");
const { GAMES } = require("../games");
const mod = require("./moderation");
const admin = require("./admin");
const bots = require("./bots");
const {
  rooms, validTarget, openTarget, minStartFor, emitRoom, sendError, getRoom, getPlayerId,
  cleanName, resetRoomGame, attachPlayer, newRoom, publicRoom, hostSocketId, profileOf, setProfile
} = R;

const io = () => R.io();
const gameName = id => ({ rps: "Rock Paper Scissors", tic: "Tic Tac Toe", space: "Space Shooter", car: "Car Racing", ludo: "Ludo", cricket: "Cricket", uno: "UNO", quiz: "Quick Quiz" }[id] || id);

function joinPlayer(socket, room, playerId, name) {
  const player = { id: playerId, name, ready: false, connected: true, socketId: socket.id, ...profileOf(socket) };
  room.players.set(playerId, player);
  attachPlayer(socket, room, player);
  socket.emit("room:joined", publicRoom(room, playerId));
  emitRoom(room);
  announceIfFull(room);
}

// "Everyone has joined" is announced ONCE per full lobby (not on every join, bot add or match end).
function announceIfFull(room) {
  const full = !room.game && room.target.game && room.phase === "lobby" && room.players.size === room.target.size;
  if (!full) { room.fullKey = null; return; }
  const key = room.target.game + ":" + room.target.size + ":" + [...room.players.keys()].sort().join(",");
  if (room.fullKey === key) return;
  room.fullKey = key;
  io().to(room.code).emit("room:full", { game: room.target.game, size: room.target.size });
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
  room.fullKey = null;
  room.meta = {};                 // per-match extras (e.g. UNO scoreboard)
  room.phase = "playing";
  room.rematch = new Set();
  admin.count(room.target.game);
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
    const player = { id: p.id, name: p.name, ready: false, connected: true, socketId: sock.id, ...profileOf(sock) };
    room.players.set(p.id, player);
    attachPlayer(sock, room, player);
    sock.emit("room:joined", publicRoom(room, p.id));
  }
}

function endMatch(room, message) {
  room.rematch = new Set();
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

  if (!room.players.size || ![...room.players.values()].some(p => !p.bot)) {
    for (const p of room.pending.values()) {
      const sock = io().sockets.sockets.get(p.socketId);
      if (sock) { sock.emit("join:denied", { message: "The room was closed." }); sock.data.pendingCode = null; }
    }
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === playerId) room.hostId = [...room.players.values()].find(p => !p.bot).id;
  for (const p of room.players.values()) p.ready = false;

  if (wasPlaying) {
    const g = GAMES[room.game];
    // 3+ players: the match goes on without the player who left (as long as 2 remain and the game supports it).
    if (g && g.removePlayer && (room.players.size >= 2 || (g.canSubstitute && room.players.size >= 1))) {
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
  // The player changed avatar / colour / rocket in the profile while inside a room.
  socket.on("profile:update", d => {
    setProfile(socket, d);
    const room = getRoom(socket); if (!room) return;
    const p = room.players.get(getPlayerId(socket)); if (!p) return;
    const { skin, ...rest } = profileOf(socket);   // the vehicle belongs to the host, never to the player
    Object.assign(p, rest);
    emitRoom(room);
  });

  socket.on("room:create", ({ name, playerId, game, size, avatar, color, skin, rocket, acc, ncol, frame, lvl, status }) => {
    setProfile(socket, { avatar, color, skin, rocket, acc, ncol, frame, lvl, status });
    if (!mod.ipRateOk(socket, "create", 8, 60000)) return sendError(socket, "Too many rooms created. Please wait a minute.");
    playerId = String(playerId || "").trim();
    if (!playerId) return sendError(socket, "Player identity is missing. Refresh the page.");
    if (socket.data.roomCode) return sendError(socket, "Leave your current room first.");
    // The game is chosen later, inside the room, by the host. (Old clients may still send one.)
    const target = game ? validTarget(game, size) : openTarget();
    if (!target) return sendError(socket, "Choose a game and a valid number of players.");
    const room = newRoom(playerId, target);
    rooms.set(room.code, room);
    joinPlayer(socket, room, playerId, cleanName(name));
  });

  // JOIN BY CODE. Before the match: normal seat. During the match: ask the host for approval.
  socket.on("room:join", ({ code: rawCode, name, playerId, avatar, color, skin, rocket, acc, ncol, frame, lvl, status }) => {
    setProfile(socket, { avatar, color, skin, rocket, acc, ncol, frame, lvl, status });
    if (!mod.ipRateOk(socket, "join", 25, 60000)) return sendError(socket, "Too many join attempts. Please wait a minute.");
    const room = rooms.get(String(rawCode || "").toUpperCase().trim());
    playerId = String(playerId || "").trim();
    if (!room) return sendError(socket, "Room not found. Check the room code.");
    if (!playerId) return sendError(socket, "Player identity is missing. Refresh the page.");
    if (socket.data.roomCode || socket.data.pendingCode) return sendError(socket, "You are already in a room. Leave it first.");
    const seat = room.players.get(playerId);
    if (seat && !seat.connected) {
      attachPlayer(socket, room, seat);
      seat.lastActive = Date.now();
      socket.emit("room:joined", publicRoom(room, playerId));
      return emitRoom(room);
    }
    if (seat) return sendError(socket, "You are already in this room. Try refreshing.");

    if (room.phase === "invite") return sendError(socket, "The host is starting the game. Try again in a few seconds.");

    if (room.game) {
      const g = GAMES[room.game];
      if (!g.midJoin) return sendError(socket, g.id === "tic" || g.id === "rps" ? "This is a 2-player match and it has already started." : "The game has already started in this room.");
      if (seatsFreeForPending(room) <= 0) return sendError(socket, "This room is full (" + room.target.size + "/" + room.target.size + ").");
      if (room.pending.has(playerId)) return sendError(socket, "You already asked to join. Wait for the host.");
      const entry = { id: playerId, name: cleanName(name), socketId: socket.id, status: "waiting", at: Date.now() };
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
    joinPlayer(socket, room, playerId, cleanName(name));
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
    const player = { id: p.id, name: p.name, ready: true, connected: true, socketId: socket.id, ...profileOf(socket) };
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
    if (room.restored) { room.restored = false; socket.emit("room:notice", { message: "The server restarted, but your room was restored." }); }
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
    if (!room.target.game) return sendError(socket, "Choose a game first.");
    if (room.game || room.phase !== "lobby") return sendError(socket, "A game is already starting.");
    const min = minStartFor(room);
    if (room.players.size < min) {
      return sendError(socket, "You need at least " + min + " players. Waiting for " + (min - room.players.size) + " more.");
    }
    if ([...room.players.values()].some(p => !p.connected)) {
      return sendError(socket, "A player is reconnecting. Try again in a moment.");
    }
    const inviteId = Date.now();
    const botIds = [...room.players.values()].filter(p => p.bot).map(p => p.id);
    // Playing alone (or only with computer players): no invite needed.
    if ([...room.players.keys()].every(id => id === playerId || botIds.includes(id))) return startMatch(room);
    room.phase = "invite";
    const readyIds = [...room.players.values()].filter(p => p.ready).map(p => p.id);   // already confirmed in the lobby
    room.invite = { id: inviteId, by: playerId, accepted: new Set([playerId, ...botIds, ...readyIds]) };
    if ([...room.players.keys()].every(id => room.invite.accepted.has(id))) return startMatch(room);
    // A one-player start is not possible (min >= 2), but if everyone but the host is absent the invite just times out.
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
    room.rematch = new Set();
    resetRoomGame(room);
    emitRoom(room);
  });

  // ---- spectators: watch a room without taking a seat ----
  socket.on("room:spectate", ({ code } = {}) => {
    if (!mod.ipRateOk(socket, "join", 25, 60000)) return sendError(socket, "Too many attempts. Please wait a minute.");
    if (socket.data.roomCode || socket.data.spectateCode) return sendError(socket, "Leave your current room first.");
    const room = rooms.get(String(code || "").toUpperCase().trim());
    if (!room) return sendError(socket, "Room not found. Check the room code.");
    if ((room.spectators || new Set()).size >= 20) return sendError(socket, "This room already has 20 spectators.");
    (room.spectators ||= new Set()).add(socket.id);
    socket.data.spectateCode = room.code;
    socket.join(room.code);
    socket.emit("room:spectating", publicRoom(room));
  });
  socket.on("room:unspectate", () => {
    const room = rooms.get(socket.data.spectateCode);
    if (room && room.spectators) room.spectators.delete(socket.id);
    socket.leave(socket.data.spectateCode || "");
    socket.data.spectateCode = null;
  });
  socket.on("disconnect", () => {
    const room = rooms.get(socket.data.spectateCode);
    if (room && room.spectators) room.spectators.delete(socket.id);
  });

  // ---- house rules (host, lobby only) ----
  socket.on("room:rules", rules => {
    const room = getRoom(socket);
    if (!room || room.hostId !== getPlayerId(socket) || room.game) return;
    const def = R.DEFAULT_RULES[room.target.game];
    if (!def || !rules || typeof rules !== "object") return;
    const next = Object.assign({}, def, (room.rules || {})[room.target.game]);
    for (const k of Object.keys(def)) {
      if (!(k in rules)) continue;
      if (typeof def[k] === "boolean") next[k] = !!rules[k];
      else if (k === "overs" && [2, 5, 10, 20].includes(Number(rules[k]))) next[k] = Number(rules[k]);
    }
    if (room.target.game === "ludo" && next.team && room.target.size !== 4) next.team = false;
    (room.rules ||= {})[room.target.game] = next;
    emitRoom(room);
  });

  // ---- host moderation ----
  socket.on("room:kick", ({ id } = {}) => {
    const room = getRoom(socket);
    if (!room || room.hostId !== getPlayerId(socket)) return sendError(socket, "Only the host can remove players.");
    id = String(id || "");
    const target = room.players.get(id);
    if (!target || id === room.hostId) return;
    const sock = target.socketId && io().sockets.sockets.get(target.socketId);
    const name = target.name;
    if (sock) { sock.leave(room.code); sock.data.roomCode = null; sock.data.playerId = null; sock.emit("room:kicked", { message: "The host removed you from the room." }); }
    removePlayer(room, id);
    if (rooms.get(room.code)) io().to(room.code).emit("room:notice", { message: name + " was removed by the host." });
  });
  socket.on("room:mute", ({ id, muted } = {}) => {
    const room = getRoom(socket);
    if (!room || room.hostId !== getPlayerId(socket)) return;
    const t = room.players.get(String(id));
    if (!t || t.id === room.hostId || t.bot) return;
    t.muted = !!muted;
    if (t.socketId) io().to(t.socketId).emit("room:notice", { message: t.muted ? "The host muted your chat." : "The host unmuted your chat." });
    emitRoom(room);
  });

  // ---- computer players ----
  socket.on("room:add-bot", () => {
    const room = getRoom(socket);
    if (!room || room.hostId !== getPlayerId(socket)) return sendError(socket, "Only the host can add computer players.");
    if (room.game || room.phase !== "lobby") return sendError(socket, "Add computer players in the lobby.");
    if (!bots.supports(room.target.game)) return sendError(socket, "This game has no computer player yet.");
    if (room.players.size >= room.target.size) return sendError(socket, "All seats are taken.");
    const n = [...room.players.values()].filter(p => p.bot).length + 1;
    const id = "bot-" + Math.random().toString(36).slice(2, 8);
    room.players.set(id, { id, name: "Computer " + n, ready: true, connected: true, socketId: null, bot: true, avatar: "🤖", color: "#64748b" });
    emitRoom(room);
    announceIfFull(room);
  });
  socket.on("room:remove-bot", ({ id } = {}) => {
    const room = getRoom(socket);
    if (!room || room.hostId !== getPlayerId(socket) || room.game) return;
    const b = room.players.get(String(id));
    if (b && b.bot) { room.players.delete(b.id); emitRoom(room); }
  });

  // ---- one-tap rematch with the same players ----
  socket.on("game:rematch", () => {
    const room = getRoom(socket), pid = getPlayerId(socket);
    if (!room || !room.game || !room.players.has(pid)) return;
    (room.rematch ||= new Set()).add(pid);
    const humans = [...room.players.values()].filter(p => !p.bot && p.connected);
    if (humans.every(p => room.rematch.has(p.id))) {
      room.rematch = new Set();
      if (room.game === "tic" && room.players.size > 1) room.ticOffset = ((room.ticOffset || 0) + 1) % room.players.size;
      resetRoomGame(room);
      io().to(room.code).emit("room:notice", { message: "Rematch! A new game has started." });
    }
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
    setTimeout(() => {   // host offline for a minute: hand host controls to someone online
      const r = rooms.get(room.code);
      if (!r || r.hostId !== playerId || r.players.get(playerId)?.connected !== false) return;
      const next = [...r.players.values()].find(p => !p.bot && p.connected);
      if (next) { r.hostId = next.id; emitRoom(r); }
    }, 60000);
  });

  // Real taps / key presses on the page keep the seat.
  socket.on("room:activity", () => {
    const player = getRoom(socket)?.players.get(getPlayerId(socket));
    if (player && player.socketId === socket.id) { player.lastActive = Date.now(); player.closedAt = null; }
  });
  // The page is being closed or refreshed. A refresh resumes within CLOSE_GRACE.
  socket.on("room:closing", () => {
    const player = getRoom(socket)?.players.get(getPlayerId(socket));
    if (player && player.socketId === socket.id) player.closedAt = Date.now();
  });
}

// Remove players who closed the site or have been inactive too long.
setInterval(() => {
  const now = Date.now();
  for (const room of [...rooms.values()]) {
    for (const player of [...room.players.values()]) {
      if (player.bot || rooms.get(room.code) !== room) continue;
      player.lastActive ||= now;   // rooms restored after a server restart
      const closed = !player.connected && player.closedAt && now - player.closedAt >= R.CLOSE_GRACE;
      if (!closed && now - player.lastActive < R.IDLE_LIMIT) continue;
      const sock = player.socketId && io().sockets.sockets.get(player.socketId);
      if (sock) {
        sock.leave(room.code); sock.data.roomCode = null; sock.data.playerId = null;
        sock.emit("room:idle", { message: "You were removed from the room after 5 minutes of inactivity." });
      }
      if (room.voice) { room.voice.delete(player.id); io().to(room.code).emit("voice:gone", { id: player.id }); }
      removePlayer(room, player.id);
    }
  }
}, 1000);

module.exports = { register, endMatch, removePlayer };
