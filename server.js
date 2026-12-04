// Nandan Game Zone — entry point. Game rules live in server/games/*.js, room logic in server/core/*.js.
const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const R = require("./server/core/rooms");
const lobby = require("./server/core/lobby");
const chat = require("./server/core/chat");
const loop = require("./server/core/loop");
const { list: gameList } = require("./server/games");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
R.init(io);

app.get("/health", (req, res) => res.status(200).json({ ok: true, service: "nandan-game-zone" }));
app.use(express.static(path.join(__dirname, "public")));

io.on("connection", socket => {
  const ctx = {
    io, rooms: R.rooms, getRoom: R.getRoom, getPlayerId: R.getPlayerId,
    sendError: R.sendError, emitRoom: R.emitRoom
  };
  lobby.register(socket);   // create / join / start / change game / late-join approval
  chat.register(socket);
  for (const game of gameList) game.register(socket, ctx);  // one module per game
});

loop.start();

const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () => console.log(`Game Zone server running on port ${PORT}`));
