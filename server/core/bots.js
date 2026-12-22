// Computer players for Tic Tac Toe, Rock Paper Scissors, Ludo and UNO.
// Bots act through the SAME socket handlers humans use, so every rule is enforced exactly once.
const R = require("./rooms");
const { list } = require("../games");
const ludo = require("../games/ludo");

const vs = { id: "bot", data: {}, handlers: {}, emit() {}, join() {}, leave() {}, on(e, cb) { this.handlers[e] = cb; } };
let ready = false;
function init() {
  if (ready) return; ready = true;
  const ctx = { io: R.io(), rooms: R.rooms, getRoom: R.getRoom, getPlayerId: R.getPlayerId, sendError: R.sendError, emitRoom: R.emitRoom };
  for (const g of list) g.register(vs, ctx);
}
function act(room, bot, event, payload) {
  vs.data = { roomCode: room.code, playerId: bot.id };
  const h = vs.handlers[event];
  return h ? h(payload) : undefined;
}

const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function ticBest(board, me) {
  const opp = me === "X" ? "O" : "X";
  const win = (b, p) => LINES.some(l => l.every(i => b[i] === p));
  const mm = (b, turn, d) => {
    if (win(b, me)) return 10 - d; if (win(b, opp)) return d - 10; if (b.every(Boolean)) return 0;
    let best = turn === me ? -99 : 99;
    for (let i = 0; i < 9; i++) if (!b[i]) { b[i] = turn; const sc = mm(b, turn === me ? opp : me, d + 1); b[i] = ""; best = turn === me ? Math.max(best, sc) : Math.min(best, sc); }
    return best;
  };
  const free = [...Array(9).keys()].filter(i => !board[i]);
  if (Math.random() < 0.2) return free[Math.floor(Math.random() * free.length)];   // sometimes careless, so it can be beaten
  const b = board.slice(); let top = -99, picks = [];
  for (const i of free) { b[i] = me; const sc = mm(b, opp, 1); b[i] = ""; if (sc > top) { top = sc; picks = [i]; } else if (sc === top) picks.push(i); }
  return picks[Math.floor(Math.random() * picks.length)];
}

const pick = a => a[Math.floor(Math.random() * a.length)];
const BRAINS = {
  cricket(room, bot) {
    const s = room.state;
    if (!s || s.result) return false;
    const o = s.lastOutcome;   // hold the next ball while the slow-motion replay plays
    if (o && o.seq !== s.seenSeq) { s.seenSeq = o.seq; if (o.wicket || o.runs >= 4) s.holdUntil = Date.now() + 12500; }
    if (Date.now() < (s.holdUntil || 0)) return false;
    if (s.review && s.review.open) return false;   // umpire is checking a decision
    if (s.toss && s.toss.stage !== "done") return false;   // the toss comes first
    const humansOn = team => s.teams[team].some(id => { const p = room.players.get(id); return p && !p.bot && p.connected; });
    const batTeam = s.battingTeam, bowlTeam = 1 - s.battingTeam;
    if (s.teams[bowlTeam].includes(bot.id) && !s.pendingDelivery && !humansOn(bowlTeam)) {
      act(room, bot, "cricket:bowl", { style: pick(["fast", "off-spin", "leg-spin", "swing", "yorker", "bouncer", "good-length"]), pace: 55 + Math.floor(Math.random() * 40), line: pick(["leg", "middle", "off"]), length: pick(["full", "good", "short", "yorker"]) });
      return true;
    }
    if (s.teams[batTeam].includes(bot.id) && s.pendingDelivery && !humansOn(batTeam) && Date.now() - (s.lastDelivery ? s.lastDelivery.releaseAt : 0) > (s.lastDelivery && s.lastDelivery.flightMs ? s.lastDelivery.flightMs * 0.9 : 2400)) {
      act(room, bot, "cricket:shot", { direction: pick(["straight", "cover", "pull", "loft", "defend", "straight", "cover"]), power: 45 + Math.floor(Math.random() * 45), timing: 50 + Math.floor(Math.random() * 48), footwork: [] });
      return true;
    }
    return false;
  },
  car() { return false; },   // computer racers are driven inside server/games/car.js (20 Hz), not by this slow brain loop
  tic(room, bot) {
    const s = room.state;
    if (s.winner !== null || s.draw || s.active[s.turn] !== bot.id) return false;
    act(room, bot, "tic:move", ticBest(s.board, s.turn === 0 ? "X" : "O"));
    return true;
  },
  rps(room, bot) {
    const s = room.state;
    if (s.results || s.moves[bot.id]) return false;
    act(room, bot, "rps:move", ["rock", "paper", "scissors"][Math.floor(Math.random() * 3)]);
    return true;
  },
  ludo(room, bot) {
    const s = room.state;
    if (!s || s.winner || s.moving || s.turnOrder[s.turn] !== bot.id) return false;
    if (!s.rolled) { act(room, bot, "ludo:roll"); return true; }
    act(room, bot, "ludo:move", ludo.autoPick(s, bot.id));
    return true;
  },
  uno(room, bot) {
    const s = room.state, hand = s.hands[bot.id];
    if (!s || s.winner || !hand || s.order[s.turn] !== bot.id) return false;
    if (s.challenge) { act(room, bot, "uno:challenge", { yes: Math.random() < 0.35 }); return true; }
    const can = c => s.pending > 0 ? (s.rules.stack && c.v === s.pendingType) : (s.drawnId === null || c.id === s.drawnId) &&
      (c.c === "wild" ? (c.v === "wild4" ? (s.rules.challenge || !hand.some(x => x.c === s.color)) : true) : (c.c === s.color || c.v === s.top.v));
    const play = c => {
      if (hand.length === 2) act(room, bot, "uno:call");
      let color;
      if (c.c === "wild") {
        const n = {}; hand.forEach(x => { if (x.c !== "wild") n[x.c] = (n[x.c] || 0) + 1; });
        color = Object.keys(n).sort((a, b) => n[b] - n[a])[0] || ["red", "blue", "green", "yellow"][Math.floor(Math.random() * 4)];
      }
      act(room, bot, "uno:play", { cardId: c.id, color });
      return true;
    };
    if (s.drawnId !== null) { const c = hand.find(x => x.id === s.drawnId); if (c && can(c)) return play(c); act(room, bot, "uno:keep"); return true; }
    const playable = hand.filter(can);
    if (!playable.length) { act(room, bot, "uno:draw"); return true; }
    const weight = c => (c.c === "wild" ? 3 : 0) + (typeof c.v === "number" || /^\d$/.test(String(c.v)) ? 1 : 0);
    playable.sort((a, b) => weight(a) - weight(b));
    return play(playable[0]);
  }
};

function tick(room) {
  const brain = room.game && BRAINS[room.game];
  if (!brain || !room.state) return;
  init();
  const now = Date.now();
  for (const bot of room.players.values()) {
    if (!bot.bot) continue;
    if (bot.nextAt == null) bot.nextAt = now + 700 + Math.random() * 900;
    if (now < bot.nextAt) continue;
    let acted = false;
    try { acted = brain(room, bot); } catch (e) { console.error("bot error:", e.message); }
    bot.nextAt = acted ? now + 900 + Math.random() * 900 : null;
  }
}
module.exports = { tick, supports: id => !!BRAINS[id], GAMES_WITH_BOTS: Object.keys(BRAINS) };
