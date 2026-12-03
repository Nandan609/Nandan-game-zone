
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));

const rooms = new Map();
// How many players each game supports. Every room is created for one game and one size.
const GAME_RULES = {
  cricket: { sizes: [2, 3, 4, 5, 6], min: 2, midJoin: true },
  ludo:    { sizes: [2, 3, 4],       min: 2, midJoin: true },
  car:     { sizes: [4],             min: 2, midJoin: true },
  space:   { sizes: [2, 3, 4],       min: 2, midJoin: true },
  tic:     { sizes: [2],             min: 2, midJoin: false },
  rps:     { sizes: [2],             min: 2, midJoin: false }
};
const GAME_NAMES = {
  cricket: "Cricket", ludo: "Ludo", car: "Car Racing",
  space: "Space Shooter", tic: "Tic Tac Toe", rps: "Rock Paper Scissors"
};
// Players who are actually in the match (not waiting for host approval).
const activeIds = room => [...room.players.values()].filter(p => !p.pending).map(p => p.id);
const INVITE_TIMEOUT = 60000;
function validTarget(game, size) {
  size = Number(size);
  return GAME_RULES[game] && GAME_RULES[game].sizes.includes(size) ? { game, size } : null;
}
const RECONNECT_GRACE = 30000;
const games = ["rps", "tic", "space", "car", "ludo", "cricket"];
const CAR_LEN = 34; // metres a car occupies on the track; cars never overlap

function code() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function publicRoom(room, viewerId) {
  let state = room.state;
  if (room.game === "rps" && state && !state.results) {
    const ownMove = viewerId ? state.moves[viewerId] : null;
    state = {
      ...state,
      moves: ownMove ? { [viewerId]: ownMove } : {},
      submittedCount: Object.keys(room.state.moves).length
    };
  }
  return {
    code: room.code,
    hostId: room.hostId,
    game: room.game,
    target: room.target,
    phase: room.phase,
    isPublic: !!room.isPublic,
    invite: room.invite ? { by: room.invite.by, accepted: [...room.invite.accepted] } : null,
    players: [...room.players.values()].map(p => ({
      id: p.id,
      name: p.name,
      ready: p.ready,
      pending: !!p.pending,
      approved: !!p.approved,
      connected: p.connected
    })),
    state
  };
}

function emitRoom(room) {
  if (room.game === "rps" && room.state && !room.state.results) {
    for (const player of room.players.values()) {
      if (player.socketId) {
        io.to(player.socketId).emit("room:update", publicRoom(room, player.id));
      }
    }
    return;
  }
  io.to(room.code).emit("room:update", publicRoom(room));
}

function sendError(socket, message) {
  socket.emit("app:error", message);
}

function getRoom(socket) {
  return socket.data.roomCode
    ? rooms.get(socket.data.roomCode)
    : null;
}

function getPlayerId(socket) {
  return socket.data.playerId;
}

function freshGame(game, room) {
  const ids = activeIds(room);
  const offset = ids.length
    ? (room.ticOffset || 0) % ids.length
    : 0;

  const rotatedIds = ids
    .slice(offset)
    .concat(ids.slice(0, offset));

  if (game === "rps") {
    return {
      round: 1,
      moves: {},
      results: null,
      message: "Everyone choose Rock, Paper or Scissors."
    };
  }

  if (game === "tic") {
    return {
      board: Array(9).fill(""),
      turn: 0,
      active: rotatedIds.slice(0, 2),
      winner: null,
      winnerId: null,
      draw: false,
      message: "The first two players are playing. Others can watch."
    };
  }

  if (game === "space") {
    return {
      frame: 0,
      enemies: [],
      players: Object.fromEntries(
        ids.map((id, i) => [
          id,
          {
            x: 55 + i * 85,
            bullets: [],
            score: 0,
            health: 3,
            alive: true
          }
        ])
      ),
      over: false,
      message: "Co-op survival! Move left/right and fire together."
    };
  }

  if (game === "car") {
    return {
      over: false,
      winner: null,
      finishDistance: 3000,
      obstacles: [],
      tick: 0,
      players: Object.fromEntries(
        ids.map((id, i) => [id, {
          lane: i,
          speed: 0,
          distance: 0,
          finished: false,
          place: null,
          collisions: 0,
          eliminated: false,
          collisionCooldownUntil: 0,
          color: ["#38bdf8", "#fb7185", "#facc15", "#4ade80"][i],
          gas: false,
          brake: false
        }])
      ),
      message: "Race to 3000 metres! Hold GAS, use BRAKE and change lanes to avoid traffic."
    };
  }

  if (game === "cricket") {
    const teamSize = Math.ceil(ids.length / 2);
    const teams = [ids.slice(0, teamSize), ids.slice(teamSize)];
    return {
      teamNames: ["Thunder Strikers", "Royal Challengers"],
      teams,
      innings: 1,
      battingTeam: 0,
      balls: 0,
      totalBalls: 12,
      runs: [0, 0],
      wickets: [0, 0],
      target: null,
      strikerIndex: 0,
      bowlerStyle: "fast",
      pace: 70,
      line: "middle",
      length: "good",
      pendingDelivery: false,
      freeHit: false,
      lastDelivery: null,
      lastOutcome: null,
      lastEvent: "Name your teams, then start the first delivery!",
      result: null,
      overHistory: [[], []],
      milestones: { 50: false, 100: false },
      lastShotAt: 0
    };
  }

  if (game === "ludo") {
    // With two players, place them in opposite (diagonal) home corners.
    // Three/four-player games retain the standard clockwise color order.
    const colors = ids.length === 2
      ? ["red", "green"]
      : ["red", "blue", "green", "yellow"];
    const playerIds = ids.slice();
    const players = {};
    playerIds.forEach((id, i) => {
      players[id] = {
        color: colors[i],
        tokens: [-1, -1, -1, -1],
        name: room.players.get(id)?.name || "Player"
      };
    });
    return {
      players,
      turnOrder: playerIds,
      turn: 0,
      dice: null,
      rolled: false,
      winner: null,
      lastAction: "Roll the dice. You need a 6 to bring a token out of the yard.",
      safeSquares: [0, 8, 13, 21, 26, 34, 39, 47]
    };
  }

  return null;
}

function resetRoomGame(room) {
  room.state = freshGame(room.game, room);
}

function attachPlayer(socket, room, player) {
  player.connected = true;
  player.socketId = socket.id;

  socket.data.roomCode = room.code;
  socket.data.playerId = player.id;

  socket.join(room.code);
}

function newRoom(playerId, target, isPublic) {
  let roomCode;
  do { roomCode = code(); } while (rooms.has(roomCode));
  return {
    code: roomCode, hostId: playerId, game: null, target, isPublic: !!isPublic,
    phase: "lobby", invite: null, players: new Map(), state: null, ticOffset: 0, chat: []
  };
}

function joinPlayer(socket, room, playerId, name, pending = false) {
  const player = { id: playerId, name, ready: false, connected: true, socketId: socket.id, pending, approved: false };
  room.players.set(playerId, player);
  attachPlayer(socket, room, player);
  socket.emit("room:joined", publicRoom(room, playerId));
  emitRoom(room);
  if (!pending && room.players.size === room.target.size) {
    io.to(room.code).emit("room:full", { game: room.target.game, size: room.target.size });
  }
}

function cleanName(name) {
  return String(name || "Player").trim().slice(0, 18) || "Player";
}

function addPlayerToGame(room, id) {
  const s = room.state;
  const name = room.players.get(id)?.name || "Player";
  if (!s) return;
  if (room.game === "ludo") {
    const used = Object.values(s.players).map(p => p.color);
    const color = ["red", "blue", "green", "yellow"].find(c => !used.includes(c));
    if (!color) return;
    s.players[id] = { color, tokens: [-1, -1, -1, -1], name };
    s.turnOrder.push(id);
    s.lastAction = name + " joined the game as " + color + ".";
  } else if (room.game === "cricket") {
    const smaller = s.teams[0].length < s.teams[1].length ? 0 : s.teams[1].length < s.teams[0].length ? 1 : 1;
    s.teams[smaller].push(id);
    s.lastEvent = name + " joined " + s.teamNames[smaller] + ".";
  } else if (room.game === "car") {
    const used = Object.values(s.players).filter(p => !p.eliminated).map(p => p.lane);
    const lane = [0, 1, 2, 3].find(l => !used.includes(l)) ?? 0;
    s.players[id] = {
      lane, speed: 0, distance: 0, finished: false, place: null, collisions: 0, eliminated: false,
      collisionCooldownUntil: 0, color: ["#38bdf8", "#fb7185", "#facc15", "#4ade80"][lane], gas: false, brake: false
    };
    s.message = name + " joined the race from the start line!";
  } else if (room.game === "space") {
    s.players[id] = { x: 55 + (Object.keys(s.players).length % 4) * 85, bullets: [], score: 0, health: 3, alive: true };
    s.message = name + " joined the team!";
  }
}

function cancelInvite(room, message) {
  if (room.phase !== "invite") return;
  room.phase = "lobby";
  room.invite = null;
  io.to(room.code).emit("game:invite-cancelled", { message });
  emitRoom(room);
}

function startMatch(room) {
  room.invite = null;
  room.phase = "playing";
  room.game = room.target.game;
  resetRoomGame(room);
  emitRoom(room);
}

function endMatch(room, message) {
  room.game = null;
  room.state = null;
  room.phase = "lobby";
  room.invite = null;
  for (const p of room.players.values()) { p.ready = false; p.pending = false; p.approved = false; }
  io.to(room.code).emit("game:ended", { message });
  emitRoom(room);
}

function removePlayer(room, playerId) {
  const player = room.players.get(playerId);
  if (!player) return;
  const name = player.name;
  const wasPending = !!player.pending;
  const wasPlaying = !!room.game && !wasPending;
  const wasInvite = room.phase === "invite";

  room.players.delete(playerId);

  if (!room.players.size) {
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === playerId) {
    const next = [...room.players.values()].find(p => !p.pending) || [...room.players.values()][0];
    room.hostId = next.id;
  }

  if (wasPending) {
    io.to(room.code).emit("room:notice", { message: name + " left the waiting list." });
    emitRoom(room);
    return;
  }
  for (const p of room.players.values()) p.ready = false;

  if (wasPlaying) {
    const message = room.target.size === 2
      ? name + " left the game. You win by walkover!"
      : name + " left the game, so the match ended.";
    endMatch(room, message);
    return;
  }

  if (wasInvite) {
    room.phase = "lobby";
    room.invite = null;
    io.to(room.code).emit("game:invite-cancelled", { message: name + " left the room." });
  } else {
    io.to(room.code).emit("room:notice", { message: name + " left the room." });
  }
  emitRoom(room);
}

io.on("connection", socket => {

  // CREATE ROOM (private, for one game and one player count)
  socket.on("room:create", ({ name, playerId, game, size }) => {
    playerId = String(playerId || "").trim();
    if (!playerId) return sendError(socket, "Player identity is missing. Refresh the page.");
    if (socket.data.roomCode) return sendError(socket, "Leave your current room first.");
    const target = validTarget(game, size);
    if (!target) return sendError(socket, "Choose a game and a valid number of players.");

    const room = newRoom(playerId, target, false);
    rooms.set(room.code, room);
    joinPlayer(socket, room, playerId, cleanName(name));
  });

  // QUICK MATCH (public): join an open room for this game and size, or open a new one
  socket.on("room:quick", ({ name, playerId, game, size }) => {
    playerId = String(playerId || "").trim();
    if (!playerId) return sendError(socket, "Player identity is missing. Refresh the page.");
    if (socket.data.roomCode) return sendError(socket, "Leave your current room first.");
    const target = validTarget(game, size);
    if (!target) return sendError(socket, "Choose a game and a valid number of players.");

    let room = [...rooms.values()].find(r =>
      r.isPublic && !r.game && r.phase === "lobby" &&
      r.target.game === target.game && r.target.size === target.size &&
      r.players.size < r.target.size && !r.players.has(playerId));
    if (!room) {
      room = newRoom(playerId, target, true);
      rooms.set(room.code, room);
    }
    joinPlayer(socket, room, playerId, cleanName(name));
  });

  // JOIN ROOM BY CODE
  socket.on("room:join", ({ code: rawCode, name, playerId }) => {
    const roomCode = String(rawCode || "").toUpperCase().trim();
    const room = rooms.get(roomCode);
    playerId = String(playerId || "").trim();

    if (!room) return sendError(socket, "Room not found. Check the room code.");
    if (!playerId) return sendError(socket, "Player identity is missing. Refresh the page.");
    if (socket.data.roomCode) return sendError(socket, "You are already in a room. Leave it first.");
    if (room.players.has(playerId)) return sendError(socket, "You are already in this room. Try refreshing.");
    if (room.phase === "invite") return sendError(socket, "The match is about to start. Try again in a moment.");
    if (room.players.size >= room.target.size) {
      return sendError(socket, "This room is full (" + room.target.size + "/" + room.target.size + ").");
    }
    if (room.game) {
      if (!GAME_RULES[room.game].midJoin) return sendError(socket, "This game has already started and cannot be joined late.");
      const lateName = cleanName(name);
      joinPlayer(socket, room, playerId, lateName, true);
      io.to(room.code).emit("room:notice", { message: lateName + " wants to join the match." });
      return;
    }
    joinPlayer(socket, room, playerId, cleanName(name));
  });

  // READY TOGGLE
  socket.on("room:ready", value => {
    const room = getRoom(socket);
    const player = room && room.players.get(getPlayerId(socket));
    if (!player || room.phase !== "lobby") return;
    player.ready = !!value;
    emitRoom(room);
  });

  // RESUME AFTER REFRESH
  socket.on("room:resume", ({ roomCode, playerId }) => {
    roomCode = String(roomCode || "").toUpperCase().trim();
    playerId = String(playerId || "").trim();

    const room = rooms.get(roomCode);

    if (!room || !playerId) {
      socket.emit("room:resume-failed");
      return;
    }

    const player = room.players.get(playerId);

    if (!player) {
      socket.emit("room:resume-failed");
      return;
    }

    // Rebind the player to the new socket.
    attachPlayer(socket, room, player);

    socket.emit("room:joined", publicRoom(room, playerId));
    emitRoom(room);
  });

  // HOST PRESSES START: every other player must press "Join game" before the match begins
  socket.on("game:start", () => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);
    if (!room) return sendError(socket, "Join a room first.");
    if (room.hostId !== playerId) return sendError(socket, "Only the host can start the game.");
    if (room.game || room.phase !== "lobby") return sendError(socket, "A game is already starting.");
    const rules = GAME_RULES[room.target.game];
    if (room.players.size < rules.min) {
      return sendError(socket, "At least " + rules.min + " players are needed to start " + GAME_NAMES[room.target.game] + ".");
    }
    if ([...room.players.values()].some(p => !p.connected)) {
      return sendError(socket, "A player is reconnecting. Try again in a moment.");
    }
    const inviteId = Date.now();
    room.phase = "invite";
    room.invite = { id: inviteId, by: playerId, accepted: new Set([playerId]) };
    emitRoom(room);
    io.to(room.code).emit("game:invite", { game: room.target.game, size: room.target.size });
    setTimeout(() => {
      const r = rooms.get(room.code);
      if (r && r.phase === "invite" && r.invite && r.invite.id === inviteId) {
        cancelInvite(r, "Not everyone joined in time. Press Start to try again.");
      }
    }, INVITE_TIMEOUT);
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

  // HOST CAN CHANGE THE GAME (and player count) while the room is in the lobby
  socket.on("room:change-game", ({ game, size } = {}) => {
    const room = getRoom(socket);
    if (!room) return;
    if (room.hostId !== getPlayerId(socket)) return sendError(socket, "Only the host can change the game.");
    if (room.game || room.phase !== "lobby") return sendError(socket, "End the current match first, then change the game.");
    const target = validTarget(game, size);
    if (!target) return sendError(socket, "Choose a game and a valid number of players.");
    if (room.players.size > target.size) {
      return sendError(socket, room.players.size + " players are already here. Choose a size of " + room.players.size + " or more.");
    }
    room.target = target;
    room.isPublic = false;
    for (const p of room.players.values()) p.ready = false;
    io.to(room.code).emit("room:notice", { message: "The host changed the game to " + GAME_NAMES[target.game] + " (" + target.size + " players)." });
    emitRoom(room);
    if (room.players.size === target.size) {
      io.to(room.code).emit("room:full", { game: target.game, size: target.size });
    }
  });

  // HOST APPROVES OR DENIES A PLAYER WHO ARRIVED AFTER THE MATCH STARTED
  socket.on("game:approve-join", ({ id, ok } = {}) => {
    const room = getRoom(socket);
    if (!room || room.hostId !== getPlayerId(socket)) return;
    const p = room.players.get(String(id));
    if (!p || !p.pending) return;
    if (ok) {
      p.approved = true;
      io.to(p.socketId).emit("room:notice", { message: "The host approved you. Press Join game." });
      emitRoom(room);
    } else {
      room.players.delete(p.id);
      const sock = io.sockets && io.sockets.sockets && io.sockets.sockets.get(p.socketId);
      if (sock) { sock.leave(room.code); sock.data.roomCode = null; sock.data.playerId = null; }
      io.to(p.socketId).emit("room:removed", { message: "The host did not allow you to join this match." });
      emitRoom(room);
    }
  });

  // APPROVED PLAYER PRESSES "JOIN GAME" AND ENTERS THE RUNNING MATCH
  socket.on("game:join-mid", () => {
    const room = getRoom(socket);
    const pid = getPlayerId(socket);
    const p = room && room.players.get(pid);
    if (!p || !p.pending || !p.approved || !room.game) return;
    addPlayerToGame(room, pid);
    p.pending = false;
    p.approved = false;
    io.to(room.code).emit("room:notice", { message: p.name + " joined the match." });
    emitRoom(room);
  });

  // ANY PLAYER CAN RETURN TO THE LOBBY (this ends the match for everyone)
  socket.on("game:back-to-lobby", () => {
    const room = getRoom(socket);
    const player = room && room.players.get(getPlayerId(socket));
    if (!player || !room.game) return;
    endMatch(room, player.name + " returned to the lobby, so the match ended.");
  });

  // RESET GAME
  socket.on("game:reset", () => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);

    if (!room) return;

    if (room.hostId !== playerId) {
      return sendError(socket, "Only the host can restart the game.");
    }

    if (!room.game) return;

    if (room.game === "tic" && room.players.size > 1) {
      room.ticOffset =
        ((room.ticOffset || 0) + 1) % room.players.size;
    }

    resetRoomGame(room);
    emitRoom(room);
  });

  // ROCK PAPER SCISSORS
  socket.on("rps:move", move => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);

    if (!room || room.game !== "rps" || room.state.results) return;
    if (!room.players.has(playerId)) return;

    if (!["rock", "paper", "scissors"].includes(move)) return;

    // A submitted choice is locked. Other players cannot see it before reveal.
    if (Object.prototype.hasOwnProperty.call(room.state.moves, playerId)) return;
    room.state.moves[playerId] = move;

    const count = room.players.size;

    if (Object.keys(room.state.moves).length === count) {
      const moves = room.state.moves;
      const values = Object.values(moves);
      const unique = [...new Set(values)];

      let winners = [];

      if (unique.length === 1 || unique.length === 3) {
        winners = unique.length === 1
          ? [...room.players.keys()]
          : [];
      } else {
        const winningMove = unique.find(m =>
          (m === "rock" && unique.includes("scissors")) ||
          (m === "paper" && unique.includes("rock")) ||
          (m === "scissors" && unique.includes("paper"))
        );

        winners = [...room.players.keys()].filter(
          id => moves[id] === winningMove
        );
      }

      room.state.results = {
        moves: Object.fromEntries(
          [...room.players.values()].map(p => [p.id, moves[p.id]])
        ),
        winners: winners
          .map(id => room.players.get(id)?.name)
          .filter(Boolean)
      };

      room.state.message = room.state.results.winners.length
        ? "Round complete! Winner: " + room.state.results.winners.join(", ")
        : "Round complete! It's a draw.";
    }

    emitRoom(room);
  });

  socket.on("rps:next", () => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);

    if (!room || room.game !== "rps" || !room.state.results) return;

    if (room.hostId !== playerId) {
      return sendError(socket, "Only the host can start the next round.");
    }

    room.state.round++;
    room.state.moves = {};
    room.state.results = null;
    room.state.message = "Everyone choose Rock, Paper or Scissors.";

    emitRoom(room);
  });

  // TIC TAC TOE
  socket.on("tic:move", index => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);

    if (!room || room.game !== "tic" || room.state.winner !== null || room.state.draw) {
      return;
    }

    const s = room.state;
    if (s.active.length < 2) return sendError(socket, "Waiting for another player to join.");

    if (!Number.isInteger(index) || index < 0 || index > 8 || s.board[index]) {
      return;
    }

    const currentId = s.active[s.turn];

    if (playerId !== currentId) {
      return sendError(socket, "Wait for your turn.");
    }

    s.board[index] = s.turn === 0 ? "X" : "O";

    const wins = [
      [0,1,2], [3,4,5], [6,7,8],
      [0,3,6], [1,4,7], [2,5,8],
      [0,4,8], [2,4,6]
    ];

    if (wins.some(c => s.board[c[0]] !== "" && c.every(i => s.board[i] === s.board[c[0]]))) {
      s.winner = s.turn;
      s.winnerId = currentId;
      s.message = room.players.get(currentId).name + " wins!";
    } else if (s.board.every(Boolean)) {
      s.draw = true;
      s.winnerId = null;
      s.message = "It's a draw!";
    } else {
      s.turn = 1 - s.turn;
      s.message =
        room.players.get(s.active[s.turn]).name +
        "'s turn (" + (s.turn === 0 ? "X" : "O") + ").";
    }

    emitRoom(room);
  });

  // CAR RACING
  socket.on("car:input", input => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);

    if (!room || room.game !== "car" || room.state.over) return;

    const p = room.state.players[playerId];

    if (!p || p.finished || p.eliminated) return;

    input = input || {};

    p.gas = !!input.gas;
    p.brake = !!input.brake;

    const tryLane = ln => {
      if (ln < 0 || ln > 3 || ln === p.lane) return;
      const blocked = Object.entries(room.state.players).some(([oid, o]) =>
        oid !== playerId && !o.eliminated && !o.finished && o.lane === ln &&
        Math.abs(o.distance - p.distance) < CAR_LEN);
      if (!blocked) p.lane = ln;
    };
    if (input.left) tryLane(p.lane - 1);
    if (input.right) tryLane(p.lane + 1);
  });

  // SPACE SHOOTER
  socket.on("space:input", input => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);

    if (!room || room.game !== "space" || room.state.over) return;

    const p = room.state.players[playerId];

    if (!p || !p.alive) return;

    input = input || {};

    if (input.left) p.x = Math.max(22, p.x - 18);
    if (input.right) p.x = Math.min(338, p.x + 18);

    if (input.shoot && p.bullets.length < 5) {
      p.bullets.push({ x: p.x, y: 420 });
    }
  });

  // CRICKET: server-authoritative match state and scoring.
  // ROOM CHAT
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
    const msg = {
      id: now.toString(36) + Math.random().toString(36).slice(2, 6),
      pid, name: player.name, text: clean, t: now
    };
    (room.chat ||= []).push(msg);
    if (room.chat.length > 80) room.chat.shift();
    io.to(room.code).emit("chat:msg", msg);
  });

  // CRICKET: every team names itself (the opposite team names theirs).
  socket.on("cricket:team-name", data => {
    const room = getRoom(socket);
    if (!room || room.game !== "cricket") return;
    const s = room.state, pid = getPlayerId(socket);
    const team = Number(data?.team);
    if (![0, 1].includes(team) || !s.teams[team].includes(pid)) return sendError(socket, "You can only name your own team.");
    if (s.balls > 0 || s.innings > 1) return sendError(socket, "Team names are locked once the match starts.");
    const name = String(data?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 22);
    if (!name) return sendError(socket, "Please type a team name.");
    if (name.toLowerCase() === String(s.teamNames[1 - team]).toLowerCase()) return sendError(socket, "The other team already uses that name.");
    s.teamNames[team] = name;
    s.lastEvent = name + " is ready to play!";
    emitRoom(room);
  });

  socket.on("cricket:team-names", names => {
    const room = getRoom(socket);
    if (!room || room.game !== "cricket" || room.hostId !== getPlayerId(socket)) return;
    const s = room.state;
    const clean = Array.isArray(names) ? names : [];
    s.teamNames = [
      String(clean[0] || "Thunder Strikers").trim().slice(0, 22) || "Thunder Strikers",
      String(clean[1] || "Royal Challengers").trim().slice(0, 22) || "Royal Challengers"
    ];
    s.lastEvent = "Teams are ready. Let the match begin!";
    emitRoom(room);
  });

  socket.on("cricket:bowl", choice => {
    const room = getRoom(socket);
    if (!room || room.game !== "cricket" || room.state.result) return;
    const s = room.state;
    const bowlingTeam = 1 - s.battingTeam;
    if (!s.teams[bowlingTeam].includes(getPlayerId(socket))) return sendError(socket, "Only the bowling team can choose the delivery.");
    if (s.pendingDelivery) return sendError(socket, "The bowler has already delivered this ball.");
    const styles = ["fast", "off-spin", "leg-spin", "swing", "yorker", "bouncer", "good-length"];
    const lines = ["leg", "middle", "off"];
    const lengths = ["yorker", "full", "good", "short", "bouncer"];
    s.bowlerStyle = styles.includes(choice?.style) ? choice.style : "fast";
    s.pace = Math.max(35, Math.min(100, Number(choice?.pace) || 70));
    s.line = lines.includes(choice?.line) ? choice.line : "middle";
    s.length = lengths.includes(choice?.length) ? choice.length : (
      s.bowlerStyle === "yorker" ? "yorker" :
      s.bowlerStyle === "bouncer" ? "bouncer" : "good"
    );
    s.pendingDelivery = true;
    s.lastDelivery = {
      style: s.bowlerStyle, pace: s.pace, line: s.line, length: s.length,
      releaseAt: Date.now()
    };
    s.lastOutcome = null;
    s.lastEvent = `${s.bowlerStyle.toUpperCase().replace("-", " ")} · ${s.pace}% pace · ${s.line} line · ${s.length} length. Batter, play!`;
    emitRoom(room);
  });

  socket.on("cricket:shot", shot => {
    const room = getRoom(socket);
    if (!room || room.game !== "cricket" || room.state.result) return;
    const s = room.state;
    const batterId = getPlayerId(socket);
    if (!s.teams[s.battingTeam].includes(batterId)) return sendError(socket, "Only the batting team can play this shot.");
    if (!s.pendingDelivery) return sendError(socket, "Wait for the bowler to deliver.");
    if (Date.now() - (s.lastShotAt || 0) < 350) return sendError(socket, "Wait for the next delivery.");
    const directions = ["defend", "straight", "cover", "pull", "loft", "left", "right", "back"];
    const direction = directions.includes(shot?.direction) ? shot.direction : "straight";
    const power = Math.max(1, Math.min(100, Number(shot?.power) || 65));
    const timing = Math.max(0, Math.min(100, Number(shot?.timing) || 55));
    const delivery = s.lastDelivery || { style: "fast", pace: 70, line: "middle", length: "good" };
    const pace = delivery.pace;
    const timingGrade = timing >= 88 ? "PERFECT" : timing >= 62 ? "GOOD" : "POOR";
    const stylePenalty = ["yorker", "bouncer"].includes(delivery.style) ? 0.12 :
      delivery.style.includes("spin") ? 0.07 : delivery.style === "swing" ? 0.06 : 0;
    const mistime = timing < 42;
    const attack = !["defend"].includes(direction) && power >= 25;
    const contact = Math.max(0.12, Math.min(1, (timing / 100) * (1 - pace / 450) + (attack ? 0.18 : 0.08)));
    const wicketChance = 0.025 + stylePenalty + (pace / 100) * 0.045 +
      (delivery.length === "yorker" ? 0.055 : 0) +
      (delivery.length === "bouncer" && direction !== "pull" ? 0.055 : 0) +
      (mistime ? 0.13 : 0) - (direction === "defend" ? 0.015 : 0);
    const roll = Math.random();
    let outcome;
    const wideChance = (delivery.line === "leg" || delivery.line === "off") ? 0.035 : 0.008;
    const noBallChance = pace >= 90 ? 0.025 : 0.008;
    if (Math.random() < wideChance) {
      outcome = { runs: 1, extra: "wide", text: "WIDE BALL! One extra run. Bowl again." };
    } else if (Math.random() < noBallChance) {
      outcome = { runs: 1, extra: "no-ball", text: "NO BALL! Free hit opportunity next delivery." };
      s.freeHit = true;
    } else if (s.freeHit) {
      s.freeHit = false;
      if (roll < wicketChance && !["caught", "bowled"].includes(direction)) {
        outcome = { runs: 0, wicket: true, dismissal: "run-out", text: "RUN OUT! The free hit ends in a run out." };
      }
    }
    if (!outcome && roll < wicketChance) {
      const lbw = ["yorker", "full", "good"].includes(delivery.length) && delivery.line === "middle" && Math.random() < 0.32;
      const caught = attack && timing < 75 && Math.random() < 0.58;
      outcome = { runs: 0, wicket: true, dismissal: lbw ? "lbw" : caught ? "caught" : "bowled",
        text: lbw ? "LBW! Trapped right in front!" : caught ? "CAUGHT! A sharp catch in the deep!" : "BOWLED! The stumps are shattered!" };
    } else if (!outcome && (direction === "defend" || power < 20)) {
      outcome = { runs: timing >= 62 && Math.random() < 0.3 ? 1 : 0, text: "Solid defensive stroke." };
    } else if (!outcome) {
      const boundaryChance = (timing / 100) * (power / 100) * (direction === "loft" ? 0.78 : 0.62);
      const sixChance = boundaryChance * (direction === "loft" ? 0.62 : 0.35);
      if (timing >= 84 && power >= 66 && Math.random() < sixChance) {
        outcome = { runs: 6, text: "SIX! Launched high into the stands!" };
      } else if (timing >= 60 && power >= 43 && Math.random() < boundaryChance) {
        outcome = { runs: 4, text: "FOUR! Races away to the boundary!" };
      } else {
        const max = timing >= 70 ? 3 : 2;
        const runs = Math.floor(Math.random() * (max + 1));
        outcome = { runs, text: runs ? `Well played! ${runs} run${runs > 1 ? "s" : ""}.` : "Dot ball. Good fielding." };
        if (runs >= 2 && Math.random() < 0.045) {
          outcome = { runs: 0, wicket: true, dismissal: "run-out", text: "RUN OUT! A direct hit!" };
        }
      }
    }
    const angleByShot = { left: -1, cover: -0.72, straight: 0, loft: 0, pull: 0.82, right: 1, back: 0.35, defend: 0 };
    outcome = outcome || { runs: 0, text: "Dot ball." };
    outcome.animation = {
      direction, angle: angleByShot[direction] ?? 0, power,
      height: outcome.runs === 6 ? 19 : outcome.runs === 4 ? 4.2 : Math.max(1.2, contact * 5),
      distance: outcome.runs === 6 ? 34 : outcome.runs === 4 ? 27 : 8 + outcome.runs * 4,
      timing: timingGrade, dismissal: outcome.dismissal || null,
      footwork: Array.isArray(shot?.footwork) ? shot.footwork.filter(k => ["left","right","forward","back"].includes(k)).slice(0,4) : []
    };
    outcome.timing = timingGrade;
    if (!outcome.extra) s.balls++;
    s.lastShotAt = Date.now();
    if (outcome.wicket) s.wickets[s.battingTeam]++;
    else s.runs[s.battingTeam] += outcome.runs;
    s.overHistory[s.battingTeam].push(outcome.wicket ? "W" : outcome.extra === "wide" ? "Wd" : outcome.extra === "no-ball" ? "Nb" : String(outcome.runs));
    s.pendingDelivery = false;
    s.lastOutcome = outcome;
    s.lastEvent = `${timingGrade} TIMING · ${outcome.text}`;
    if (outcome.runs === 4) s.lastEvent += " Crowd and cheer squad celebrate!";
    if (outcome.runs === 6) s.lastEvent += " MASSIVE SIX! Stadium erupts!";
    if (outcome.wicket) s.lastEvent += " Wicket celebration!";
    const battingScore = s.runs[s.battingTeam];
    if (battingScore >= 50 && !s.milestones[50]) {
      s.milestones[50] = true;
      s.lastEvent += " TEAM MILESTONE: 50 RUNS!";
    }
    if (battingScore >= 100 && !s.milestones[100]) {
      s.milestones[100] = true;
      s.lastEvent += " TEAM MILESTONE: 100 RUNS!";
    }
    const inningsDone = s.balls >= s.totalBalls || s.wickets[s.battingTeam] >= 10;
    if (s.innings === 2 && s.target !== null && s.runs[s.battingTeam] >= s.target) {
      s.result = `${s.teamNames[s.battingTeam]} win by ${10 - s.wickets[s.battingTeam]} wickets!`;
      s.lastEvent += " MATCH WON!";
    } else if (inningsDone) {
      if (s.innings === 1) {
        s.target = s.runs[0] + 1;
        s.innings = 2;
        s.battingTeam = 1;
        s.balls = 0;
        s.pendingDelivery = false;
        s.freeHit = false;
        s.milestones = { 50: false, 100: false };
        s.lastDelivery = null;
        s.lastEvent += ` INNINGS BREAK! ${s.teamNames[1]} need ${s.target} runs.`;
      } else {
        const a = s.runs[0], b = s.runs[1];
        s.result = a === b ? "Match tied!" : `${s.teamNames[a > b ? 0 : 1]} win the match!`;
        s.lastEvent += " FULL TIME!";
      }
    }
    emitRoom(room);
  });

  // LUDO: ROLL DICE
  socket.on("ludo:roll", ack => {
    const reply = (ok, message) => {
      if (typeof ack === "function") ack({ ok, message });
      if (!ok) sendError(socket, message);
    };
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);
    if (!room || room.game !== "ludo" || !room.state) {
      return reply(false, "Ludo room not found. Please rejoin the room.");
    }
    const s = room.state;
    if (s.winner) return reply(false, "The Ludo game has finished.");
    if (s.moving) return reply(false, "Please wait for the token to finish moving.");
    const currentId = s.turnOrder[s.turn];
    if (!s.players[playerId]) return reply(false, "Your player is not in this Ludo game. Rejoin the room.");
    if (playerId !== currentId) return reply(false, `It is ${s.players[currentId]?.name || "another player's"} turn. Please wait.`);
    if (s.rolled) return reply(false, "You already rolled. Select one of your tokens.");

    s.dice = Math.floor(Math.random() * 6) + 1;
    s.rolled = true;
    const tokens = s.players[playerId].tokens;
    const canMove = tokens.some(pos => pos === -1 ? s.dice === 6 : pos + s.dice <= 57);
    s.lastAction = `${s.players[playerId].name} rolled ${s.dice}${canMove ? ". Choose a token." : ". No valid move."}`;
    if (!canMove) {
      s.rolled = false;
      s.dice = null;
      s.turn = (s.turn + 1) % s.turnOrder.length;
      s.lastAction += " Turn passed.";
    }
    emitRoom(room);
    reply(true, canMove ? "Dice rolled. Choose a token." : "No valid move. Turn passed.");
  });

  // LUDO: MOVE TOKEN — animate one square at a time for every player.
  socket.on("ludo:move", async tokenIndex => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);
    if (!room || room.game !== "ludo" || !room.state || room.state.winner) return;
    const s = room.state;
    const currentId = s.turnOrder[s.turn];
    if (playerId !== currentId) return sendError(socket, "Wait for your Ludo turn.");
    if (s.moving) return;
    if (!s.rolled || !Number.isInteger(tokenIndex) || tokenIndex < 0 || tokenIndex > 3) return;

    const player = s.players[playerId];
    if (!player) return;
    const oldPos = player.tokens[tokenIndex];
    let newPos;
    if (oldPos === -1) {
      if (s.dice !== 6) return sendError(socket, "You need a 6 to move a token out of the yard.");
      newPos = 0;
    } else {
      newPos = oldPos + s.dice;
      if (newPos > 57) return sendError(socket, "You need an exact roll to reach home.");
    }

    const diceValue = s.dice;
    s.moving = true;
    // Update the authoritative position and broadcast each square in sequence.
    const firstStep = oldPos === -1 ? 0 : oldPos + 1;
    for (let step = firstStep; step <= newPos; step++) {
      await new Promise(resolve => setTimeout(resolve, 210));
      if (rooms.get(room.code) !== room || room.state !== s || !s.players[playerId]) return;
      player.tokens[tokenIndex] = step;
      emitRoom(room);
    }

    let captured = false;
    if (newPos < 52) {
      const startOffsets = { red: 0, blue: 13, green: 26, yellow: 39 };
      const globalSquare = (startOffsets[player.color] + newPos) % 52;
      if (!s.safeSquares.includes(globalSquare)) {
        for (const [otherId, other] of Object.entries(s.players)) {
          if (otherId === playerId) continue;
          const hitIndex = other.tokens.findIndex(pos =>
            pos >= 0 && pos < 52 &&
            (startOffsets[other.color] + pos) % 52 === globalSquare
          );
          if (hitIndex >= 0) {
            captured = true;
            s.captureEffect = {
              playerId: otherId,
              tokenIndex: hitIndex,
              attackerName: player.name,
              victimName: other.name
            };
            s.lastAction = `${player.name} caught ${other.name}'s token!`;
            emitRoom(room);
            await new Promise(resolve => setTimeout(resolve, 1100));
            if (rooms.get(room.code) !== room || room.state !== s) return;
            other.tokens[hitIndex] = -1;
            s.captureEffect = null;
            emitRoom(room);
          }
        }
      }
    }

    const finished = player.tokens.every(pos => pos === 57);
    s.moving = false;
    if (finished) {
      s.winner = playerId;
      s.lastAction = `${player.name} wins Ludo!`;
    } else {
      const extraTurn = diceValue === 6 || captured;
      s.lastAction = `${player.name} moved token ${tokenIndex + 1}${captured ? " and captured an opponent" : ""}.${extraTurn ? " Roll again!" : ""}`;
      if (!extraTurn) s.turn = (s.turn + 1) % s.turnOrder.length;
    }
    s.dice = null;
    s.rolled = false;
    emitRoom(room);
  });

  // EXPLICIT LEAVE
  socket.on("room:leave", () => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);

    if (!room || !playerId) return;

    const player = room.players.get(playerId);
    const leavingRoomCode = room.code;

    // Leave the Socket.IO room before broadcasting the updated room,
    // so the player who clicked LEAVE cannot receive a stale room update.
    socket.leave(leavingRoomCode);

    if (player && player.socketId === socket.id) {
      removePlayer(room, playerId);
    }

    socket.data.roomCode = null;
    socket.data.playerId = null;
  });

  // DISCONNECT: allow time to reconnect after refresh
  socket.on("disconnect", () => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);

    if (!room || !playerId) return;

    const player = room.players.get(playerId);

    if (!player || player.socketId !== socket.id) return;

    player.connected = false;
    emitRoom(room);

    setTimeout(() => {
      const currentRoom = rooms.get(room.code);
      if (!currentRoom) return;

      const currentPlayer = currentRoom.players.get(playerId);

      // If the player reconnected, their socketId will have changed.
      if (
        currentPlayer &&
        currentPlayer.socketId === socket.id &&
        !currentPlayer.connected
      ) {
        removePlayer(currentRoom, playerId);
      }
    }, RECONNECT_GRACE);
  });
});

// GAME UPDATE LOOP
setInterval(() => {
  for (const room of rooms.values()) {
    const s = room.state;

    if (!s || s.over) continue;

    if (room.game === "car") {
      s.tick++;
      const activePlayers = Object.entries(s.players).filter(([, p]) => !p.finished && !p.eliminated);

      if (s.tick % 34 === 0 && s.obstacles.length < 8 && activePlayers.length) {
        s.obstacles.push({
          id: s.tick,
          lane: Math.floor(Math.random() * 4),
          distance: Math.max(0, ...Object.values(s.players).map(p => p.distance)) + 150 + Math.random() * 220
        });
      }

      for (const [id, p] of Object.entries(s.players)) {
        if (p.finished || p.eliminated) continue;

        const dt = 0.05;
        if (p.gas) p.speed = Math.min(240, p.speed + 115 * dt);
        else p.speed = Math.max(0, p.speed - 18 * dt);
        if (p.brake) p.speed = Math.max(0, p.speed - 190 * dt);

        const previous = p.distance;
        p.distance += (p.speed / 3.6) * dt;

        // Traffic obstacle collision.
        const obstacleIndex = s.obstacles.findIndex(o =>
          o.lane === p.lane && o.distance >= previous - 1 && o.distance <= p.distance + 3
        );
        if (obstacleIndex >= 0 && (p.collisionCooldownUntil || 0) <= s.tick) {
          s.obstacles.splice(obstacleIndex, 1);
          p.collisions++;
          p.speed *= 0.35;
          p.collisionCooldownUntil = s.tick + 18;
          if (p.collisions >= 5) {
            p.eliminated = true;
            p.gas = false;
            p.brake = false;
            p.speed = 0;
          }
        }

        if (!p.eliminated && p.distance >= s.finishDistance) {
          p.distance = s.finishDistance;
          p.finished = true;
          p.place = Object.values(s.players).filter(x => x.finished).length;
          p.gas = false;
          p.brake = false;
        }
      }

      // Player-to-player collisions. Cars never overlap: when two cars touch in
      // the same lane, the car behind moves into a free neighbouring lane
      // (or is held back behind the car in front when no lane is free).
      const laneClear = (id, lane) => Object.entries(s.players).every(([oid, o]) =>
        oid === id || o.eliminated || o.finished || o.lane !== lane ||
        Math.abs(o.distance - s.players[id].distance) >= CAR_LEN);
      const carEntries = Object.entries(s.players);
      for (let i = 0; i < carEntries.length; i++) {
        for (let j = i + 1; j < carEntries.length; j++) {
          const [idA, a] = carEntries[i];
          const [idB, b] = carEntries[j];
          if (a.finished || b.finished || a.eliminated || b.eliminated) continue;
          if (a.lane !== b.lane || Math.abs(a.distance - b.distance) >= CAR_LEN) continue;

          if ((a.collisionCooldownUntil || 0) <= s.tick && (b.collisionCooldownUntil || 0) <= s.tick) {
            a.collisions++; b.collisions++;
            a.speed *= 0.45; b.speed *= 0.45;
            a.collisionCooldownUntil = s.tick + 22;
            b.collisionCooldownUntil = s.tick + 22;
            if (a.collisions >= 5) { a.eliminated = true; a.gas = false; a.brake = false; a.speed = 0; }
            if (b.collisions >= 5) { b.eliminated = true; b.gas = false; b.brake = false; b.speed = 0; }
          }

          const aFront = a.distance >= b.distance;
          const rearId = aFront ? idB : idA;
          const rear = aFront ? b : a;
          const front = aFront ? a : b;
          const origin = rear.lane;
          const options = origin === 0 ? [1] : origin === 3 ? [2] : [origin - 1, origin + 1];
          let moved = false;
          for (const ln of options) {
            rear.lane = ln;
            if (laneClear(rearId, ln)) { moved = true; break; }
          }
          if (!moved) {
            rear.lane = origin;
            rear.distance = Math.max(0, front.distance - CAR_LEN);
            rear.speed = Math.min(rear.speed, front.speed * 0.9);
          }
        }
      }

      const minDistance = Math.min(...Object.values(s.players).map(p => p.distance));
      s.obstacles = s.obstacles.filter(o => o.distance > minDistance - 35);

      const racers = Object.values(s.players);
      if (racers.every(p => p.finished || p.eliminated)) {
        s.over = true;
        const winnerEntry = Object.entries(s.players)
          .filter(([, p]) => p.finished)
          .sort((a, b) => a[1].place - b[1].place)[0];
        s.winner = winnerEntry ? room.players.get(winnerEntry[0])?.name : null;
        s.message = s.winner
          ? "Race finished! Winner: " + s.winner
          : "Race over! All racers were eliminated.";
      }
    }
    else if (room.game === "space") {
      s.frame++;

      if (s.frame % 28 === 0) {
        s.enemies.push({
          x: 25 + Math.random() * 310,
          y: 0,
          hp: 1
        });
      }

      for (const e of s.enemies) {
        e.y += 2.7;
      }

      s.enemies = s.enemies.filter(e => e.y < 475);

      for (const [id, p] of Object.entries(s.players)) {
        if (!p.alive) continue;

        p.bullets.forEach(b => b.y -= 9);

        for (const b of p.bullets) {
          const hit = s.enemies.findIndex(e =>
            Math.abs(e.x - b.x) < 22 &&
            Math.abs(e.y - b.y) < 20
          );

          if (hit >= 0) {
            s.enemies.splice(hit, 1);
            b.y = -100;
            p.score++;
          }
        }

        p.bullets = p.bullets.filter(b => b.y > -10);

        const collision = s.enemies.findIndex(e =>
          e.y > 405 && Math.abs(e.x - p.x) < 28
        );

        if (collision >= 0) {
          s.enemies.splice(collision, 1);
          p.health--;
          p.alive = p.health > 0;
        }
      }

      if (Object.values(s.players).every(p => !p.alive)) {
        s.over = true;

        s.message =
          "Team eliminated! Combined score: " +
          Object.values(s.players).reduce((n, p) => n + p.score, 0);
      }

      if (s.frame > 2400) {
        s.over = true;

        s.message =
          "You survived! Team score: " +
          Object.values(s.players).reduce((n, p) => n + p.score, 0);
      }
    }

    // Send automatic updates only for games that need continuous animation.
if (room.game === "car" || room.game === "space") {
    io.to(room.code).emit("room:update", publicRoom(room));
}
  }
}, 50);

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Game Zone server running on port ${PORT}`);
});
