// SPACE — server side. Co-op shooter with power-ups (rapid fire, shield, extra life) and boss waves.
// Interface used by server/core: { id, sizes, minStart, midJoin, fresh(room), register(socket, ctx), tick?(room, ctx), addPlayer?(room, id) }
const BOSS_FRAMES = [500, 1100, 1700];
const END_FRAME = 2700;
const newPilot = i => ({ x: 55 + (i % 4) * 85, bullets: [], score: 0, health: 3, alive: true, shield: false, rapid: 0 });

module.exports = {
  id: "space",
  sizes: [1, 2, 3, 4],
  minStart: 1,
  midJoin: true,
  continuous: true,

  fresh(room) {
    const ids = [...room.players.keys()];
    return {
      frame: 0, enemies: [], drops: [], ebullets: [], boss: null, wave: 0,
      players: Object.fromEntries(ids.map((id, i) => [id, newPilot(i)])),
      over: false,
      message: "Co-op survival! Collect power-ups and beat the bosses."
    };
  },

  register(socket, ctx) {
    const { getRoom, getPlayerId } = ctx;
    socket.on("space:input", input => {
      const room = getRoom(socket), playerId = getPlayerId(socket);
      if (!room || room.game !== "space" || room.state.over) return;
      const s = room.state, p = s.players[playerId];
      if (!p || !p.alive) return;
      input = input || {};
      if (input.left) p.x = Math.max(22, p.x - 18);
      if (input.right) p.x = Math.min(338, p.x + 18);
      const rapid = p.rapid > s.frame;
      if (input.shoot && p.bullets.length < (rapid ? 12 : 5)) {
        p.bullets.push({ x: p.x, y: 420, vx: 0 });
        if (rapid) { p.bullets.push({ x: p.x - 8, y: 424, vx: -2.2 }); p.bullets.push({ x: p.x + 8, y: 424, vx: 2.2 }); }
      }
    });
  },

  tick(room) {
    const s = room.state;
    if (!s || s.over) return;
    s.frame++;
    const alive = Object.values(s.players).filter(p => p.alive);
    const hit = p => { if (p.shield) { p.shield = false; return; } p.health--; p.alive = p.health > 0; };

    // enemies spawn faster as the game goes on (slower while a boss is out)
    const rate = Math.max(14, 28 - Math.floor(s.frame / 200)) * (s.boss ? 2 : 1);
    if (s.frame % rate === 0) s.enemies.push({ x: 25 + Math.random() * 310, y: 0, hp: 1 });
    for (const e of s.enemies) e.y += 2.7 + Math.min(1.5, s.frame / 1500);
    s.enemies = s.enemies.filter(e => e.y < 475);

    // boss waves
    if (!s.boss && BOSS_FRAMES.includes(s.frame)) {
      const max = 18 + 8 * Math.max(1, alive.length) + s.wave * 8;
      s.boss = { x: 180, y: 46, hp: max, max, dir: 1 };
      s.message = "⚠️ BOSS INCOMING! Everybody fire!";
    }
    if (s.boss) {
      const b = s.boss;
      b.x += 2.2 * b.dir; if (b.x > 320 || b.x < 40) b.dir *= -1;
      if (s.frame % 36 === 0) {
        s.ebullets.push({ x: b.x, y: b.y + 24, vx: 0 });
        if (s.wave >= 1) { s.ebullets.push({ x: b.x - 14, y: b.y + 24, vx: -1.2 }); s.ebullets.push({ x: b.x + 14, y: b.y + 24, vx: 1.2 }); }
      }
    }
    for (const e of s.ebullets) { e.y += 5; e.x += e.vx || 0; }
    s.ebullets = s.ebullets.filter(e => e.y < 480);
    for (const d of s.drops) d.y += 2;
    s.drops = s.drops.filter(d => d.y < 480);

    for (const p of Object.values(s.players)) {
      if (!p.alive) continue;
      p.bullets.forEach(b => { b.y -= 9; b.x += b.vx || 0; });
      for (const b of p.bullets) {
        if (s.boss && Math.abs(b.x - s.boss.x) < 34 && Math.abs(b.y - s.boss.y) < 26) {
          b.y = -100; s.boss.hp--; p.score++;
          if (s.boss.hp <= 0) {
            for (const q of Object.values(s.players)) if (q.alive) q.score += 15;
            s.drops.push({ x: s.boss.x - 20, y: s.boss.y, type: "heart" }, { x: s.boss.x + 20, y: s.boss.y, type: "shield" });
            s.boss = null; s.ebullets = []; s.wave++;
            s.message = "🏆 Boss defeated! Team bonus +15 each.";
            break;
          }
          continue;
        }
        const h = s.enemies.findIndex(e => Math.abs(e.x - b.x) < 22 && Math.abs(e.y - b.y) < 20);
        if (h >= 0) {
          const e = s.enemies[h]; s.enemies.splice(h, 1); b.y = -100; p.score++;
          if (Math.random() < 0.13) s.drops.push({ x: e.x, y: e.y, type: ["rapid", "shield", "heart"][Math.floor(Math.random() * 3)] });
        }
      }
      p.bullets = p.bullets.filter(b => b.y > -10 && b.x > -10 && b.x < 370);
      const c = s.enemies.findIndex(e => e.y > 405 && Math.abs(e.x - p.x) < 28);
      if (c >= 0) { s.enemies.splice(c, 1); hit(p); }
      const eb = s.ebullets.findIndex(e => e.y > 425 && Math.abs(e.x - p.x) < 20);
      if (eb >= 0) { s.ebullets.splice(eb, 1); hit(p); }
      const d = s.drops.findIndex(x => x.y > 400 && Math.abs(x.x - p.x) < 30);
      if (d >= 0) {
        const t = s.drops[d].type; s.drops.splice(d, 1);
        if (t === "rapid") p.rapid = s.frame + 280; else if (t === "shield") p.shield = true; else p.health = Math.min(5, p.health + 1);
        s.message = (t === "rapid" ? "⚡ Rapid fire!" : t === "shield" ? "🛡️ Shield on!" : "❤️ Extra life!");
      }
    }
    const total = () => Object.values(s.players).reduce((n, p) => n + p.score, 0);
    if (Object.values(s.players).every(p => !p.alive)) { s.over = true; s.message = "Team eliminated! Combined score: " + total(); }
    else if (s.frame > END_FRAME && !s.boss) { s.over = true; s.message = "You survived! Team score: " + total(); }
  },

  removePlayer(room, id, name) {
    const s = room.state;
    delete s.players[id];
    s.message = name + " left the squad.";
    if (!Object.keys(s.players).length) return { end: "Everyone left the mission." };
  },

  addPlayer(room, id) {
    const s = room.state;
    s.players[id] = newPilot(Object.keys(s.players).length);
    s.message = "A new pilot joined the squad!";
  }
};
