// RPS — server side for this game only.
// Interface used by server/core: { id, sizes, minStart, midJoin, fresh(room), register(socket, ctx), tick?(room, ctx), addPlayer?(room, id) }


module.exports = {
  id: "rps",
  sizes: [2],
  minStart: 2,      // smallest number of players the host may start with
  midJoin: false,   // can new players join after the match started (host approval)?
  continuous: false,  // true: server ticks and broadcasts every 50 ms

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
      round: 1,
      moves: {},
      results: null,
      message: "Everyone choose Rock, Paper or Scissors."
    };
  }
  },

  register(socket, ctx) {
    const { io, rooms, getRoom, getPlayerId, sendError, emitRoom } = ctx;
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
  },
};
