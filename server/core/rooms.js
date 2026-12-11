// Room state and helpers shared by every part of the server.
const { GAMES, GAME_RULES } = require("../games");
const mod = require("./moderation");
const BOT_GAMES = ["tic", "rps", "ludo", "uno", "cricket"];
// House rules the host can switch on in the lobby (see room:rules in lobby.js)
const DEFAULT_RULES = {
  ludo: { needSix: true, doubleSix: false, team: false },
  uno: { stack: false, sevenZero: false, jumpIn: false, challenge: false },
  cricket: { overs: 2 }
};

const rooms = new Map();
let io = null;

const INVITE_TIMEOUT = 60000;   // host pressed Start: how long others have to press "Join game"
const PENDING_TIMEOUT = 90000;  // late joiner waiting for the host's approval
const IDLE_LIMIT = Number(process.env.ROOM_IDLE_MS) || 5 * 60000;   // no taps or key presses for this long: removed from the room
const CLOSE_GRACE = Number(process.env.ROOM_CLOSE_MS) || 15000;      // page closed: time allowed to come back (a refresh)

function init(socketServer) { io = socketServer; }

function code() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function validTarget(game, size) {
  size = Number(size);
  return GAME_RULES[game] && GAME_RULES[game].sizes.includes(size) ? { game, size } : null;
}

// Smallest number of players the host may start with for this room.
function minStartFor(room) {
  const rule = GAME_RULES[room.target.game];
  return Math.min(room.target.size, rule ? rule.minStart : room.target.size);
}

function publicRoom(room, viewerId) {
  let state = room.state;
  const gm = room.game && GAMES[room.game];
  if (gm && gm.view && state) {
    state = gm.view(room, viewerId);                       // e.g. UNO hides other players' cards
  } else if (room.game === "rps" && state && !state.results) {
    const ownMove = viewerId ? state.moves[viewerId] : null;
    state = {
      ...state,
      moves: ownMove ? { [viewerId]: ownMove } : {},
      submittedCount: Object.keys(room.state.moves).length
    };
  }
  const rule = GAME_RULES[room.target.game];
  return {
    code: room.code,
    hostId: room.hostId,
    game: room.game,
    target: room.target,
    minStart: minStartFor(room),
    midJoin: !!(rule && rule.midJoin),
    phase: room.phase,
    botOk: BOT_GAMES.includes(room.target.game),
    rules: Object.assign({}, DEFAULT_RULES[room.target.game], (room.rules || {})[room.target.game]),
    rematch: [...(room.rematch || [])],
    serverTime: Date.now(),
    isPublic: !!room.isPublic,
    invite: room.invite ? { by: room.invite.by, accepted: [...room.invite.accepted] } : null,
    pending: [...room.pending.values()].map(p => ({ id: p.id, name: p.name, status: p.status })),
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, ready: p.ready, connected: p.connected, muted: !!p.muted, bot: !!p.bot, avatar: p.avatar, color: p.color, skin: p.skin
    })),
    state
  };
}

function emitRoom(room) {
  const gm = room.game && GAMES[room.game];
  if ((gm && gm.view && room.state) || (room.game === "rps" && room.state && !room.state.results)) {
    for (const player of room.players.values()) {
      if (player.socketId) io.to(player.socketId).emit("room:update", publicRoom(room, player.id));
    }
    for (const sid of (room.spectators || [])) io.to(sid).emit("room:update", publicRoom(room));   // spectators see the public view
    return;
  }
  io.to(room.code).emit("room:update", publicRoom(room));
}

function sendError(socket, message) { socket.emit("app:error", message); }
function getRoom(socket) { return socket.data.roomCode ? rooms.get(socket.data.roomCode) : null; }
function getPlayerId(socket) { return socket.data.playerId; }
const AVATARS = ["😀","😎","🤠","🥳","🤖","👾","🦊","🐯","🐼","🦁","🐸","🐵","🦄","🐙","🔥","⚡","🌟","🍀","🚀","🎮","🏏","🎲","🏆","👑"];
function profileOf(sock) {
  const p = (sock && sock.data && sock.data.profile) || {};
  return { skin: ["classic", "sport", "truck", "bike"].includes(p.skin) ? p.skin : "classic", avatar: AVATARS.includes(p.avatar) ? p.avatar : "😀", color: /^#[0-9a-f]{6}$/i.test(p.color || "") ? p.color : "#5b7cff" };
}
function setProfile(sock, d) { sock.data.profile = { avatar: d && d.avatar, color: d && d.color, skin: d && d.skin }; }
function cleanName(name) { return mod.censor(String(name || "Player").trim().slice(0, 18)) || "Player"; }

function resetRoomGame(room) {
  room.state = room.game && GAMES[room.game] ? GAMES[room.game].fresh(room) : null;
}

function attachPlayer(socket, room, player) {
  player.connected = true;
  player.socketId = socket.id;
  player.closedAt = null;
  player.lastActive ||= Date.now();   // a reconnect alone does not count as activity
  socket.data.roomCode = room.code;
  socket.data.playerId = player.id;
  socket.join(room.code);
}

function newRoom(playerId, target) {
  let roomCode;
  do { roomCode = code(); } while (rooms.has(roomCode));
  return {
    code: roomCode, hostId: playerId, game: null, target, isPublic: false,
    phase: "lobby", invite: null, players: new Map(), pending: new Map(),
    state: null, ticOffset: 0, chat: [], meta: {}, rules: {}, rematch: new Set(), spectators: new Set()
  };
}

function hostSocketId(room) {
  const host = room.players.get(room.hostId);
  return host && host.socketId;
}

module.exports = {
  rooms, init, io: () => io, INVITE_TIMEOUT, PENDING_TIMEOUT, IDLE_LIMIT, CLOSE_GRACE,
  code, validTarget, minStartFor, publicRoom, emitRoom, sendError, getRoom, getPlayerId,
  cleanName, resetRoomGame, attachPlayer, newRoom, hostSocketId, BOT_GAMES, DEFAULT_RULES, profileOf, setProfile, AVATARS
};
