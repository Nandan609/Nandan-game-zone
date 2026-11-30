
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));

const rooms = new Map();
const MAX_PLAYERS = 4;
const MIN_PLAYERS = 2;
const RECONNECT_GRACE = 30000;
const games = ["rps", "tic", "space", "car"];

function code() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function publicRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    game: room.game,
    players: [...room.players.values()].map(p => ({
      id: p.id,
      name: p.name,
      ready: p.ready,
      connected: p.connected
    })),
    state: room.state
  };
}

function emitRoom(room) {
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
  const ids = [...room.players.keys()];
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
      players: Object.fromEntries(
        ids.map((id, i) => [
          id,
          {
            lane: i,
            speed: 0,
            distance: 0,
            finished: false,
            place: null,
            color: ["#38bdf8", "#fb7185", "#facc15", "#4ade80"][i]
          }
        ])
      ),
      message: "Hold GAS to accelerate. Use LEFT/RIGHT to change lanes."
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

function removePlayer(room, playerId) {
  const player = room.players.get(playerId);
  if (!player) return;

  room.players.delete(playerId);

  if (room.state?.players) {
    delete room.state.players[playerId];
  }

  if (room.state?.moves) {
    delete room.state.moves[playerId];
  }

  if (!room.players.size) {
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === playerId) {
    room.hostId = room.players.keys().next().value;
  }

  if (room.game === "tic" && room.state?.active) {
    const remaining = [...room.players.keys()];

    room.state.active = remaining.slice(0, 2);
    room.state.board = Array(9).fill("");
    room.state.turn = 0;
    room.state.winner = null;
    room.state.draw = false;
    room.state.message = "A player left. A new match is ready.";
  }

  if (room.game === "rps" && room.state) {
    room.state.results = null;
    room.state.moves = {};
    room.state.message = "A player left. Start the next round.";
  }

  if (room.game && room.state?.players) {
    for (const id of room.players.keys()) {
      if (!room.state.players[id] && room.game !== "rps" && room.game !== "tic") {
        room.state = freshGame(room.game, room);
        break;
      }
    }
  }

  emitRoom(room);
}

io.on("connection", socket => {

  // CREATE ROOM
  socket.on("room:create", ({ name, playerId }) => {
    playerId = String(playerId || "").trim();

    if (!playerId) {
      return sendError(socket, "Player identity is missing. Refresh the page.");
    }

    if (socket.data.roomCode) {
      return sendError(socket, "Leave your current room first.");
    }

    name = String(name || "Player").trim().slice(0, 18) || "Player";

    let roomCode;
    do {
      roomCode = code();
    } while (rooms.has(roomCode));

    const room = {
      code: roomCode,
      hostId: playerId,
      game: null,
      players: new Map(),
      state: null,
      ticOffset: 0
    };

    const player = {
      id: playerId,
      name,
      ready: true,
      connected: true,
      socketId: socket.id
    };

    room.players.set(playerId, player);
    rooms.set(roomCode, room);

    attachPlayer(socket, room, player);

    socket.emit("room:joined", publicRoom(room));
    emitRoom(room);
  });

  // JOIN ROOM
  socket.on("room:join", ({ code: rawCode, name, playerId }) => {
    const roomCode = String(rawCode || "").toUpperCase().trim();
    const room = rooms.get(roomCode);

    playerId = String(playerId || "").trim();

    if (!room) {
      return sendError(socket, "Room not found. Check the room code.");
    }

    if (!playerId) {
      return sendError(socket, "Player identity is missing. Refresh the page.");
    }

    if (socket.data.roomCode) {
      return sendError(socket, "You are already in a room. Leave it first.");
    }

    if (room.game) {
      return sendError(socket, "The game has already started. Ask the host for a new room.");
    }

    if (room.players.has(playerId)) {
      return sendError(socket, "You are already in this room. Try refreshing.");
    }

    if (room.players.size >= MAX_PLAYERS) {
      return sendError(socket, "This room is full. Maximum 4 players.");
    }

    name = String(name || "Player").trim().slice(0, 18) || "Player";

    const player = {
      id: playerId,
      name,
      ready: true,
      connected: true,
      socketId: socket.id
    };

    room.players.set(playerId, player);

    attachPlayer(socket, room, player);

    socket.emit("room:joined", publicRoom(room));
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

    socket.emit("room:joined", publicRoom(room));
    emitRoom(room);
  });

  // START GAME
  socket.on("game:start", game => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);

    if (!room) {
      return sendError(socket, "Join a room first.");
    }

    if (room.hostId !== playerId) {
      return sendError(socket, "Only the host can start a game.");
    }

    if (room.game) {
      return sendError(socket, "A game has already started.");
    }

    if (room.players.size < MIN_PLAYERS) {
      return sendError(socket, "At least 2 players are required.");
    }

    if (!games.includes(game)) {
      return sendError(socket, "Invalid game selected.");
    }

    room.game = game;
    resetRoomGame(room);

    emitRoom(room);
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
    if (room.state.moves[playerId]) return;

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
          [...room.players.values()].map(p => [
            p.name,
            moves[p.id]
          ])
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

    if (wins.some(c => c.every(i => s.board[i] === s.board[c[0]]))) {
      s.winner = s.turn;
      s.message = room.players.get(currentId).name + " wins!";
    } else if (s.board.every(Boolean)) {
      s.draw = true;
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

    if (!p || p.finished) return;

    input = input || {};

    p.gas = !!input.gas;
    p.brake = !!input.brake;

    if (input.left) p.lane = Math.max(0, p.lane - 1);
    if (input.right) p.lane = Math.min(3, p.lane + 1);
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

  // EXPLICIT LEAVE
  socket.on("room:leave", () => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);

    if (!room || !playerId) return;

    const player = room.players.get(playerId);

    if (player && player.socketId === socket.id) {
      removePlayer(room, playerId);
    }

    socket.leave(room.code);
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
      let place = Object.values(s.players)
        .filter(p => p.finished).length + 1;

      for (const [id, p] of Object.entries(s.players)) {
        if (p.finished) continue;

        const dt = 0.05;

        if (p.gas) {
          p.speed = Math.min(220, p.speed + 95 * dt);
        } else {
          p.speed = Math.max(0, p.speed - 28 * dt);
        }

        if (p.brake) {
          p.speed = Math.max(0, p.speed - 150 * dt);
        }

        p.distance += p.speed / 3.6 * dt;

        if (p.distance >= 1000) {
          p.distance = 1000;
          p.finished = true;
          p.place = place++;
        }
      }

      if (Object.values(s.players).every(p => p.finished)) {
        s.over = true;

        const winner = Object.entries(s.players)
          .sort((a, b) => a[1].place - b[1].place)[0];

        s.winner = winner
          ? room.players.get(winner[0])?.name
          : "Unknown";

        s.message = "Race finished! Winner: " + s.winner;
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

    io.to(room.code).emit("room:update", publicRoom(room));
  }
}, 50);

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Game Zone server running on port ${PORT}`);
});
