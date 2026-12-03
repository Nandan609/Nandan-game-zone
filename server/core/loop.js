// 20 Hz loop for games that need server-side animation (car racing, space shooter).
const R = require("./rooms");
const { GAMES } = require("../games");

function start() {
  setInterval(() => {
    for (const room of R.rooms.values()) {
      const g = room.game && GAMES[room.game];
      if (!g || !g.tick || !room.state || room.state.over) continue;
      g.tick(room, { emitRoom: R.emitRoom, io: R.io() });
      if (g.continuous) R.io().to(room.code).emit("room:update", R.publicRoom(room));
    }
  }, 50);
}

module.exports = { start };
