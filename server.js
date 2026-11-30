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
const games = ["rps", "tic", "space", "car"];

function code() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}
function publicRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    game: room.game,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, ready: p.ready
    })),
    state: room.state
  };
}
function emitRoom(room) {
  io.to(room.code).emit("room:update", publicRoom(room));
}
function freshGame(game, room) {
  const ids = [...room.players.keys()];
  const offset = ids.length ? (room.ticOffset || 0) % ids.length : 0;
  const rotatedIds = ids.slice(offset).concat(ids.slice(0, offset));
  if (game === "rps") return { round: 1, moves: {}, results: null, message: "Everyone choose Rock, Paper or Scissors." };
  if (game === "tic") return { board: Array(9).fill(""), turn: 0, active: rotatedIds.slice(0, 2), winner: null, draw: false, message: "The first two players are playing. Others can watch." };
  if (game === "space") return {
    frame: 0, enemies: [], players: Object.fromEntries(ids.map((id, i) => [id, {
      x: 55 + i * 85, bullets: [], score: 0, health: 3, alive: true
    }])), over: false, message: "Co-op survival! Move left/right and fire together."
  };
  if (game === "car") return {
    over: false, winner: null, players: Object.fromEntries(ids.map((id, i) => [id, {
      lane: i, speed: 0, distance: 0, finished: false, place: null,
      color: ["#38bdf8", "#fb7185", "#facc15", "#4ade80"][i]
    }])), message: "Hold GAS to accelerate. Use LEFT/RIGHT to change lanes."
  };
}
function resetRoomGame(room) {
  room.state = freshGame(room.game, room);
}
function sendError(socket, message) {
  socket.emit("app:error", message);
}
function getRoom(socket) {
  const roomCode = socket.data.roomCode;
  return roomCode ? rooms.get(roomCode) : null;
}

io.on("connection", socket => {
  socket.on("room:create", ({ name }) => {
    name = String(name || "Player").trim().slice(0, 18) || "Player";
    let roomCode;
    do { roomCode = code(); } while (rooms.has(roomCode));
    const room = { code: roomCode, hostId: socket.id, game: null, players: new Map(), state: null, ticOffset: 0 };
    room.players.set(socket.id, { id: socket.id, name, ready: true });
    rooms.set(roomCode, room);
    socket.join(roomCode);
    socket.data.roomCode = roomCode;
    socket.emit("room:joined", publicRoom(room));
    emitRoom(room);
  });

  socket.on("room:join", ({ code: rawCode, name }) => {
    const roomCode = String(rawCode || "").toUpperCase().trim();
    const room = rooms.get(roomCode);
    if (!room) return sendError(socket, "Room not found. Check the 6-character code.");
    if (room.game) return sendError(socket, "This game has already started. Ask the host to create a fresh room for new players.");
    if (room.players.size >= MAX_PLAYERS) return sendError(socket, "This room is full (maximum 4 players).");
    if (socket.data.roomCode) return sendError(socket, "You are already in a room. Leave it first.");
    name = String(name || "Player").trim().slice(0, 18) || "Player";
    room.players.set(socket.id, { id: socket.id, name, ready: true });
    socket.join(roomCode);
    socket.data.roomCode = roomCode;
    socket.emit("room:joined", publicRoom(room));
    emitRoom(room);
  });

  socket.on("game:start", game => {
    const room = getRoom(socket);
    if (!room) return sendError(socket, "Join a room first.");
    if (room.hostId !== socket.id) return sendError(socket, "Only the room host can start a game.");
    if (!games.includes(game)) return;
    room.game = game;
    resetRoomGame(room);
    emitRoom(room);
  });

  socket.on("game:reset", () => {
    const room = getRoom(socket);
    if (!room) return;
    if (room.hostId !== socket.id) return sendError(socket, "Only the host can restart the game.");
    if (room.game === "tic" && room.players.size > 1) room.ticOffset = ((room.ticOffset || 0) + 1) % room.players.size;
    resetRoomGame(room);
    emitRoom(room);
  });

  socket.on("rps:move", move => {
    const room = getRoom(socket);
    if (!room || room.game !== "rps" || room.state.results) return;
    if (!["rock", "paper", "scissors"].includes(move)) return;
    room.state.moves[socket.id] = move;
    const count = room.players.size;
    if (Object.keys(room.state.moves).length === count) {
      const moves = room.state.moves;
      const values = Object.values(moves);
      const unique = [...new Set(values)];
      let winners = [];
      if (unique.length === 1 || unique.length === 3) {
        winners = unique.length === 1 ? [...room.players.keys()] : [];
      } else {
        const winningMove = unique.find(m =>
          (m === "rock" && unique.includes("scissors")) ||
          (m === "paper" && unique.includes("rock")) ||
          (m === "scissors" && unique.includes("paper"))
        );
        winners = [...room.players.keys()].filter(id => moves[id] === winningMove);
      }
      room.state.results = {
        moves: Object.fromEntries([...room.players.values()].map(p => [p.name, moves[p.id]])),
        winners: winners.map(id => room.players.get(id)?.name).filter(Boolean)
      };
      room.state.message = room.state.results.winners.length
        ? "Round complete! Winner: " + room.state.results.winners.join(", ")
        : "Round complete! It's a draw.";
    }
    emitRoom(room);
  });

  socket.on("rps:next", () => {
    const room = getRoom(socket);
    if (!room || room.game !== "rps" || !room.state.results) return;
    if (room.hostId !== socket.id) return sendError(socket, "Only the host can start the next round.");
    room.state.round++;
    room.state.moves = {};
    room.state.results = null;
    room.state.message = "Everyone choose Rock, Paper or Scissors.";
    emitRoom(room);
  });

  socket.on("tic:move", index => {
    const room = getRoom(socket);
    if (!room || room.game !== "tic" || room.state.winner || room.state.draw) return;
    const s = room.state;
    if (!Number.isInteger(index) || index < 0 || index > 8 || s.board[index]) return;
    const currentId = s.active[s.turn];
    if (socket.id !== currentId) return sendError(socket, "Wait for your turn.");
    s.board[index] = s.turn === 0 ? "X" : "O";
    const wins = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    if (wins.some(c => c.every(i => s.board[i] === s.board[c[0]]))) {
      s.winner = s.turn;
      s.message = room.players.get(currentId).name + " wins!";
    } else if (s.board.every(Boolean)) {
      s.draw = true; s.message = "It's a draw!";
    } else {
      s.turn = 1 - s.turn;
      s.message = room.players.get(s.active[s.turn]).name + "'s turn (" + (s.turn === 0 ? "X" : "O") + ").";
    }
    emitRoom(room);
  });

  socket.on("car:input", input => {
    const room = getRoom(socket);
    if (!room || room.game !== "car" || room.state.over) return;
    const p = room.state.players[socket.id];
    if (!p || p.finished) return;
    p.gas = !!input.gas; p.brake = !!input.brake;
    if (input.left) p.lane = Math.max(0, p.lane - 1);
    if (input.right) p.lane = Math.min(3, p.lane + 1);
  });

  socket.on("space:input", input => {
    const room = getRoom(socket);
    if (!room || room.game !== "space" || room.state.over) return;
    const p = room.state.players[socket.id];
    if (!p || !p.alive) return;
    if (input.left) p.x = Math.max(22, p.x - 18);
    if (input.right) p.x = Math.min(338, p.x + 18);
    if (input.shoot && p.bullets.length < 5) p.bullets.push({ x: p.x, y: 420 });
  });

  socket.on("room:leave", () => leaveRoom(socket));
  socket.on("disconnect", () => leaveRoom(socket));
});

function leaveRoom(socket) {
  const room = getRoom(socket);
  if (!room) return;
  room.players.delete(socket.id);
  if (room.state?.players) delete room.state.players[socket.id];
  if (room.state?.moves) delete room.state.moves[socket.id];
  socket.leave(room.code);
  socket.data.roomCode = null;
  if (!room.players.size) {
    rooms.delete(room.code);
    return;
  }
  if (room.hostId === socket.id) room.hostId = room.players.keys().next().value;
  if (room.game === "tic" && room.state?.active) {
    const remaining = [...room.players.keys()];
    room.state.active = remaining.slice(0, 2);
    room.state.board = Array(9).fill("");
    room.state.turn = 0; room.state.winner = null; room.state.draw = false;
  }
  emitRoom(room);
}

setInterval(() => {
  for (const room of rooms.values()) {
    const s = room.state;
    if (!s || s.over) continue;
    if (room.game === "car") {
      let place = Object.values(s.players).filter(p => p.finished).length + 1;
      for (const [id, p] of Object.entries(s.players)) {
        if (p.finished) continue;
        const dt = 0.05;
        if (p.gas) p.speed = Math.min(220, p.speed + 95 * dt);
        else p.speed = Math.max(0, p.speed - 28 * dt);
        if (p.brake) p.speed = Math.max(0, p.speed - 150 * dt);
        p.distance += p.speed / 3.6 * dt;
        if (p.distance >= 1000) {
          p.distance = 1000; p.finished = true; p.place = place++;
        }
      }
      if (Object.values(s.players).every(p => p.finished)) {
        s.over = true;
        const winner = Object.entries(s.players).sort((a,b) => a[1].place - b[1].place)[0];
        s.winner = winner ? room.players.get(winner[0])?.name : "Unknown";
        s.message = "Race finished! Winner: " + s.winner;
      }
    } else if (room.game === "space") {
      s.frame++;
      if (s.frame % 28 === 0) s.enemies.push({ x: 25 + Math.random() * 310, y: 0, hp: 1 });
      for (const e of s.enemies) e.y += 2.7;
      s.enemies = s.enemies.filter(e => e.y < 475);
      for (const [id, p] of Object.entries(s.players)) {
        if (!p.alive) continue;
        p.bullets.forEach(b => b.y -= 9);
        for (const b of p.bullets) {
          const hit = s.enemies.findIndex(e => Math.abs(e.x - b.x) < 22 && Math.abs(e.y - b.y) < 20);
          if (hit >= 0) { s.enemies.splice(hit, 1); b.y = -100; p.score++; }
        }
        p.bullets = p.bullets.filter(b => b.y > -10);
        const collision = s.enemies.findIndex(e => e.y > 405 && Math.abs(e.x - p.x) < 28);
        if (collision >= 0) {
          s.enemies.splice(collision, 1);
          p.health--; p.alive = p.health > 0;
        }
      }
      if (Object.values(s.players).every(p => !p.alive)) {
        s.over = true;
        s.message = "Team eliminated! Combined score: " + Object.values(s.players).reduce((n,p)=>n+p.score,0);
      }
      if (s.frame > 2400) {
        s.over = true;
        s.message = "You survived! Team score: " + Object.values(s.players).reduce((n,p)=>n+p.score,0);
      }
    }
    io.to(room.code).emit("room:update", publicRoom(room));
  }
}, 50);

const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () => console.log(`Game Zone server running on port ${PORT}`));
