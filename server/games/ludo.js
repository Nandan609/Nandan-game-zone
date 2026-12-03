// LUDO — server side for this game only.
// Interface used by server/core: { id, sizes, minStart, midJoin, fresh(room), register(socket, ctx), tick?(room, ctx), addPlayer?(room, id) }


module.exports = {
  id: "ludo",
  sizes: [2, 3, 4],
  minStart: 2,      // smallest number of players the host may start with
  midJoin: true,   // can new players join after the match started (host approval)?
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
  },

  register(socket, ctx) {
    const { io, rooms, getRoom, getPlayerId, sendError, emitRoom } = ctx;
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
  },

  // Called when the host approves a late joiner. Adds that player to the running match state.
  addPlayer(room, id) {
    const s = room.state;
    const taken = new Set(Object.values(s.players).map(p => p.color));
    const color = ["red", "blue", "green", "yellow"].find(c => !taken.has(c)) || "yellow";
    s.players[id] = { color, tokens: [-1, -1, -1, -1], name: room.players.get(id)?.name || "Player" };
    s.turnOrder.push(id);
    s.lastAction = s.players[id].name + " joined the game as " + color + ".";
  },
};
