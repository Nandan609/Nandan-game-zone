// CAR — server side for this game only.
// Interface used by server/core: { id, sizes, minStart, midJoin, fresh(room), register(socket, ctx), tick?(room, ctx), addPlayer?(room, id) }
const Track = require("../../public/js/games/car-track.js");   // same road the browser draws
const CAR_LEN = 34; // metres a car occupies on the track; cars never overlap
// [finish distance in metres, ticks between traffic, max traffic]
const LEVELS = [[2000, 40, 6], [2500, 34, 8], [3000, 28, 9], [3500, 23, 11], [4000, 18, 13], [4500, 16, 14], [5000, 14, 15], [5500, 12, 16], [6000, 10, 17], [7000, 9, 18]];
const SKINS = ["classic", "sport", "truck", "bike"];

module.exports = {
  id: "car",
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
      over: false,
      winner: null,
      level: room.carLevel || 0,
      finishDistance: LEVELS[room.carLevel || 0][0],
      obstacles: [],
      tick: 0,
      garage: true,                 // pre-race screen: everyone picks a vehicle, host picks the level and starts
      startAt: 0,                   // set by car:start -> 3-2-1 countdown
      countdown: 0,
      players: Object.fromEntries(
        ids.map((id, i) => [id, {
          lane: i,
          speed: 0,
          distance: 0,
          finished: false,
          place: null,
          collisions: 0,
          eliminated: false, skid: false,
          collisionCooldownUntil: 0,
          color: (room.players.get(id) || {}).color || ["#38bdf8", "#fb7185", "#facc15", "#4ade80"][i], skin: (room.players.get(id) || {}).skin || "classic",
          gas: false,
          brake: false
        }])
      ),
      message: "Pick your vehicle. The host chooses the level and starts the race."
    };
  }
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
    room.state.startAt = Date.now() + 4000;
    room.state.countdown = 4;
    room.state.message = "Reach the finish! Hold GAS, use BRAKE and change lanes to avoid traffic.";
    emitRoom(room);
  });
  // EVERY PLAYER PICKS THEIR OWN VEHICLE: classic car, sport car, truck or bike (garage / after a race only)
  socket.on("car:skin", data => {
    const room = getRoom(socket), id = getPlayerId(socket), skin = data && data.skin;
    if (!room || room.game !== "car" || !SKINS.includes(skin)) return;
    if (!room.state.garage && !room.state.over) return;
    const rp = room.players.get(id); if (rp) rp.skin = skin;
    if (room.state.players[id]) room.state.players[id].skin = skin;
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

    const tryLane = ln => {
      if (ln < 0 || ln > 3 || ln === p.lane) return;
      const blocked = Object.entries(room.state.players).some(([oid, o]) =>
        oid !== playerId && !o.eliminated && !o.finished && o.lane === ln &&
        Math.abs(o.distance - p.distance) < CAR_LEN);
      if (!blocked) p.lane = ln;
    };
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
      s.startAt = 0; s.countdown = 0;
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
        if (p.gas) p.speed = Math.min(240, p.speed + 115 * dt);
        else p.speed = Math.max(0, p.speed - 18 * dt);
        if (p.brake) p.speed = Math.max(0, p.speed - 190 * dt);

        // Real corners: take a bend faster than its safe speed and the tyres lose grip (the car scrubs speed and skids).
        const cv = Track.curveAt(s.level || 0, Math.floor(p.distance / Track.SEG), s.finishDistance);
        const safe = Track.safeSpeed(cv);
        if (p.speed > safe + 8) { p.speed = Math.max(safe, p.speed - 105 * dt); p.skid = true; } else p.skid = false;

        const previous = p.distance;
        p.distance += (p.speed / 3.6) * dt;

        // Traffic obstacle collision.
        const obstacleIndex = s.obstacles.findIndex(o =>
          o.lane === p.lane && o.distance >= previous - 1 && o.distance <= p.distance + 3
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

      // Player-to-player collisions. Cars never overlap: when two cars touch in
      // the same lane, the car behind moves into a free neighbouring lane
      // (or is held back behind the car in front when no lane is free).
      const laneClear = (id, lane) => Object.entries(s.players).every(([oid, o]) =>
        oid === id || o.eliminated || o.finished || o.lane !== lane ||
        Math.abs(o.distance - s.players[id].distance) >= CAR_LEN);
      const carEntries = Object.entries(s.players);
      for (let i = 0; i < carEntries.length; i++) {
        for (let j = i + 1; j < carEntries.length; j++) {
          const [idA, a] = carEntries[i];
          const [idB, b] = carEntries[j];
          if (a.finished || b.finished || a.eliminated || b.eliminated) continue;
          if (a.lane !== b.lane || Math.abs(a.distance - b.distance) >= CAR_LEN) continue;

          if ((a.collisionCooldownUntil || 0) <= s.tick && (b.collisionCooldownUntil || 0) <= s.tick) {
            a.collisions++; b.collisions++;
            a.speed *= 0.45; b.speed *= 0.45;
            a.collisionCooldownUntil = s.tick + 22;
            b.collisionCooldownUntil = s.tick + 22;
            if (a.collisions >= 5) { a.eliminated = true; a.gas = false; a.brake = false; a.speed = 0; }
            if (b.collisions >= 5) { b.eliminated = true; b.gas = false; b.brake = false; b.speed = 0; }
          }

          const aFront = a.distance >= b.distance;
          const rearId = aFront ? idB : idA;
          const rear = aFront ? b : a;
          const front = aFront ? a : b;
          const origin = rear.lane;
          const options = origin === 0 ? [1] : origin === 3 ? [2] : [origin - 1, origin + 1];
          let moved = false;
          for (const ln of options) {
            rear.lane = ln;
            if (laneClear(rearId, ln)) { moved = true; break; }
          }
          if (!moved) {
            rear.lane = origin;
            rear.distance = Math.max(0, front.distance - CAR_LEN);
            rear.speed = Math.min(rear.speed, front.speed * 0.9);
          }
        }
      }

      const minDistance = Math.min(...Object.values(s.players).map(p => p.distance));
      s.obstacles = s.obstacles.filter(o => o.distance > minDistance - 35);

      const racers = Object.values(s.players);
      if (racers.every(p => p.finished || p.eliminated)) {
        s.over = true;
        const winnerEntry = Object.entries(s.players)
          .filter(([, p]) => p.finished)
          .sort((a, b) => a[1].place - b[1].place)[0];
        s.winner = winnerEntry ? room.players.get(winnerEntry[0])?.name : null;
        s.message = s.winner
          ? "Race finished! Winner: " + s.winner
          : "Race over! All racers were eliminated.";
      }
  },

  // A racer left: their car disappears and the race continues.
  removePlayer(room, id, name) {
    const s = room.state;
    delete s.players[id];
    s.message = name + " left the race.";
    if (!Object.keys(s.players).length) return { end: "Everyone left the race." };
  },

  // Called when the host approves a late joiner. Adds that player to the running match state.
  addPlayer(room, id) {
    const s = room.state;
    const used = new Set(Object.values(s.players).map(p => p.lane));
    let lane = [0, 1, 2, 3].find(l => !used.has(l));
    if (lane === undefined) lane = 0;
    const colors = ["#38bdf8", "#fb7185", "#facc15", "#4ade80"];
    const start = Math.max(0, Math.min(...Object.values(s.players).map(p => p.distance)) - 40);
    s.players[id] = {
      lane, speed: 0, distance: Math.max(0, start), finished: false, place: null, collisions: 0,
      eliminated: false, collisionCooldownUntil: 0, color: (room.players.get(id) || {}).color || colors[lane] || colors[0], skin: (room.players.get(id) || {}).skin || "classic", gas: false, brake: false
    };
    s.message = "A new racer joined the race!";
  },
};
