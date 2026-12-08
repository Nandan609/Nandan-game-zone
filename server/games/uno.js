// UNO — server side (2 to 6 players), standard 108-card deck.
//   Number cards 0-9, Skip, Reverse, Draw Two in 4 colours; Wild and Wild Draw Four.
//   Draw 1: if the card can be played you may play it or keep it. Wild Draw Four only when you hold no card
//   of the current colour. Say UNO at one card, otherwise another player can catch you (+2 cards).
//   Turn timer: when time runs out the player draws a card and the turn passes.
//   Round winner scores the card points left in the other hands (kept in room.meta.unoScores).
const COLORS = ["red", "yellow", "green", "blue"];
const TIME = { turn: 30000, away: 5000 };
const R = () => require("../core/rooms");

function buildDeck() {
  const deck = [];
  let id = 0;
  const add = (c, v) => deck.push({ id: id++, c, v });
  for (const c of COLORS) {
    add(c, "0");
    for (let n = 1; n <= 9; n++) { add(c, String(n)); add(c, String(n)); }
    for (const v of ["skip", "reverse", "draw2"]) { add(c, v); add(c, v); }
  }
  for (let i = 0; i < 4; i++) { add("wild", "wild"); add("wild", "wild4"); }
  return deck;
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const points = card => /^\d$/.test(card.v) ? Number(card.v) : card.c === "wild" ? 50 : 20;

function isAway(room, id) {
  const p = room.players.get(id);
  return !p || !p.connected || ((room.state.missed[id] || 0) >= 2);
}
function arm(room) {
  const s = room.state, id = s.order[s.turn];
  const ms = isAway(room, id) ? TIME.away : TIME.turn;
  s.timerMs = ms;
  s.deadline = Date.now() + ms;
}
function drawOne(s) {
  if (!s.draw.length) {                              // reshuffle the discard pile, keep the top card
    const top = s.discard.pop();
    s.draw = shuffle(s.discard);
    s.discard = [top];
  }
  return s.draw.pop() || null;
}
function giveCards(s, id, n) {
  for (let i = 0; i < n; i++) { const c = drawOne(s); if (c) s.hands[id].push(c); }
  if (s.hands[id].length > 2) s.called[id] = false;
}
function stepIndex(s, steps) {
  const n = s.order.length;
  return (((s.turn + s.dir * steps) % n) + n) % n;
}
function canPlay(s, id, card) {
  if (s.winner || s.challenge) return false;
  if (s.pending > 0) return !!s.rules.stack && card.v === s.pendingType;     // house rule: stack +2 on +2, +4 on +4
  if (s.drawnId !== null && card.id !== s.drawnId) return false;
  if (card.c === "wild") {
    if (card.v === "wild4") return s.rules.challenge || !s.hands[id].some(x => x.c === s.color);   // only when no card of the colour (or challengeable)
    return true;
  }
  return card.c === s.color || card.v === s.top.v;
}
function nameOf(room, id) { const p = room.players.get(id); return p ? p.name : "Player"; }

function startTurn(room, nextIdx) {
  const s = room.state;
  s.turn = nextIdx;
  s.drawnId = null;
  arm(room);
}

function playCard(room, id, cardId, color) {
  const s = room.state;
  const hand = s.hands[id];
  const card = hand.find(c => c.id === cardId);
  if (!card) return "That card is not in your hand.";
  if (!canPlay(s, id, card)) {
    return card.v === "wild4" ? "Wild Draw Four is only allowed when you have no card of the current colour." : "That card cannot be played now.";
  }
  if (card.c === "wild" && !COLORS.includes(color)) return "Choose a colour for the wild card.";

  if (s.unoPending && s.unoPending.id !== id) s.unoPending = null;   // nobody caught them in time
  s.missed[id] = 0;
  const hadColor = hand.some(x => x.c === s.color);                  // needed to judge a Wild Draw Four challenge
  hand.splice(hand.indexOf(card), 1);
  s.discard.push(card);
  s.top = card;
  s.color = card.c === "wild" ? color : card.c;
  s.lastPlay = { id, card, n: (s.lastPlay ? s.lastPlay.n : 0) + 1 };
  const name = nameOf(room, id);
  let msg = name + " played " + describe(card, s.color);

  if (hand.length === 1 && !s.called[id]) s.unoPending = { id };
  if (hand.length > 2) s.called[id] = false;

  let steps = 1;
  const victim = s.order[stepIndex(s, 1)];
  if (card.v === "skip") { steps = 2; msg += " — " + nameOf(room, victim) + " is skipped"; }
  else if (card.v === "reverse") {
    s.dir *= -1;
    if (s.order.length === 2) steps = 2;
    msg += " — direction reversed";
  } else if (card.v === "draw2") {
    if (s.rules.stack) { s.pending += 2; s.pendingType = "draw2"; msg += " — " + nameOf(room, victim) + " must stack a Draw Two or draw " + s.pending; }
    else { giveCards(s, victim, 2); steps = 2; msg += " — " + nameOf(room, victim) + " draws 2"; }
  } else if (card.v === "wild4") {
    if (s.rules.challenge) { s.challenge = { by: id, legal: !hadColor }; msg += " — " + nameOf(room, victim) + " may challenge!"; }
    else if (s.rules.stack) { s.pending += 4; s.pendingType = "wild4"; msg += " — " + nameOf(room, victim) + " must stack a Wild Draw Four or draw " + s.pending; }
    else { giveCards(s, victim, 4); steps = 2; msg += " — " + nameOf(room, victim) + " draws 4"; }
  }

  if (hand.length === 0) return finishRound(room, id, msg);
  if (s.rules.sevenZero && card.v === "7") {                          // house rule 7: swap hands (opponent with fewest cards)
    const others = s.order.filter(o => o !== id).sort((a, b) => s.hands[a].length - s.hands[b].length);
    if (others.length) { const t = others[0]; [s.hands[id], s.hands[t]] = [s.hands[t], s.hands[id]]; s.called[id] = s.called[t] = false; msg += " — swaps hands with " + nameOf(room, t); }
  } else if (s.rules.sevenZero && card.v === "0" && s.order.length > 1) {   // house rule 0: everybody passes their hand along
    const old = s.order.map(o => s.hands[o]);
    s.order.forEach((o, i) => { s.hands[s.order[(((i + s.dir) % s.order.length) + s.order.length) % s.order.length]] = old[i]; s.called[o] = false; });
    msg += " — all hands rotate";
  }
  s.message = msg + ".";
  startTurn(room, stepIndex(s, steps));
  return null;
}

function describe(card, color) {
  const names = { skip: "Skip", reverse: "Reverse", draw2: "Draw Two", wild: "Wild", wild4: "Wild Draw Four" };
  if (card.c === "wild") return names[card.v] + " (" + color + ")";
  return card.c + " " + (names[card.v] || card.v);
}

function finishRound(room, id, msg) {
  const s = room.state;
  let pts = 0;
  for (const [pid, h] of Object.entries(s.hands)) if (pid !== id) pts += h.reduce((a, c) => a + points(c), 0);
  const scores = (room.meta.unoScores ||= {});
  scores[id] = (scores[id] || 0) + pts;
  s.winner = id;
  s.roundPoints = pts;
  s.deadline = 0;
  s.unoPending = null;
  s.message = "🏆 " + nameOf(room, id) + " wins the round and scores " + pts + " points!";
  return null;
}

function resolveChallenge(room, yes) {
  const s = room.state, c = s.challenge, victim = s.order[s.turn];
  s.challenge = null;
  if (yes) {
    if (!c.legal) { giveCards(s, c.by, 4); s.message = "✅ Challenge won! " + nameOf(room, c.by) + " held a card of the colour and draws 4."; startTurn(room, s.turn); }
    else { giveCards(s, victim, 6); s.message = "❌ Challenge failed. " + nameOf(room, victim) + " draws 6."; startTurn(room, stepIndex(s, 1)); }
  } else { giveCards(s, victim, 4); s.message = nameOf(room, victim) + " accepts and draws 4."; startTurn(room, stepIndex(s, 1)); }
  return null;
}

function drawAction(room, id) {
  const s = room.state;
  if (s.challenge) return resolveChallenge(room, false);
  if (s.pending > 0) {
    giveCards(s, id, s.pending);
    s.message = nameOf(room, id) + " draws " + s.pending + " cards.";
    s.pending = 0; s.pendingType = null; s.missed[id] = 0;
    startTurn(room, stepIndex(s, 1));
    return null;
  }
  if (s.drawnId !== null) return "You already drew. Play that card or press Keep.";
  if (s.unoPending && s.unoPending.id !== id) s.unoPending = null;
  s.missed[id] = 0;
  const card = drawOne(s);
  if (!card) { startTurn(room, stepIndex(s, 1)); return null; }
  s.hands[id].push(card);
  if (s.hands[id].length > 2) s.called[id] = false;
  if (canPlay(s, id, card)) {
    s.drawnId = card.id;
    s.message = nameOf(room, id) + " drew a card and can play it.";
  } else {
    s.message = nameOf(room, id) + " drew a card.";
    startTurn(room, stepIndex(s, 1));
  }
  return null;
}

module.exports = {
  id: "uno",
  sizes: [2, 3, 4, 5, 6],
  minStart: 2,
  midJoin: true,
  continuous: false,
  TIME,

  fresh(room) {
    const ids = [...room.players.keys()];
    const draw = shuffle(buildDeck());
    const hands = {}, called = {}, missed = {};
    ids.forEach(id => { hands[id] = []; called[id] = false; missed[id] = 0; });
    for (let r = 0; r < 7; r++) for (const id of ids) hands[id].push(draw.pop());
    // opening card is always a plain number card
    let top = draw.pop();
    const back = [];
    while (!/^\d$/.test(top.v)) { back.push(top); top = draw.pop(); }
    draw.push(...back);
    shuffle(draw);
    room.meta.unoScores = room.meta.unoScores || {};
    const s = {
      order: ids, turn: 0, dir: 1, hands, called, missed, draw, discard: [top], top, color: top.c,
      drawnId: null, unoPending: null, winner: null, roundPoints: 0, lastPlay: null,
      rules: Object.assign({ stack: false, sevenZero: false, jumpIn: false, challenge: false }, (room.rules || {}).uno),
      pending: 0, pendingType: null, challenge: null,
      message: "Match starts! " + nameOf(room, ids[0]) + " goes first.", deadline: 0, timerMs: TIME.turn
    };
    room.state = s;
    arm(room);
    return s;
  },

  // Each player only ever sees their own cards (until the round is over).
  view(room, viewerId) {
    const s = room.state;
    const scores = room.meta.unoScores || {};
    const over = !!s.winner;
    return {
      order: s.order.map(id => ({
        id, name: nameOf(room, id), count: s.hands[id].length, called: !!s.called[id],
        away: isAway(room, id), score: scores[id] || 0, cards: over ? s.hands[id] : undefined
      })),
      me: viewerId && s.hands[viewerId] ? s.hands[viewerId] : [],
      turn: s.turn, turnId: s.order[s.turn], dir: s.dir, color: s.color, top: s.top,
      drawCount: s.draw.length, drawnId: s.drawnId,
      rules: s.rules, pending: s.pending, pendingType: s.pendingType, challenge: s.challenge ? { by: s.challenge.by } : null,
      unoPending: s.unoPending ? s.unoPending.id : null,
      winner: s.winner, roundPoints: s.roundPoints, lastPlay: s.lastPlay,
      message: s.message, deadline: s.deadline, timerMs: s.timerMs
    };
  },

  register(socket, ctx) {
    const { getRoom, getPlayerId, sendError, emitRoom } = ctx;
    const guard = () => {
      const room = getRoom(socket);
      const id = getPlayerId(socket);
      if (!room || room.game !== "uno" || !room.state || !room.state.hands[id]) return null;
      return { room, id, s: room.state };
    };
    const myTurn = g => {
      if (g.s.winner) { sendError(socket, "This round is over. The host can deal the next round."); return false; }
      if (g.s.order[g.s.turn] !== g.id) { sendError(socket, "Wait for your turn."); return false; }
      return true;
    };
    socket.on("uno:challenge", ({ yes } = {}) => {
      const g = guard(); if (!g || !myTurn(g)) return;
      if (!g.s.challenge) return sendError(socket, "There is nothing to challenge.");
      resolveChallenge(g.room, !!yes);
      emitRoom(g.room);
    });
    // house rule "jump-in": play an identical card (same colour and value) out of turn
    socket.on("uno:jump", ({ cardId } = {}) => {
      const g = guard(); if (!g || g.s.winner) return;
      const s = g.s, card = s.hands[g.id].find(c => c.id === Number(cardId));
      if (!s.rules.jumpIn) return sendError(socket, "Jump-in is not enabled in this room.");
      if (!card || card.c === "wild" || card.c !== s.top.c || card.v !== s.top.v) return sendError(socket, "Jump in only with an identical card.");
      if (s.challenge || s.pending > 0 || s.drawnId !== null || s.order[s.turn] === g.id) return sendError(socket, "You cannot jump in right now.");
      const old = s.turn; s.turn = s.order.indexOf(g.id);
      const err = playCard(g.room, g.id, card.id, undefined);
      if (err) { s.turn = old; return sendError(socket, err); }
      s.message = "⚡ JUMP-IN! " + s.message;
      emitRoom(g.room);
    });
    socket.on("uno:play", ({ cardId, color } = {}) => {
      const g = guard(); if (!g || !myTurn(g)) return;
      if (g.s.challenge) return sendError(socket, "Challenge the Wild Draw Four or press Draw to accept it.");
      const err = playCard(g.room, g.id, Number(cardId), color);
      if (err) return sendError(socket, err);
      emitRoom(g.room);
    });
    socket.on("uno:draw", () => {
      const g = guard(); if (!g || !myTurn(g)) return;
      const err = drawAction(g.room, g.id);
      if (err) return sendError(socket, err);
      emitRoom(g.room);
    });
    socket.on("uno:keep", () => {            // keep the drawn card and end the turn
      const g = guard(); if (!g || !myTurn(g)) return;
      if (g.s.drawnId === null) return sendError(socket, "Draw a card first.");
      g.s.message = nameOf(g.room, g.id) + " kept the card.";
      startTurn(g.room, stepIndex(g.s, 1));
      emitRoom(g.room);
    });
    socket.on("uno:call", () => {            // press UNO (allowed with 1 or 2 cards)
      const g = guard(); if (!g || g.s.winner) return;
      const n = g.s.hands[g.id].length;
      if (n > 2) return sendError(socket, "You can only call UNO with one or two cards left.");
      g.s.called[g.id] = true;
      if (g.s.unoPending && g.s.unoPending.id === g.id) g.s.unoPending = null;
      g.s.message = "📣 " + nameOf(g.room, g.id) + " shouts UNO!";
      emitRoom(g.room);
    });
    socket.on("uno:catch", () => {           // someone forgot to say UNO
      const g = guard(); if (!g || g.s.winner) return;
      const p = g.s.unoPending;
      if (!p || p.id === g.id) return sendError(socket, "Nobody to catch right now.");
      giveCards(g.s, p.id, 2);
      g.s.unoPending = null;
      g.s.message = "🚨 " + nameOf(g.room, g.id) + " caught " + nameOf(g.room, p.id) + " without UNO! +2 cards.";
      emitRoom(g.room);
    });
  },

  tick(room, ctx) {
    const s = room.state;
    if (!s || s.winner || !s.deadline || Date.now() < s.deadline) return;
    const id = s.order[s.turn];
    s.missed[id] = (s.missed[id] || 0) + 1;
    if (s.drawnId !== null) {
      s.message = "⏱ " + nameOf(room, id) + " ran out of time and kept the card.";
      startTurn(room, stepIndex(s, 1));
    } else if (s.challenge || s.pending > 0) {
      drawAction(room, id);
      s.message = "⏱ " + nameOf(room, id) + " ran out of time. " + s.message;
    } else {
      if (s.unoPending && s.unoPending.id !== id) s.unoPending = null;
      const card = drawOne(s);
      if (card) { s.hands[id].push(card); if (s.hands[id].length > 2) s.called[id] = false; }
      s.message = "⏱ " + nameOf(room, id) + " ran out of time and drew a card.";
      startTurn(room, stepIndex(s, 1));
    }
    ctx.emitRoom(room);
  },

  // HOST POWER: skip the player who is away (no penalty card).
  hostSkip(room) {
    const s = room.state;
    if (!s || s.winner) return null;
    const id = s.order[s.turn];
    s.message = "⏭ The host skipped " + nameOf(room, id) + "'s turn.";
    startTurn(room, stepIndex(s, 1));
    return "Host skipped " + nameOf(room, id) + "'s turn.";
  },

  // A player left: their cards go back to the bottom of the deck and the game continues.
  removePlayer(room, id, name) {
    const s = room.state;
    const idx = s.order.indexOf(id);
    if (idx < 0) return;
    const wasCurrent = idx === s.turn;
    s.draw = shuffle(s.draw.concat(s.hands[id]));
    delete s.hands[id]; delete s.called[id]; delete s.missed[id];
    if (s.unoPending && s.unoPending.id === id) s.unoPending = null;
    s.order.splice(idx, 1);
    if (idx < s.turn) s.turn--;
    if (s.turn >= s.order.length) s.turn = 0;
    if (s.winner === id) s.winner = null;
    if (wasCurrent) { s.drawnId = null; arm(room); }
    s.message = name + " left the game. Their cards went back into the deck.";
  },

  // Late joiner approved by the host: seven cards, plays after the last player.
  addPlayer(room, id) {
    const s = room.state;
    s.hands[id] = []; s.called[id] = false; s.missed[id] = 0;
    giveCards(s, id, 7);
    s.order.push(id);
    s.message = nameOf(room, id) + " joined the game with 7 cards.";
  }
};
