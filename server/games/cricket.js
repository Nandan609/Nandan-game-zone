// CRICKET — server side for this game only.
// Interface used by server/core: { id, sizes, minStart, midJoin, fresh(room), register(socket, ctx), tick?(room, ctx), addPlayer?(room, id) }

// ---- the toss: one team calls heads or tails (the other team gets the opposite side), the coin is flipped,
// and the team that wins the toss chooses to bat or bowl first. Nothing else can start before it is done.
// Live run phases (closures that finish the ball once the batters have run). Not part of the sent state.
const RUN_PHASES = new Map();
const LEG_MS = 1100, DIVE_LEG_MS = 850;
const TOSS_CALL_MS = 25000, TOSS_FLIP_MS = 3000, TOSS_CHOOSE_MS = 25000;
const hasHumans = (room, team) => ((room.state && room.state.teams[team]) || []).some(id => { const p = room.players.get(id); return p && !p.bot && p.connected; });
function startFlip(room, call) {
  const s = room.state, t = s.toss;
  t.call = call;
  t.result = Math.random() < 0.5 ? "heads" : "tails";
  t.winner = t.result === call ? t.caller : 1 - t.caller;
  t.stage = "flip"; t.flipAt = Date.now(); t.deadline = 0;
  s.lastEvent = `🪙 ${s.teamNames[t.caller]} called ${call.toUpperCase()}. The coin is in the air…`;
}
function finishToss(room, choice) {
  const s = room.state, t = s.toss;
  t.choice = choice === "bowl" ? "bowl" : "bat"; t.stage = "done"; t.deadline = 0;
  s.firstBat = t.choice === "bat" ? t.winner : 1 - t.winner;
  s.battingTeam = s.firstBat;
  s.lastEvent = `🪙 It's ${t.result.toUpperCase()}! ${s.teamNames[t.winner]} won the toss and chose to ${t.choice} first. ${s.overs}-over match. Name your teams, then start!`;
}

module.exports = {
  id: "cricket",
  sizes: [2, 3, 4, 5, 6],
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
    const teamSize = Math.ceil(ids.length / 2);
    const teams = [ids.slice(0, teamSize), ids.slice(teamSize)];
    const overs = Number(((room.rules || {}).cricket || {}).overs) || 2;
    const caller = Math.floor(Math.random() * 2);   // the team whose captain calls heads or tails
    const names = ["Thunder Strikers", "Royal Challengers"];
    return {
      toss: { stage: "call", caller, call: null, result: null, winner: null, choice: null, flipAt: 0, deadline: Date.now() + TOSS_CALL_MS, since: Date.now() }, firstBat: 0, overs,
      teamNames: ["Thunder Strikers", "Royal Challengers"],
      teams,
      innings: 1,
      battingTeam: 0,
      balls: 0,
      totalBalls: overs * 6,
      runs: [0, 0],
      wickets: [0, 0],
      target: null,
      strikerIndex: 0,
      bowlerStyle: "fast",
      pace: 70,
      line: "middle",
      length: "good",
      pendingDelivery: false,
      freeHit: false,
      lastDelivery: null,
      lastOutcome: null,
      lastEvent: `🪙 Toss time! ${names[caller]}, call heads or tails. ${overs}-over match.`,
      result: null,
      overHistory: [[], []],
      milestones: { 50: false, 100: false },
      lastShotAt: 0,
      reviewsLeft: [2, 2],     // DRS reviews each team has
      review: null,            // { open, until, kind, team } while a wicket can still be reviewed
      _drs: null               // private: pre-decided third-umpire verdict (hidden from clients by view())
    };
  }
  },

  // Toss timers: a team that does not answer (or has no human) is decided automatically.
  tick(room, ctx) {
    const s = room.state;
    if (!s || !s.toss || s.toss.stage === "done") return;
    const t = s.toss, now = Date.now();
    if (t.stage === "call" && (now > t.deadline || (now - t.since > 1500 && !hasHumans(room, t.caller)))) { startFlip(room, Math.random() < 0.5 ? "heads" : "tails"); ctx.emitRoom(room); }
    else if (t.stage === "flip" && now >= t.flipAt + TOSS_FLIP_MS) {
      t.stage = "choose"; t.deadline = now + TOSS_CHOOSE_MS; t.since = now;
      s.lastEvent = `🪙 It's ${t.result.toUpperCase()}! ${s.teamNames[t.winner]} won the toss. Bat or bowl first?`;
      ctx.emitRoom(room);
    } else if (t.stage === "choose" && (now > t.deadline || (now - t.since > 1500 && !hasHumans(room, t.winner)))) { finishToss(room, Math.random() < 0.5 ? "bat" : "bowl"); ctx.emitRoom(room); }
  },

  // Clients never see the hidden third-umpire verdict.
  view(room) {
    const { _drs, ...rest } = room.state || {};
    return rest;
  },

  register(socket, ctx) {
    const { io, rooms, getRoom, getPlayerId, sendError, emitRoom } = ctx;
  // Innings-end / match-end checks. Called right after a ball, or after the DRS window closes.
  function settle(room) {
    const s = room.state;
    if (!s || s.result) return;
    s.review = null; s._drs = null;
    const inningsDone = s.balls >= s.totalBalls || s.wickets[s.battingTeam] >= 10;
    if (s.innings === 2 && s.target !== null && s.runs[s.battingTeam] >= s.target) {
      s.result = `${s.teamNames[s.battingTeam]} win by ${10 - s.wickets[s.battingTeam]} wickets!`;
      s.lastEvent += " MATCH WON!";
    } else if (inningsDone) {
      if (s.innings === 1) {
        s.target = s.runs[s.firstBat] + 1;
        s.innings = 2;
        s.battingTeam = 1 - s.firstBat;
        s.balls = 0;
        s.pendingDelivery = false;
        s.freeHit = false;
        s.milestones = { 50: false, 100: false };
        s.lastDelivery = null;
        s.lastEvent += ` INNINGS BREAK! ${s.teamNames[s.battingTeam]} need ${s.target} runs.`;
      } else {
        const a = s.runs[0], b = s.runs[1];
        s.result = a === b ? "Match tied!" : `${s.teamNames[a > b ? 0 : 1]} win the match!`;
        s.lastEvent += " FULL TIME!";
      }
    }
    emitRoom(room);
  }

  // The ball went past the bat: dot ball (no runs, no wicket).
  function missBall(room) {
    const s = room.state;
    if (!s || s.result || !s.pendingDelivery) return;
    s.freeHit = false;
    const outcome = {
      runs: 0, missed: true, text: "MISSED! The ball beat the bat. DOT BALL.", timing: "MISS", umpire: null,
      animation: { direction: "defend", angle: 0, power: 0, height: 0, running: 0, distance: 0, timing: "MISS", dismissal: null, footwork: [] }
    };
    outcome.seq = (s.shotSeq = (s.shotSeq || 0) + 1);
    s.balls++;
    if (s.lastBowler) { const w = ((s.pstats ||= {})[s.lastBowler] ||= { runs: 0, balls: 0, fours: 0, sixes: 0, wkts: 0, conc: 0, bowled: 0, team: s.teams[0].includes(s.lastBowler) ? 0 : 1 }); w.bowled++; }
    outcome.bowler = s.lastBowler || null;
    s.lastShotAt = Date.now();
    s.overHistory[s.battingTeam].push("0");
    s.pendingDelivery = false;
    s.lastOutcome = outcome;
    s.lastEvent = "🏏 " + outcome.text;
    settle(room);
  }

  // TOSS: the calling team picks heads or tails; the other team automatically gets the other side.
  socket.on("cricket:toss-call", data => {
    const room = getRoom(socket);
    if (!room || room.game !== "cricket") return;
    const s = room.state, t = s.toss, pid = getPlayerId(socket);
    if (!t || t.stage !== "call") return;
    if (!s.teams[t.caller].includes(pid)) return sendError(socket, "Only " + s.teamNames[t.caller] + " can call the toss.");
    const call = data && data.call === "tails" ? "tails" : data && data.call === "heads" ? "heads" : null;
    if (!call) return;
    startFlip(room, call);
    emitRoom(room);
  });
  // After the coin lands, the winning team chooses to bat or bowl first.
  socket.on("cricket:toss-choose", data => {
    const room = getRoom(socket);
    if (!room || room.game !== "cricket") return;
    const s = room.state, t = s.toss, pid = getPlayerId(socket);
    if (!t || t.stage !== "choose") return;
    if (!s.teams[t.winner].includes(pid)) return sendError(socket, "Only " + s.teamNames[t.winner] + " can choose.");
    const c = data && data.choice;
    if (c !== "bat" && c !== "bowl") return;
    finishToss(room, c);
    emitRoom(room);
  });

  // CRICKET: every team names itself (the opposite team names theirs).
  socket.on("cricket:team-name", data => {
    const room = getRoom(socket);
    if (!room || room.game !== "cricket") return;
    const s = room.state, pid = getPlayerId(socket);
    const team = Number(data?.team);
    if (![0, 1].includes(team) || !s.teams[team].includes(pid)) return sendError(socket, "You can only name your own team.");
    if (s.balls > 0 || s.innings > 1) return sendError(socket, "Team names are locked once the match starts.");
    const name = String(data?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 22);
    if (!name) return sendError(socket, "Please type a team name.");
    if (name.toLowerCase() === String(s.teamNames[1 - team]).toLowerCase()) return sendError(socket, "The other team already uses that name.");
    s.teamNames[team] = name;
    s.lastEvent = name + " is ready to play!";
    emitRoom(room);
  });

  socket.on("cricket:team-names", names => {
    const room = getRoom(socket);
    if (!room || room.game !== "cricket" || room.hostId !== getPlayerId(socket)) return;
    const s = room.state;
    const clean = Array.isArray(names) ? names : [];
    s.teamNames = [
      String(clean[0] || "Thunder Strikers").trim().slice(0, 22) || "Thunder Strikers",
      String(clean[1] || "Royal Challengers").trim().slice(0, 22) || "Royal Challengers"
    ];
    s.lastEvent = "Teams are ready. Let the match begin!";
    emitRoom(room);
  });

  socket.on("cricket:bowl", choice => {
    const room = getRoom(socket);
    if (!room || room.game !== "cricket" || room.state.result) return;
    const s = room.state;
    if (s.toss && s.toss.stage !== "done") return sendError(socket, "Finish the toss first.");
    const bowlingTeam = 1 - s.battingTeam;
    if (!s.teams[bowlingTeam].includes(getPlayerId(socket))) return sendError(socket, "Only the bowling team can choose the delivery.");
    if (s.review && s.review.open) return sendError(socket, "Umpire is checking the last decision. Wait for it.");
    if (s.run) return sendError(socket, "The batters are still running. Wait for the ball to end.");
    if (s.pendingDelivery) return sendError(socket, "The bowler has already delivered this ball.");
    const styles = ["fast", "off-spin", "leg-spin", "swing", "yorker", "bouncer", "good-length"];
    const lines = ["leg", "middle", "off"];
    const lengths = ["yorker", "full", "good", "short", "bouncer"];
    s.bowlerStyle = styles.includes(choice?.style) ? choice.style : "fast";
    s.pace = Math.max(35, Math.min(100, Number(choice?.pace) || 70));
    s.line = lines.includes(choice?.line) ? choice.line : "middle";
    s.length = lengths.includes(choice?.length) ? choice.length : (
      s.bowlerStyle === "yorker" ? "yorker" :
      s.bowlerStyle === "bouncer" ? "bouncer" : "good"
    );
    s.lastBowler = getPlayerId(socket);
    s.pendingDelivery = true;
    const flightMs = Math.round(3200 - s.pace * 9);   // same flight time the browsers animate
    s.lastDelivery = {
      style: s.bowlerStyle, pace: s.pace, line: s.line, length: s.length,
      releaseAt: Date.now(), flightMs
    };
    // The batter must hit while the ball is within reach. If the ball goes past, it is a dot ball.
    const myDelivery = s.lastDelivery;
    setTimeout(() => {
      if (room.state === s && s.lastDelivery === myDelivery && s.pendingDelivery && !s.result) missBall(room);
    }, Math.round(flightMs * 1.28) + 650);
    s.lastOutcome = null;
    s.lastEvent = `${s.bowlerStyle.toUpperCase().replace("-", " ")} · ${s.pace}% pace · ${s.line} line · ${s.length} length. Batter, play!`;
    emitRoom(room);
  });

  socket.on("cricket:shot", shot => {
    const room = getRoom(socket);
    if (!room || room.game !== "cricket" || room.state.result) return;
    const s = room.state;
    if (s.toss && s.toss.stage !== "done") return sendError(socket, "Finish the toss first.");
    const batterId = getPlayerId(socket);
    if (!s.teams[s.battingTeam].includes(batterId)) return sendError(socket, "Only the batting team can play this shot.");
    if (!s.pendingDelivery) return sendError(socket, "Wait for the bowler to deliver.");
    if (Date.now() - (s.lastShotAt || 0) < 350) return sendError(socket, "Wait for the next delivery.");
    // The shot only counts while the ball is within reach of the bat.
    const del = s.lastDelivery;
    if (del && del.flightMs) {
      const el = Date.now() - del.releaseAt;
      if (el < 0.70 * del.flightMs - 250) return sendError(socket, "Too early! Wait until the ball reaches you.");
      if (el > 1.28 * del.flightMs + 500) return sendError(socket, "Too late! The ball has gone past.");
    }
    const directions = ["defend", "straight", "cover", "pull", "loft", "left", "right", "back"];
    const direction = directions.includes(shot?.direction) ? shot.direction : "straight";
    const power = Math.max(1, Math.min(100, Number(shot?.power) || 65));
    const risky = !!shot?.risky;   // go for the extra run: more runs, more run-out danger
    const timing = Math.max(0, Math.min(100, Number(shot?.timing) || 55));
    const delivery = s.lastDelivery || { style: "fast", pace: 70, line: "middle", length: "good" };
    const pace = delivery.pace;
    const timingGrade = timing >= 88 ? "PERFECT" : timing >= 62 ? "GOOD" : "POOR";
    const stylePenalty = ["yorker", "bouncer"].includes(delivery.style) ? 0.12 :
      delivery.style.includes("spin") ? 0.07 : delivery.style === "swing" ? 0.06 : 0;
    const mistime = timing < 42;
    const attack = !["defend"].includes(direction) && power >= 25;
    const contact = Math.max(0.12, Math.min(1, (timing / 100) * (1 - pace / 450) + (attack ? 0.18 : 0.08)));
    const wicketChance = 0.025 + stylePenalty + (pace / 100) * 0.045 +
      (delivery.length === "yorker" ? 0.055 : 0) +
      (delivery.length === "bouncer" && direction !== "pull" ? 0.055 : 0) +
      (mistime ? 0.13 : 0) - (direction === "defend" ? 0.015 : 0);
    const roll = Math.random();
    let outcome, startRun = 0;
    const wideChance = (delivery.line === "leg" || delivery.line === "off") ? 0.035 : 0.008;
    const noBallChance = pace >= 90 ? 0.025 : 0.008;
    if (Math.random() < wideChance) {
      outcome = { runs: 1, extra: "wide", text: "WIDE BALL! One extra run. Bowl again." };
    } else if (Math.random() < noBallChance) {
      outcome = { runs: 1, extra: "no-ball", text: "NO BALL! Free hit opportunity next delivery." };
      s.freeHit = true;
    } else if (s.freeHit) {
      s.freeHit = false;
      if (roll < wicketChance && !["caught", "bowled"].includes(direction)) {
        outcome = { runs: 0, wicket: true, dismissal: "run-out", text: "RUN OUT! The free hit ends in a run out." };
      }
    }
    if (!outcome && roll < wicketChance) {
      const lbw = ["yorker", "full", "good"].includes(delivery.length) && delivery.line === "middle" && Math.random() < 0.32;
      const caught = attack && timing < 75 && Math.random() < 0.58;
      const cb = caught && ["straight", "defend", "back"].includes(direction) && Math.random() < 0.4;   // returns to the bowler
      outcome = { runs: 0, wicket: true, dismissal: lbw ? "lbw" : cb ? "caught-bowled" : caught ? "caught" : "bowled",
        text: lbw ? "LBW! Trapped right in front!" : cb ? "CAUGHT AND BOWLED! The bowler takes a sharp return catch!" : caught ? "CAUGHT! A sharp catch in the deep!" : "BOWLED! The stumps are shattered!" };
    } else if (!outcome && (direction === "defend" || power < 20)) {
      outcome = { runs: timing >= 62 && Math.random() < 0.3 ? 1 : 0, text: "Solid defensive stroke." };
    } else if (!outcome) {
      const boundaryChance = (timing / 100) * (power / 100) * (direction === "loft" ? 0.78 : 0.62);
      const sixChance = boundaryChance * (direction === "loft" ? 0.62 : 0.35);
      if (timing >= 84 && power >= 66 && Math.random() < sixChance) {
        outcome = { runs: 6, text: "SIX! Launched high into the stands!" };
      } else if (timing >= 60 && power >= 43 && Math.random() < boundaryChance) {
        outcome = { runs: 4, text: "FOUR! Races away to the boundary!" };
      } else {
        // The ball is in the gap. How many runs the field allows is decided here; the batters now have to RUN for them by hand.
        const max = timing >= 70 ? 3 : 2;
        const available = Math.floor(Math.random() * (max + 1));
        if (available === 0) outcome = { runs: 0, text: "Dot ball. Good fielding." };
        else { startRun = available; outcome = { runs: 0, text: "In the gap!" }; }
      }
    }
    const conclude = (outcome, fromRun) => {
      const angleByShot = { left: -1, cover: -0.72, straight: 0, loft: 0, pull: 0.82, right: 1, back: 0.35, defend: 0 };
      outcome = outcome || { runs: 0, text: "Dot ball." };
      if (fromRun) outcome.afterRun = true;
      outcome.animation = {
        direction, angle: angleByShot[direction] ?? 0, power,
        height: outcome.runs === 6 ? 19 : outcome.runs === 4 ? 4.2 : Math.max(1.2, contact * 5),
        running: outcome.running || 0,
        distance: outcome.runs === 6 ? 34 : outcome.runs === 4 ? 27 : 8 + (outcome.running || outcome.runs) * 5,
        timing: timingGrade, dismissal: outcome.dismissal || null,
        footwork: Array.isArray(shot?.footwork) ? shot.footwork.filter(k => ["left","right","forward","back"].includes(k)).slice(0,4) : []
      };
      if (fromRun && outcome._hit) { outcome.animation.angle = outcome._hit.angle; outcome.animation.distance = outcome._hit.distance; outcome.animation.height = outcome._hit.height; delete outcome._hit; }
      outcome.timing = timingGrade;
      outcome.seq = (s.shotSeq = (s.shotSeq || 0) + 1);   // lets clients tell a new ball from a re-send of the same state
      outcome.umpire = outcome.wicket ? "out" : outcome.runs === 6 ? "six" : outcome.runs === 4 ? "four" :
        outcome.extra === "wide" ? "wide" : outcome.extra === "no-ball" ? "no-ball" : null;
      // player stats (for commentary and Man of the Match)
      outcome.batter = batterId; outcome.bowler = s.lastBowler || null;
      { const ps = id => (s.pstats ||= {})[id] || (s.pstats[id] = { runs: 0, balls: 0, fours: 0, sixes: 0, wkts: 0, conc: 0, bowled: 0, team: s.teams[0].includes(id) ? 0 : 1 });
        if (batterId) { const b = ps(batterId); b.runs += outcome.runs; if (!outcome.extra) b.balls++; if (outcome.runs === 4) b.fours++; if (outcome.runs === 6) b.sixes++; }
        if (s.lastBowler) { const w = ps(s.lastBowler); w.conc += outcome.runs; if (!outcome.extra) w.bowled++; if (outcome.wicket && outcome.dismissal !== "run-out") w.wkts++; } }
      if (!outcome.extra) s.balls++;
      s.lastShotAt = Date.now();
      if (outcome.wicket) s.wickets[s.battingTeam]++;
      s.runs[s.battingTeam] += outcome.runs;
      s.overHistory[s.battingTeam].push(outcome.wicket ? "W" : outcome.extra === "wide" ? "Wd" : outcome.extra === "no-ball" ? "Nb" : String(outcome.runs));
      s.pendingDelivery = false;
      s.lastOutcome = outcome;
      s.lastEvent = `${timingGrade} TIMING · ${outcome.text}`;
      if (outcome.runs === 4) s.lastEvent += " Crowd and cheer squad celebrate!";
      if (outcome.runs === 6) s.lastEvent += " MASSIVE SIX! Stadium erupts!";
      if (outcome.wicket) s.lastEvent += " Wicket celebration!";
      const battingScore = s.runs[s.battingTeam];
      if (battingScore >= 50 && !s.milestones[50]) {
        s.milestones[50] = true;
        s.lastEvent += " TEAM MILESTONE: 50 RUNS!";
      }
      if (battingScore >= 100 && !s.milestones[100]) {
        s.milestones[100] = true;
        s.lastEvent += " TEAM MILESTONE: 100 RUNS!";
      }
      // DRS: the batting team may challenge a dismissal for a few seconds. The innings only settles after that window.
      const reviewable = outcome.wicket && ["lbw", "caught", "caught-bowled", "run-out"].includes(outcome.dismissal) && s.reviewsLeft[s.battingTeam] > 0;
      if (reviewable) {
        const overturnChance = { lbw: 0.38, caught: 0.28, "caught-bowled": 0.22, "run-out": 0.3 }[outcome.dismissal];
        const overturn = Math.random() < overturnChance;
        const umpiresCall = outcome.dismissal === "lbw" && !overturn && Math.random() < 0.35;
        s._drs = { overturn, umpiresCall, dismissal: outcome.dismissal };
        s.review = { open: true, until: Date.now() + 9000, kind: outcome.dismissal, team: s.battingTeam };
        s.lastEvent += " OUT given! The batting team may REVIEW.";
        emitRoom(room);
        const myDrs = s._drs;
        setTimeout(() => {
          if (room.state === s && s._drs === myDrs && s.review && s.review.open && !s.result) {
            s.lastEvent += " No review taken. Decision stands.";
            settle(room);
          }
        }, 9300);
        return;
      }
      settle(room);
    };
    // ---- manual running: the hit is played, then the batters run (RUN / DIVE buttons) until the fielder's throw arrives ----
    if (startRun) {
      s.pendingDelivery = false;
      const interim = { runs: 0, inPlay: true, text: "In the gap! Run for it!", timing: timingGrade, umpire: null,
        animation: { direction, angle: ({ left: -1, cover: -0.72, straight: 0, loft: 0, pull: 0.82, right: 1, back: 0.35, defend: 0 })[direction] ?? 0, power, height: Math.max(1.2, contact * 5), running: 0, distance: 8 + startRun * 5, timing: timingGrade, dismissal: null,
          footwork: Array.isArray(shot?.footwork) ? shot.footwork.filter(k => ["left","right","forward","back"].includes(k)).slice(0,4) : [] } };
      interim.seq = (s.shotSeq = (s.shotSeq || 0) + 1);
      const startAt = Date.now(), humansBat = s.teams[s.battingTeam].filter(id => { const p = room.players.get(id); return p && !p.bot && p.connected; });
      s.lastShotAt = startAt;
      s.lastOutcome = interim;
      s.run = { id: interim.seq, available: startRun, startAt, retAt: startAt + 900 + startRun * 1150, legs: [], call: null, needBoth: humansBat.length >= 2, auto: humansBat.length === 0 };
      s.lastEvent = `${timingGrade} TIMING · Hit into the gap! Run for it (up to ${startRun})` + (s.run.needBoth ? " — both batters must press RUN." : ".");
      RUN_PHASES.set(room.code, { s, conclude, hitAnim: interim.animation });
      emitRoom(room);
      const wait = s.run.auto ? 1700 : (s.run.retAt - startAt) + 600;
      setTimeout(() => finishRun(room, s), wait);
      return;
    }
    conclude(outcome, false);
  });

  // The fielder's throw has arrived: count the runs the batters made, or give a run out.
  function finishRun(room, s) {
    const rec = RUN_PHASES.get(room.code);
    if (!rec || rec.s !== s || room.state !== s || !s.run || s.result) return;
    const run = s.run, a = run.available;
    let runs = 0, out = false, dive = false, extraTry = false;
    if (run.auto) {            // computer batters run perfectly, with a small danger on long runs
      runs = a; out = Math.random() < [0, 0.05, 0.11, 0.2][Math.min(3, a)];
      if (out) runs = a - 1;
    } else {
      run.legs.forEach((leg, i) => {
        if (out) return;
        const k = i + 1, grace = leg.dive ? 350 : 0;
        if (leg.dive) dive = true;
        let safe = leg.end <= run.retAt + grace;
        if (k > a) { extraTry = true; safe = safe && (leg.dive ? Math.random() < 0.55 : Math.random() < 0.15); }
        if (safe) runs++; else out = true;
      });
    }
    RUN_PHASES.delete(room.code);
    s.run = null;
    let outcome;
    if (out) outcome = { runs, running: runs + 1, wicket: true, dismissal: "run-out", dive, text: `RUN OUT! Beaten by the throw going for run ${runs + 1}.` };
    else if (runs === 0) outcome = { runs: 0, text: "No run taken. The fielder gathers it. Dot ball." };
    else outcome = { runs, running: runs, dive, text: `Well run! ${runs} run${runs > 1 ? "s" : ""}.${dive ? " Diving in safely!" : ""}${extraTry ? " A brave extra run!" : ""}` };
    outcome._hit = rec.hitAnim;   // the result scene needs to know where the ball was hit
    rec.conclude(outcome, true);
  }

  // RUN button: starts one run. Two human batters: both must press RUN (the partner has to answer the call).
  socket.on("cricket:run", data => {
    const room = getRoom(socket);
    if (!room || room.game !== "cricket" || room.state.result) return;
    const s = room.state, run = s.run, id = getPlayerId(socket);
    if (!run || run.auto) return;
    if (!s.teams[s.battingTeam].includes(id)) return sendError(socket, "Only the batting team can run.");
    const now = Date.now();
    if (now > run.retAt - 250) return sendError(socket, "The fielder has the ball! Stay in your crease.");
    const last = run.legs[run.legs.length - 1];
    if (last && now < last.end - 300) return;   // still running the last one
    if (run.needBoth) {
      if (!run.call || now - run.call.at > 1300) { run.call = { by: id, at: now }; s.lastEvent = "🏃 " + (room.players.get(id)?.name || "Batter") + " calls YES! Partner, press RUN!"; return emitRoom(room); }
      if (run.call.by === id) { run.call.at = now; return emitRoom(room); }
      run.call = null;
    }
    const dive = !!(data && data.dive), start = last ? Math.max(now, last.end) : now;
    run.legs.push({ start, end: start + (dive ? DIVE_LEG_MS : LEG_MS), dive });
    s.lastEvent = `🏃 Running ${run.legs.length}${dive ? " (diving!)" : ""}…`;
    emitRoom(room);
  });

  // DRS review request from the batting team.
  socket.on("cricket:review", () => {
    const room = getRoom(socket);
    if (!room || room.game !== "cricket" || room.state.result) return;
    const s = room.state, pid = getPlayerId(socket);
    if (!s.review || !s.review.open || !s._drs) return sendError(socket, "There is no decision to review.");
    if (!s.teams[s.battingTeam].includes(pid)) return sendError(socket, "Only the batting team can review.");
    if (Date.now() > s.review.until + 300) return sendError(socket, "The review window has closed.");
    const d = s._drs, bt = s.battingTeam, o = s.lastOutcome;
    s.review.open = false;
    const lines = {
      lbw: d.overturn ? ["PITCHING: IN LINE", "IMPACT: OUTSIDE OFF", "WICKETS: MISSING"] : d.umpiresCall ? ["PITCHING: IN LINE", "IMPACT: IN LINE", "WICKETS: UMPIRE'S CALL"] : ["PITCHING: IN LINE", "IMPACT: IN LINE", "WICKETS: HITTING"],
      caught: d.overturn ? ["SNICKO: NO EDGE", "BALL: MISSED THE BAT", "CATCH: NOT OUT"] : ["SNICKO: EDGE", "BALL: CARRIED", "CATCH: CLEAN"],
      "caught-bowled": d.overturn ? ["SNICKO: NO EDGE", "BALL: HIT THE GROUND FIRST", "CATCH: NOT OUT"] : ["SNICKO: EDGE", "BALL: CARRIED", "CATCH: CLEAN"],
      "run-out": d.overturn ? ["BAT: GROUNDED", "BAILS: OFF LATE", "THIRD UMPIRE: NOT OUT"] : ["BAT: SHORT OF CREASE", "BAILS: OFF", "THIRD UMPIRE: OUT"]
    }[d.dismissal] || [];
    o.drs = { kind: d.dismissal, team: bt, overturned: d.overturn, umpiresCall: !!d.umpiresCall, lines };
    if (d.overturn) {
      s.wickets[bt] = Math.max(0, s.wickets[bt] - 1);     // the batter stays, the review is kept
      const h = s.overHistory[bt];
      for (let i = h.length - 1; i >= 0; i--) if (h[i] === "W") { h[i] = "0"; break; }
      o.wicket = false; o.overturnedFrom = d.dismissal; o.text = "NOT OUT! Decision overturned on review.";
      s.lastEvent = "🎬 DRS: NOT OUT! Decision overturned. " + s.teamNames[bt] + " keep their review.";
    } else {
      s.reviewsLeft[bt]--;
      s.lastEvent = d.umpiresCall ? "🎬 DRS: UMPIRE'S CALL. Original decision stands: OUT. Review lost." : "🎬 DRS: OUT! Decision stands. Review lost.";
    }
    emitRoom(room);
    setTimeout(() => { if (room.state === s && !s.result) settle(room); }, 5500);   // let the replay play first
  });
  },

  canSubstitute: true,   // a computer substitute can replace a player who leaves

  // A player left: remove them from their team. The match ends only if a whole team is gone.
  removePlayer(room, id, name) {
    const s = room.state;
    const ti = s.teams.findIndex(t => t.includes(id));
    s.teams = s.teams.map(t => t.filter(p => p !== id));
    if (!s.teams[0].length || !s.teams[1].length) {
      // A team lost its last player: a computer substitute takes over so the match can finish (if anyone human is left).
      const humansLeft = [...room.players.values()].some(p => !p.bot && p.id !== id);
      if (!humansLeft) return { end: name + " left and nobody is left to play, so the match ended." };
      const bid = "bot-" + Math.random().toString(36).slice(2, 8);
      room.players.set(bid, { id: bid, name: "Substitute", ready: true, connected: true, socketId: null, bot: true, avatar: "🤖", color: "#64748b" });
      s.teams[ti].push(bid);
      s.lastEvent = name + " left. A computer substitute joins " + s.teamNames[ti] + ".";
      return;
    }
    s.lastEvent = name + " left the match. Play continues.";
  },

  // Called when the host approves a late joiner. Adds that player to the running match state.
  addPlayer(room, id) {
    const s = room.state;
    // Keep the teams balanced: the new player joins the smaller team (team 1 wins ties, as in the original split).
    const team = s.teams[0].length <= s.teams[1].length ? 0 : 1;
    s.teams[team].push(id);
    s.lastEvent = (room.players.get(id)?.name || "A player") + " joined " + s.teamNames[team] + "!";
  },
};
