// TIC — server side for this game only.
// Interface used by server/core: { id, sizes, minStart, midJoin, fresh(room), register(socket, ctx), tick?(room, ctx), addPlayer?(room, id) }


module.exports = {
  id: "tic",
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
      board: Array(9).fill(""),
      turn: 0,
      active: rotatedIds.slice(0, 2),
      winner: null,
      winnerId: null,
      draw: false,
      message: "The first two players are playing. Others can watch."
    };
  }
  },

  register(socket, ctx) {
    const { io, rooms, getRoom, getPlayerId, sendError, emitRoom } = ctx;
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
  },
};
