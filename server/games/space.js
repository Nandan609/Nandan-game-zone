// SPACE — server side for this game only.
// Interface used by server/core: { id, sizes, minStart, midJoin, fresh(room), register(socket, ctx), tick?(room, ctx), addPlayer?(room, id) }


module.exports = {
  id: "space",
  sizes: [1, 2, 3, 4],
  minStart: 1,      // smallest number of players the host may start with
  midJoin: true,   // can new players join after the match started (host approval)?
  continuous: true,  // true: server ticks and broadcasts every 50 ms

  fresh(room) {
  const ids = [...room.players.keys()];
  const offset = ids.length
    ? (room.ticOffset || 0) % ids.length
    : 0;

  const rotatedIds = ids
    .slice(offset)
    .concat(ids.slice(0, offset));
  {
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
  },

  register(socket, ctx) {
    const { io, rooms, getRoom, getPlayerId, sendError, emitRoom } = ctx;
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
  },

  tick(room, ctx) {
    const s = room.state;
    if (!s || s.over) return;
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
  },

  // A pilot left: the squad continues without them.
  removePlayer(room, id, name) {
    const s = room.state;
    delete s.players[id];
    s.message = name + " left the squad.";
    if (!Object.keys(s.players).length) return { end: "Everyone left the mission." };
  },

  // Called when the host approves a late joiner. Adds that player to the running match state.
  addPlayer(room, id) {
    const s = room.state;
    const i = Object.keys(s.players).length;
    s.players[id] = { x: 55 + (i % 4) * 85, bullets: [], score: 0, health: 3, alive: true };
    s.message = "A new pilot joined the squad!";
  },
};
