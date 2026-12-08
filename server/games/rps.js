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
      wins: {},
      target: 2,            // first to this many round wins takes the match (best of 3)
      matchWinner: null,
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

      const st = room.state;
      for (const id of winners) st.wins[id] = (st.wins[id] || 0) + 1;
      const champ = winners.find(id => st.wins[id] >= st.target);
      if (champ) st.matchWinner = champ;
      room.state.message = room.state.results.winners.length
        ? "Round complete! Winner: " + room.state.results.winners.join(", ")
        : "Round complete! It's a draw.";
    }

    emitRoom(room);
  });

  // host picks how many round wins take the match: 1 (single round), 2 (best of 3) or 3 (best of 5)
  socket.on("rps:series", n => {
    const room = getRoom(socket);
    if (!room || room.game !== "rps" || room.hostId !== getPlayerId(socket)) return;
    if (![1, 2, 3].includes(Number(n))) return;
    room.state.target = Number(n); room.state.wins = {}; room.state.matchWinner = null;
    emitRoom(room);
  });

  socket.on("rps:next", () => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);

    if (!room || room.game !== "rps" || !room.state.results) return;

    if (room.hostId !== playerId) {
      return sendError(socket, "Only the host can start the next round.");
    }

    if (room.state.matchWinner) { room.state.wins = {}; room.state.matchWinner = null; room.state.round = 0; }
    room.state.round++;
    room.state.moves = {};
    room.state.results = null;
    room.state.message = "Everyone choose Rock, Paper or Scissors.";

    emitRoom(room);
  });
  },
};
