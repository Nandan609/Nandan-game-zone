// LUDO — server side.
// Turn timers: the player must roll within TIME.roll and pick a token within TIME.move. When time runs out the
// server plays for them (auto roll / best token). Players who keep timing out, or whose phone is disconnected,
// get a short timer (TIME.away). The host can nudge or skip a player. If a player leaves, the match continues.
const TIME = { roll: 20000, move: 15000, away: 4000 };
const START = { red: 0, blue: 13, green: 26, yellow: 39 };
const R = () => require("../core/rooms");

function isAway(room, id) {
  const p = room.players.get(id);
  return !p || !p.connected || ((room.state.missed[id] || 0) >= 2);
}
function arm(room, phase) {
  const s = room.state, id = s.turnOrder[s.turn];
  const ms = isAway(room, id) ? TIME.away : TIME[phase];
  s.phase = phase;
  s.timerMs = ms;
  s.deadline = Date.now() + ms;
}
// How far a token moves: the dice value, or 12 on the "double six" bonus roll when that still fits.
function stepOf(s, pos) { return (s.bonus && pos >= 0 && pos + 12 <= 57) ? 12 : s.dice; }
function validTokens(s, id) {
  return s.players[id].tokens.map((pos, i) => (pos === -1 ? (s.rules.needSix ? s.dice === 6 : true) : pos + stepOf(s, pos) <= 57) ? i : -1).filter(i => i >= 0);
}
const teamOf = (s, id) => (s.teams || []).find(t => t.includes(id)) || [id];
function nextTurn(room) {
  const s = room.state;
  s.turn = (s.turn + 1) % s.turnOrder.length;
  s.rolled = false; s.dice = null; s.sixes = 0; s.bonus = false;
  arm(room, "roll");
}

function doRoll(room, playerId, auto) {
  const s = room.state;
  if (s.winner) return { ok: false, message: "The Ludo game has finished." };
  if (s.moving) return { ok: false, message: "Please wait for the token to finish moving." };
  const currentId = s.turnOrder[s.turn];
  if (!s.players[playerId]) return { ok: false, message: "Your player is not in this Ludo game. Rejoin the room." };
  if (playerId !== currentId) return { ok: false, message: `It is ${s.players[currentId]?.name || "another player's"} turn. Please wait.` };
  if (s.rolled) return { ok: false, message: "You already rolled. Select one of your tokens." };
  if (!auto) s.missed[playerId] = 0;

  s.dice = Math.floor(Math.random() * 6) + 1;
  s.rolled = true;
  s.sixes = s.dice === 6 ? (s.sixes || 0) + 1 : 0;
  s.bonus = !!(s.rules.doubleSix && s.sixes === 2);
  const canMove = validTokens(s, playerId).length > 0;
  s.lastAction = `${s.players[playerId].name} rolled ${s.dice}${auto ? " (auto)" : ""}${canMove ? ". Choose a token." : ". No valid move."}`;
  if (!canMove) {
    s.lastAction += " Turn passed.";
    nextTurn(room);
  } else arm(room, "move");
  return { ok: true, message: canMove ? "Dice rolled. Choose a token." : "No valid move. Turn passed." };
}

// Best token for an automatic move: capture > leave yard > reach home > furthest token.
function autoPick(s, id) {
  const options = validTokens(s, id);
  const me = s.players[id];
  let best = options[0], bestScore = -1;
  for (const i of options) {
    const pos = me.tokens[i], np = pos === -1 ? 0 : pos + stepOf(s, pos);
    let score = np;
    if (np === 57) score += 200;
    if (pos === -1) score += 120;
    if (np < 52 && !s.safeSquares.includes((START[me.color] + np) % 52)) {
      const g = (START[me.color] + np) % 52;
      for (const [oid, o] of Object.entries(s.players)) {
        if (oid === id) continue;
        if (o.tokens.some(p => p >= 0 && p < 52 && (START[o.color] + p) % 52 === g)) score += 300;
      }
    }
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best;
}

async function doMove(room, playerId, tokenIndex, auto) {
  const { rooms, emitRoom } = R();
  const s = room.state;
  if (!s || s.winner || s.moving) return;
  const currentId = s.turnOrder[s.turn];
  if (playerId !== currentId) return;
  if (!s.rolled || !Number.isInteger(tokenIndex) || tokenIndex < 0 || tokenIndex > 3) return;
  const player = s.players[playerId];
  if (!player) return;
  const oldPos = player.tokens[tokenIndex];
  let newPos;
  if (oldPos === -1) {
    if (s.rules.needSix && s.dice !== 6) return "You need a 6 to move a token out of the yard.";
    newPos = 0;
  } else {
    newPos = oldPos + stepOf(s, oldPos);
    if (newPos > 57) return "You need an exact roll to reach home.";
  }
  if (!auto) s.missed[playerId] = 0;

  const diceValue = s.dice;
  s.moving = true;
  s.deadline = 0;                                  // timer paused while the token walks
  const firstStep = oldPos === -1 ? 0 : oldPos + 1;
  for (let step = firstStep; step <= newPos; step++) {
    await new Promise(resolve => setTimeout(resolve, 210));
    if (rooms.get(room.code) !== room || room.state !== s || !s.players[playerId]) return;
    player.tokens[tokenIndex] = step;
    emitRoom(room);
  }

  let captured = false;
  if (newPos < 52) {
    const globalSquare = (START[player.color] + newPos) % 52;
    if (!s.safeSquares.includes(globalSquare)) {
      for (const [otherId, other] of Object.entries(s.players)) {
        if (otherId === playerId || teamOf(s, playerId).includes(otherId)) continue;     // no friendly fire in team mode
        const hitIndex = other.tokens.findIndex(pos => pos >= 0 && pos < 52 && (START[other.color] + pos) % 52 === globalSquare);
        if (hitIndex >= 0) {
          captured = true;
          s.captureEffect = { playerId: otherId, tokenIndex: hitIndex, attackerName: player.name, victimName: other.name };
          s.lastAction = `${player.name} caught ${other.name}'s token!`;
          emitRoom(room);
          await new Promise(resolve => setTimeout(resolve, 1100));
          if (rooms.get(room.code) !== room || room.state !== s) return;
          if (s.players[otherId]) other.tokens[hitIndex] = -1;
          s.captureEffect = null;
          emitRoom(room);
        }
      }
    }
  }

  s.moving = false;
  if (!s.players[playerId]) { emitRoom(room); return; }
  const finished = teamOf(s, playerId).every(id => s.players[id] && s.players[id].tokens.every(pos => pos === 57));
  if (finished) {
    s.winner = playerId; s.winnerTeam = s.teams ? teamOf(s, playerId) : null;
    s.lastAction = `${player.name} wins Ludo!`;
    s.deadline = 0;
    s.dice = null; s.rolled = false;
  } else {
    const extraTurn = diceValue === 6 || captured;
    s.lastAction = `${player.name} moved token ${tokenIndex + 1}${captured ? " and captured an opponent" : ""}${auto ? " (auto)" : ""}.${extraTurn ? " Roll again!" : ""}`;
    if (s.bonus && oldPos >= 0 && newPos - oldPos === 12) s.lastAction = `${player.name} used the double-six bonus: 12 steps!`;
    s.dice = null; s.rolled = false; s.bonus = false;
    if (!extraTurn) { s.turn = (s.turn + 1) % s.turnOrder.length; s.sixes = 0; }
    arm(room, "roll");
  }
  emitRoom(room);
}

module.exports = {
  id: "ludo",
  sizes: [2, 3, 4],
  minStart: 2,
  midJoin: true,
  continuous: false,
  TIME,

  fresh(room) {
    const ids = [...room.players.keys()];
    // Two players sit in opposite corners; 3 and 4 players use the standard clockwise colours.
    const colors = ids.length === 2 ? ["red", "green"] : ["red", "blue", "green", "yellow"];
    const players = {};
    ids.forEach((id, i) => {
      players[id] = { color: colors[i], tokens: [-1, -1, -1, -1], name: room.players.get(id)?.name || "Player" };
    });
    const s = {
      players, turnOrder: ids.slice(), turn: 0, dice: null, rolled: false, winner: null,
      lastAction: "Roll the dice. You need a 6 to bring a token out of the yard.",
      safeSquares: [0, 8, 13, 21, 26, 34, 39, 47],
      phase: "roll", deadline: 0, timerMs: TIME.roll, missed: {}, sixes: 0, bonus: false,
      rules: Object.assign({ needSix: true, doubleSix: false, team: false }, (room.rules || {}).ludo)
    };
    if (s.rules.team && ids.length === 4) s.teams = [[ids[0], ids[2]], [ids[1], ids[3]]];   // opposite corners are partners
    else s.rules.team = false;
    room.state = s;           // arm() reads room.state
    arm(room, "roll");
    return s;
  },

  register(socket, ctx) {
    const { getRoom, getPlayerId, sendError, emitRoom } = ctx;
    socket.on("ludo:roll", ack => {
      const reply = (ok, message) => {
        if (typeof ack === "function") ack({ ok, message });
        if (!ok) sendError(socket, message);
      };
      const room = getRoom(socket);
      if (!room || room.game !== "ludo" || !room.state) return reply(false, "Ludo room not found. Please rejoin the room.");
      const r = doRoll(room, getPlayerId(socket), false);
      if (r.ok) emitRoom(room);
      reply(r.ok, r.message);
    });
    socket.on("ludo:move", async tokenIndex => {
      const room = getRoom(socket);
      if (!room || room.game !== "ludo" || !room.state || room.state.winner) return;
      const s = room.state, id = getPlayerId(socket);
      if (id !== s.turnOrder[s.turn]) return sendError(socket, "Wait for your Ludo turn.");
      if (s.moving) return;
      const err = await doMove(room, id, tokenIndex, false);
      if (typeof err === "string") sendError(socket, err);
    });
  },

  // Runs 20x per second from the server loop.
  tick(room, ctx) {
    const s = room.state;
    if (!s || s.winner || s.moving || !s.deadline || Date.now() < s.deadline) return;
    const id = s.turnOrder[s.turn];
    if (!s.players[id]) return;
    s.missed[id] = (s.missed[id] || 0) + 1;
    const before = s.deadline;
    if (s.phase === "roll") {
      doRoll(room, id, true);
      s.lastAction = "⏱ " + s.players[id].name + " ran out of time. " + s.lastAction;
    } else {
      const pick = autoPick(s, id);
      doMove(room, id, pick, true);
    }
    if (s.deadline === before) arm(room, s.phase);
    ctx.emitRoom(room);
  },

  // HOST POWER: skip a player who is away.
  hostSkip(room) {
    const s = room.state;
    if (!s || s.winner || s.moving) return null;
    const id = s.turnOrder[s.turn], name = s.players[id].name;
    s.lastAction = "⏭ The host skipped " + name + "'s turn.";
    nextTurn(room);
    return "Host skipped " + name + "'s turn.";
  },

  // A player left: remove their tokens and carry on.
  removePlayer(room, id, name) {
    const s = room.state;
    const idx = s.turnOrder.indexOf(id);
    if (idx < 0) return;
    const wasCurrent = idx === s.turn;
    s.turnOrder.splice(idx, 1);
    delete s.players[id];
    delete s.missed[id];
    if (idx < s.turn) s.turn--;
    if (s.turn >= s.turnOrder.length) s.turn = 0;
    s.moving = false;                 // stops an unfinished token animation of the player who left
    s.captureEffect = null;
    if (wasCurrent) { s.rolled = false; s.dice = null; arm(room, "roll"); }
    s.lastAction = name + " left the game. Their tokens were removed.";
  },

  // Late joiner approved by the host.
  addPlayer(room, id) {
    const s = room.state;
    const taken = new Set(Object.values(s.players).map(p => p.color));
    const color = ["red", "blue", "green", "yellow"].find(c => !taken.has(c)) || "yellow";
    s.players[id] = { color, tokens: [-1, -1, -1, -1], name: room.players.get(id)?.name || "Player" };
    s.turnOrder.push(id);
    s.lastAction = s.players[id].name + " joined the game as " + color + ".";
  }
};

module.exports.autoPick = autoPick;
