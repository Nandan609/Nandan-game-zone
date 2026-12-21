// CAR — server side for this game only.
// Interface used by server/core: { id, sizes, minStart, midJoin, fresh(room), register(socket, ctx), tick?(room, ctx), addPlayer?(room, id) }
const Track = require("../../public/js/games/car-track.js");   // same road the browser draws
const CAR_LEN = 34;
const TOUCH = 7;   // metres: two cars only collide when they really touch (a car is about 4.5 m long) // metres a car occupies on the track; cars never overlap
// [finish distance in metres, ticks between traffic, max traffic]
const LEVELS = [[2000, 40, 6], [2500, 34, 8], [3000, 28, 9], [3500, 23, 11], [4000, 18, 13], [4500, 16, 14], [5000, 14, 15], [5500, 12, 16], [6000, 10, 17], [7000, 9, 18]];
const SKINS = ["classic", "sport", "truck", "bike", "jeep", "muscle", "super"];
const COLORS = ["#38bdf8", "#fb7185", "#facc15", "#4ade80", "#a78bfa", "#fb923c"];
const LANE_GAP = 14;        // metres: a lane change is only refused when a car is really beside you
const COUNTDOWN_MS = 3000;  // 3 - 2 - 1, then everybody goes at once
const GRID = 4;             // solo races are filled up to this many cars with computer racers

// Live race positions: finished cars first (by finishing place), then by distance, eliminated cars last.
function rankRace(s) {
  Object.entries(s.players).sort((a, b) => {
    const A = a[1], B = b[1];
    if (A.finished !== B.finished) return A.finished ? -1 : 1;
    if (A.finished) return (A.place || 99) - (B.place || 99);
    if (A.eliminated !== B.eliminated) return A.eliminated ? 1 : -1;
    return B.distance - A.distance;
  }).forEach(([, p], i) => { p.pos = i + 1; });
}
// One vehicle type for the whole race: whatever the HOST picked (a solo player is the host, so it is theirs).
function hostSkin(room) {
  const h = room.players.get(room.hostId) || {};
  return SKINS.includes(room.carSkin) ? room.carSkin : (SKINS.includes(h.skin) ? h.skin : "classic");
}
function laneFree(s, id, lane) {
  const me = s.players[id];
  return !Object.entries(s.players).some(([oid, o]) => oid !== id && !o.eliminated && !o.finished && o.lane === lane && Math.abs(o.distance - me.distance) < LANE_GAP);
}
function moveLane(s, id, ln) {
  const p = s.players[id];
  if (!p || ln < 0 || ln > 3 || ln === p.lane) return false;
  if (!laneFree(s, id, ln)) return false;
  p.lane = ln; p.laneSeq = (p.laneSeq || 0) + 1; p.laneChangedAt = s.tick || 0;
  return true;
}
function newRacer(base, i) {
  return Object.assign({
    lane: i, speed: 0, distance: 0, finished: false, place: null, pos: i + 1, collisions: 0, eliminated: false, skid: false,
    collisionCooldownUntil: 0, gas: false, brake: false, laneSeq: 0
  }, base);
}
// Computer racer: looks ahead for corners and traffic, uses gas / brake / lane changes like a human, and is beatable.
function driveComputer(s, id, p) {
  const level = s.level || 0, fin = s.finishDistance;
  let worst = 0;
  for (const m of [20, 45]) { const c = Track.curveAt(level, Math.floor((p.distance + m) / Track.SEG), fin); if (Math.abs(c) > Math.abs(worst)) worst = c; }
  // flat out on gentle and medium bends, lift for hard corners and hairpins
  let target = 240 * p.skill;
  if (Math.abs(worst) >= 8) target = Math.min(target, Track.safeSpeed(worst) + 45);
  // gentle rubber band so the race stays close to the human leader
  const humans = Object.values(s.players).filter(o => !o.ai && !o.eliminated);
  if (humans.length) { const lead = Math.max(...humans.map(o => o.distance)); if (p.distance > lead + 150) target *= 0.9; else if (p.distance < lead - 120) target = Math.min(240, target * 1.05); }
  p.gas = p.speed < target; p.brake = p.speed > target + 14;
  // how much clear road is there ahead in a lane? (stopped traffic and slower cars count as hazards)
  const clear = lane => {
    let m = 999;
    for (const o of s.obstacles) if (o.lane === lane && o.distance > p.distance - 8) m = Math.min(m, o.distance - p.distance);
    for (const [oid, o] of Object.entries(s.players)) if (oid !== id && !o.eliminated && !o.finished && o.lane === lane && o.distance > p.distance - 12 && o.speed < p.speed + 25) m = Math.min(m, o.distance - p.distance);
    return m;
  };
  const look = 60 + p.react;
  if (p.laneCd > 0) p.laneCd--;
  const here = clear(p.lane);
  if (here < look && Math.random() > 0.015) {
    if (p.laneCd <= 0) {
      let best = null;
      for (const l of [p.lane - 1, p.lane + 1]) {
        if (l < 0 || l > 3 || !laneFree(s, id, l)) continue;
        const c = clear(l);
        if (c > here + 20 && (!best || c > best.c)) best = { l, c };
      }
      if (best && moveLane(s, id, best.l)) p.laneCd = 3;
    }
    if (clear(p.lane) < 40) { p.gas = false; p.brake = p.speed > 95; }
  }
}

module.exports = {
  id: "car",
  sizes: [1, 2, 3, 4],
  minStart: 1,      // smallest number of players the host may start with
  midJoin: true,   // can new players join after the match started (host approval)?
  continuous: true,  // true: server ticks and broadcasts every 50 ms

  fresh(room) {
    const ids = [...room.players.keys()];
    const level = room.carLevel || 0;
    const players = {}, vehicle = hostSkin(room);
    ids.forEach((id, i) => {
      const rp = room.players.get(id) || {};
      players[id] = newRacer({ lane: i, name: rp.name || "Player", ai: !!rp.bot, color: rp.color || COLORS[i], skin: vehicle }, i);
    });
    // Playing alone? Fill the grid with computer racers so there is always a real race.
    const humans = ids.filter(id => !(room.players.get(id) || {}).bot).length;
    if (humans <= 1) {
      const used = new Set(Object.values(players).map(p => p.color));
      let n = 0;
      while (Object.keys(players).length < GRID) {
        const i = Object.keys(players).length, color = COLORS.find(c => !used.has(c)) || COLORS[i % COLORS.length]; used.add(color); n++;
        players["cpu-" + n] = newRacer({ lane: i, name: "Computer " + n, ai: true, color, skin: vehicle }, i);
      }
    }
    Object.values(players).forEach(p => { if (p.ai) { p.skill = 0.88 + Math.random() * 0.12; p.react = 25 + Math.random() * 35; p.laneCd = 0; } });
    const state = {
      over: false,
      winner: null,
      level,
      finishDistance: LEVELS[level][0],
      obstacles: [],
      tick: 0,
      garage: true,                 // pre-race screen: everyone picks a vehicle, host picks the level and starts
      startAt: 0,                   // set by car:start -> 3-2-1 countdown
      countdown: 0,
      goUntil: 0,
      players,
      vehicle,
      message: "The host picks the vehicle for everyone and chooses the level."
    };
    rankRace(state);
    return state;
  },

  register(socket, ctx) {
    const { io, rooms, getRoom, getPlayerId, sendError, emitRoom } = ctx;
  // HOST PICKS A LEVEL: only in the garage (before the race) or after a race
  socket.on("car:level", data => {
    const room = getRoom(socket), level = Number(data && data.level);
    if (!room || room.game !== "car" || room.hostId !== getPlayerId(socket) || !LEVELS[level]) return;
    if (!room.state.over && !room.state.garage) return;
    room.carLevel = level;
    room.state = module.exports.fresh(room);
    emitRoom(room);
  });
  // HOST STARTS THE RACE from the garage
  socket.on("car:start", () => {
    const room = getRoom(socket);
    if (!room || room.game !== "car" || room.hostId !== getPlayerId(socket) || !room.state.garage) return;
    room.state.garage = false;
    room.state.startAt = Date.now() + COUNTDOWN_MS;
    room.state.countdown = 3;
    const cpu = Object.values(room.state.players).filter(p => p.ai).length;
    room.state.message = (cpu ? cpu + " computer racer" + (cpu > 1 ? "s" : "") + " on the grid. " : "") + "Reach the finish! Hold GAS, use BRAKE and change lanes to avoid traffic.";
    emitRoom(room);
  });
  // ONLY THE HOST PICKS THE VEHICLE: everybody in the race (and the computer racers) gets the same vehicle type
  socket.on("car:skin", data => {
    const room = getRoom(socket), id = getPlayerId(socket), skin = data && data.skin;
    if (!room || room.game !== "car" || !SKINS.includes(skin) || room.hostId !== id) return;
    if (!room.state.garage && !room.state.over) return;
    room.carSkin = skin;
    for (const rp of room.players.values()) rp.skin = skin;
    for (const p of Object.values(room.state.players)) p.skin = skin;
    room.state.vehicle = skin;
    emitRoom(room);
  });
  // CAR RACING
  socket.on("car:input", input => {
    const room = getRoom(socket);
    const playerId = getPlayerId(socket);

    if (!room || room.game !== "car" || room.state.over || room.state.garage) return;

    const p = room.state.players[playerId];

    if (!p || p.finished || p.eliminated) return;

    input = input || {};

    p.gas = !!input.gas;
    p.brake = !!input.brake;
    p.nitroOn = !!input.nitro;

    const tryLane = ln => moveLane(room.state, playerId, ln);
    if (input.left) tryLane(p.lane - 1);
    if (input.right) tryLane(p.lane + 1);
  });
  },

  tick(room, ctx) {
    const s = room.state;
    if (!s || s.over || s.garage) return;
    if (s.startAt) {
      const left = Math.ceil((s.startAt - Date.now()) / 1000);
      if (left > 0) { s.countdown = Math.min(3, left); return; }
      s.startAt = 0; s.countdown = 0; s.goUntil = Date.now() + 900;   // everybody is released at the same moment: "GO!"
    }
      s.tick++;
      const activePlayers = Object.entries(s.players).filter(([, p]) => !p.finished && !p.eliminated);

      if (s.tick % LEVELS[s.level || 0][1] === 0 && s.obstacles.length < LEVELS[s.level || 0][2] && activePlayers.length) {
        s.obstacles.push({
          id: s.tick,
          lane: Math.floor(Math.random() * 4),
          distance: Math.max(0, ...Object.values(s.players).map(p => p.distance)) + 150 + Math.random() * 220
        });
      }

      for (const [id, p] of Object.entries(s.players)) {
        if (p.finished || p.eliminated) continue;

        const dt = 0.05;
        if (p.ai) driveComputer(s, id, p);
        // NITRO: a charge that fills while you drive and burns fast when used. Boost = more top speed and a harder push.
        if (p.nitro == null) p.nitro = 60;
        if (p.ai) p.nitroOn = p.nitroOn ? p.nitro > 8 : (p.nitro > 70 && !p.skid && Math.random() < 0.025);
        const nOn = !!p.nitroOn && p.nitro > 0 && p.speed > 20;
        if (nOn) p.nitro = Math.max(0, p.nitro - 1.6); else if (p.gas) p.nitro = Math.min(100, p.nitro + 0.22);
        p.boost = nOn;
        if (p.gas || nOn) p.speed = Math.min(nOn ? 285 : 240, p.speed + (nOn ? 230 : 115) * dt);
        else p.speed = Math.max(0, p.speed - 18 * dt);
        if (p.brake) p.speed = Math.max(0, p.speed - 190 * dt);

        // Real corners: take a bend faster than its safe speed and the tyres lose grip (the car scrubs speed and skids).
        const cv = Track.curveAt(s.level || 0, Math.floor(p.distance / Track.SEG), s.finishDistance);
        const safe = Track.safeSpeed(cv);
        if (p.speed > safe + 8) { p.speed = Math.max(safe, p.speed - 105 * dt); p.skid = true; } else p.skid = false;

        const previous = p.distance;
        p.distance += (p.speed / 3.6) * dt;

        // Traffic obstacle collision.
        // Only a real touch counts, and not while the car is still sliding across lanes (it is not on that lane yet).
        const settled = s.tick - (p.laneChangedAt || -99) > 4;
        const obstacleIndex = !settled ? -1 : s.obstacles.findIndex(o =>
          o.lane === p.lane && o.distance >= previous - 0.5 && o.distance <= p.distance + 1.2
        );
        if (obstacleIndex >= 0 && (p.collisionCooldownUntil || 0) <= s.tick) {
          s.obstacles.splice(obstacleIndex, 1);
          p.collisions++;
          p.speed *= 0.35;
          p.collisionCooldownUntil = s.tick + 18;
          if (p.collisions >= 5) {
            p.eliminated = true;
            p.gas = false;
            p.brake = false;
            p.speed = 0;
          }
        }

        if (!p.eliminated && p.distance >= s.finishDistance) {
          p.distance = s.finishDistance;
          p.finished = true;
          p.place = Object.values(s.players).filter(x => x.finished).length;
          p.gas = false;
          p.brake = false;
        }
      }

      // Player-to-player collisions. Cars never overlap and never steer themselves:
      // when two cars touch in the same lane the car behind is held back behind the car in front.
      // Only the driver (or a computer racer) changes lanes.
      const carEntries = Object.entries(s.players);
      for (let i = 0; i < carEntries.length; i++) {
        for (let j = i + 1; j < carEntries.length; j++) {
          const [, a] = carEntries[i];
          const [, b] = carEntries[j];
          if (a.finished || b.finished || a.eliminated || b.eliminated) continue;
          if (a.lane !== b.lane || Math.abs(a.distance - b.distance) >= TOUCH) continue;
          if (s.tick - (a.laneChangedAt || -99) <= 4 || s.tick - (b.laneChangedAt || -99) <= 4) continue;   // still sliding across: not touching yet

          if ((a.collisionCooldownUntil || 0) <= s.tick && (b.collisionCooldownUntil || 0) <= s.tick) {
            a.collisions++; b.collisions++;
            a.speed *= 0.45; b.speed *= 0.45;
            a.collisionCooldownUntil = s.tick + 22;
            b.collisionCooldownUntil = s.tick + 22;
            if (a.collisions >= 5) { a.eliminated = true; a.gas = false; a.brake = false; a.speed = 0; }
            if (b.collisions >= 5) { b.eliminated = true; b.gas = false; b.brake = false; b.speed = 0; }
          }

          const rear = a.distance >= b.distance ? b : a;
          const front = a.distance >= b.distance ? a : b;
          rear.distance = Math.max(0, front.distance - TOUCH);
          rear.speed = Math.min(rear.speed, front.speed * 0.9);
        }
      }

      const minDistance = Math.min(...Object.values(s.players).map(p => p.distance));
      s.obstacles = s.obstacles.filter(o => o.distance > minDistance - 35);

      rankRace(s);

      // The race is over when every human racer has finished or crashed out (computers still driving are ranked by distance).
      const racers = Object.values(s.players), humans = racers.filter(p => !p.ai);
      const done = (humans.length ? humans : racers).every(p => p.finished || p.eliminated);
      if (done) {
        s.over = true;
        const winnerEntry = Object.entries(s.players)
          .filter(([, p]) => p.finished)
          .sort((a, b) => a[1].place - b[1].place)[0];
        s.winner = winnerEntry ? (winnerEntry[1].name || (room.players.get(winnerEntry[0]) || {}).name || "Player") : null;
        s.message = s.winner
          ? "Race finished! Winner: " + s.winner
          : "Race over! Nobody reached the finish line.";
      }
  },

  // A racer left: their car disappears and the race continues.
  removePlayer(room, id, name) {
    const s = room.state;
    delete s.players[id];
    s.message = name + " left the race.";
    if (!Object.values(s.players).some(p => !p.ai)) return { end: "Everyone left the race." };
    rankRace(s);
  },

  // Called when the host approves a late joiner. Adds that player to the running match state.
  addPlayer(room, id) {
    const s = room.state;
    // a computer racer gives up its place on the grid for the new human
    let ai = Object.entries(s.players).filter(([, p]) => p.ai && String(id) !== "").reverse()[0];
    const used = new Set(Object.values(s.players).map(p => p.lane));
    let lane = [0, 1, 2, 3].find(l => !used.has(l));
    if (lane === undefined && ai) { lane = ai[1].lane; delete s.players[ai[0]]; }
    if (lane === undefined) lane = 0;
    const rp = room.players.get(id) || {};
    const start = Math.max(0, Math.min(...Object.values(s.players).map(p => p.distance)) - 40);
    s.players[id] = newRacer({
      lane, distance: Math.max(0, start), name: rp.name || "Player", ai: false, color: rp.color || COLORS[lane] || COLORS[0], skin: hostSkin(room)
    }, lane);
    s.message = "A new racer joined the race!";
    rankRace(s);
  },
};
