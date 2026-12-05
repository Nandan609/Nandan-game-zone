// 20 Hz loop for games that need server-side animation (car racing, space shooter), computer players and room cleanup.
const R = require("./rooms");
const bots = require("./bots");
const { GAMES } = require("../games");

let n = 0;
function start() {
  setInterval(() => {
    n++;
    for (const room of R.rooms.values()) {
      if (room.game && room.state) bots.tick(room);
      const g = room.game && GAMES[room.game];
      if (!g || !g.tick || !room.state || room.state.over) continue;
      g.tick(room, { emitRoom: R.emitRoom, io: R.io() });
      if (g.continuous) R.io().to(room.code).emit("room:update", R.publicRoom(room));
    }
    if (n % 100 === 0) {            // every 5 s: drop rooms nobody has been in for 15 minutes
      const now = Date.now();
      for (const room of R.rooms.values()) {
        const online = [...room.players.values()].some(p => !p.bot && p.connected);
        if (online) room.emptySince = null;
        else if (!room.emptySince) room.emptySince = now;
        else if (now - room.emptySince > 15 * 60000) R.rooms.delete(room.code);
      }
    }
  }, 50);
}
module.exports = { start };
