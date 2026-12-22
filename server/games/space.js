// SPACE — server side. Co-op rocket shooter: 3 enemy types, boss waves, power-ups and a charged Nova bomb.
// Interface used by server/core: { id, sizes, minStart, midJoin, fresh(room), register(socket, ctx), tick?(room, ctx), addPlayer?(room, id) }
const BOSS_FRAMES = [500, 1100, 1700];
const END_FRAME = 2700;
const ENEMY = [                         // 0 scout (fast, 1 hit) · 1 fighter (weaves and shoots) · 2 bomber (tanky, twin shots)
  { hp: 1, w: 22, pts: 1, charge: 3 },
  { hp: 2, w: 25, pts: 2, charge: 5 },
  { hp: 4, w: 32, pts: 4, charge: 8 }
];
const Y_MIN = 175, Y_MAX = 440, Y_HOME = 432;   // the rocket flies up and down inside this band (y = rocket centre)
const clampY = v => Math.max(Y_MIN, Math.min(Y_MAX, v));
const newPilot = i => ({ x: 55 + (i % 4) * 85, y: Y_HOME, bullets: [], score: 0, health: 3, alive: true, shield: false, rapid: 0, charge: 0, kills: 0, hurt: -99 });

function bossDown(s) {
  for (const q of Object.values(s.players)) if (q.alive) { q.score += 15; q.charge = Math.min(100, q.charge + 20); }
  s.drops.push({ x: s.boss.x - 20, y: s.boss.y, type: "heart" }, { x: s.boss.x + 20, y: s.boss.y, type: "shield" });
  s.fx.push({ k: "boom", x: s.boss.x, y: s.boss.y, big: 1 });
  s.boss = null; s.ebullets = []; s.wave++;
  for (const q of Object.values(s.players)) if (q.alive) q.pick = true;
  s.message = "🏆 Boss defeated! Team bonus +15 each.";
}

module.exports = {
  id: "space",
  sizes: [1, 2, 3, 4],
  minStart: 1,
  midJoin: true,
  continuous: true,

  fresh(room) {
    const ids = [...room.players.keys()];
    return {
      frame: 0, eid: 0, enemies: [], drops: [], ebullets: [], boss: null, wave: 0, fx: [],
      players: Object.fromEntries(ids.map((id, i) => [id, newPilot(i)])),
      over: false,
      message: "Co-op survival! Collect power-ups, charge your Nova bomb and beat the bosses."
    };
  },

  register(socket, ctx) {
    const { getRoom, getPlayerId } = ctx;
    const pilot = () => {
      const room = getRoom(socket), id = getPlayerId(socket);
      if (!room || room.game !== "space" || room.state.over) return {};
      const p = room.state.players[id];
      return p && p.alive ? { room, s: room.state, p } : {};
    };
    socket.on("space:input", input => {
      const { s, p } = pilot(); if (!p) return;
      input = input || {};
      if (input.left) p.x = Math.max(22, p.x - 18);
      if (input.right) p.x = Math.min(338, p.x + 18);
      if (input.up) p.y = clampY(p.y - 16);
      if (input.down) p.y = clampY(p.y + 16);
      const rapid = p.rapid > s.frame;
      if (input.shoot && p.bullets.length < (rapid ? 12 : 5) + 3 * (p.up?.cannon || 0)) {
        for (let i = 1; i <= Math.min(3, p.up?.cannon || 0); i++) p.bullets.push({ x: p.x + (i % 2 ? -10 : 10) * i, y: p.y - 8, vx: (i % 2 ? -.7 : .7) * i });
        p.bullets.push({ x: p.x, y: p.y - 12, vx: 0 });
        if (rapid) { p.bullets.push({ x: p.x - 8, y: p.y - 8, vx: -2.2 }); p.bullets.push({ x: p.x + 8, y: p.y - 8, vx: 2.2 }); }
      }
    });
    // Drag / mouse steering: the client sends where the finger is, the server moves the rocket towards it (max 30 px per message).
    socket.on("space:move", d => {
      const { p } = pilot(); if (!p) return;
      const tx = Number(d && d.x); if (!Number.isFinite(tx)) return;
      p.x = Math.max(22, Math.min(338, p.x + Math.max(-30, Math.min(30, tx - p.x))));
      const ty = Number(d && d.y); if (Number.isFinite(ty)) p.y = clampY(p.y + Math.max(-30, Math.min(30, ty - p.y)));
    });
    socket.on("space:upgrade", k => {
      const { p } = pilot(); if (!p || !p.pick || !["cannon", "hull", "reactor"].includes(k)) return;
      p.pick = false; p.up = p.up || {}; p.up[k] = (p.up[k] || 0) + 1;
      if (k === "hull") { p.health = Math.min(5, p.health + 2); p.shield = true; }
    });
    // NOVA BOMB: needs a full charge. Wipes enemy ships and shots from the screen and hurts the boss.
    socket.on("space:bomb", () => {
      const { s, p } = pilot(); if (!p || p.charge < 100) return;
      p.charge = 0;
      for (const e of s.enemies) { p.score += ENEMY[e.type || 0].pts; p.kills++; s.fx.push({ k: "boom", x: e.x, y: e.y }); }
      s.enemies = []; s.ebullets = [];
      s.fx.push({ k: "nova", x: p.x, y: p.y + 8 });
      s.message = "💥 NOVA BOMB!";
      if (s.boss) { s.boss.hp -= 14; p.score += 7; if (s.boss.hp <= 0) bossDown(s); }
    });
  },

  tick(room) {
    const s = room.state;
    if (!s || s.over) return;
    s.frame++;
    s.fx = [];
    const alive = Object.values(s.players).filter(p => p.alive);
    const hit = p => { s.fx.push({ k: "hit", x: p.x, y: p.y + 13 }); p.hurt = s.frame; if (p.shield) { p.shield = false; return; } p.health--; p.alive = p.health > 0; if (!p.alive) s.fx.push({ k: "boom", x: p.x, y: p.y + 13, big: 1 }); };

    // enemies spawn faster as the game goes on (slower while a boss is out)
    const rate = Math.max(14, 28 - Math.floor(s.frame / 200)) * (s.boss ? 2 : 1);
    if (s.frame % rate === 0) {
      const roll = Math.random();
      const type = s.frame < 250 ? 0 : s.frame < 700 ? (roll < 0.7 ? 0 : 1) : (roll < 0.5 ? 0 : roll < 0.82 ? 1 : 2);
      s.enemies.push({ id: ++s.eid, x: 28 + Math.random() * 304, y: 0, hp: ENEMY[type].hp, max: ENEMY[type].hp, type, ph: Math.random() * 6 });
    }
    const speed = 2.7 + Math.min(1.5, s.frame / 1500);
    for (const e of s.enemies) {
      e.y += speed * (e.type === 0 ? 1.15 : e.type === 2 ? 0.62 : 0.9);
      if (e.type === 1) e.x = Math.max(24, Math.min(336, e.x + Math.sin(s.frame / 14 + e.ph) * 1.7));
      if (e.type === 1 && e.y > 20 && e.y < 330 && (s.frame + e.id * 7) % 74 === 0) s.ebullets.push({ x: e.x, y: e.y + 14, vx: 0 });
      if (e.type === 2 && e.y > 20 && e.y < 300 && (s.frame + e.id * 5) % 96 === 0) { s.ebullets.push({ x: e.x - 12, y: e.y + 16, vx: -0.9 }); s.ebullets.push({ x: e.x + 12, y: e.y + 16, vx: 0.9 }); }
    }
    s.enemies = s.enemies.filter(e => e.y < 475);

    // boss waves
    if (!s.boss && BOSS_FRAMES.includes(s.frame)) {
      const max = 18 + 8 * Math.max(1, alive.length) + s.wave * 8;
      s.boss = { x: 180, y: 46, hp: max, max, dir: 1, kind: s.wave % 3 };
      s.message = "⚠️ " + ["MOTHERSHIP", "HYDRA", "DREADNOUGHT"][s.wave % 3] + " incoming!";
    }
    if (s.boss) {
      const b = s.boss;
      b.x += 2.2 * b.dir; if (b.x > 320 || b.x < 40) b.dir *= -1;
      const rage = b.hp < b.max / 2;   // below half health every boss fires faster
      if (s.frame % (rage ? 24 : 38) === 0) {
        const shot = (dx, vx) => s.ebullets.push({ x: b.x + dx, y: b.y + 24, vx });
        if (b.kind === 1) for (let v = -2; v <= 2; v++) shot(v * 6, v * (rage ? 1.3 : 1));
        else if (b.kind === 2) { const q = alive[s.frame % alive.length || 0]; const vx = q ? Math.max(-3, Math.min(3, (q.x - b.x) / ((q.y - b.y) / 5))) : 0; shot(-30, vx); shot(30, vx); }
        else { shot(0, 0); if (rage) { shot(-14, -1.2); shot(14, 1.2); } }
      }
    }
    for (const e of s.ebullets) { e.y += 5; e.x += e.vx || 0; }
    s.ebullets = s.ebullets.filter(e => e.y < 480);
    for (const d of s.drops) d.y += 2;
    s.drops = s.drops.filter(d => d.y < 480);

    for (const p of Object.values(s.players)) {
      if (!p.alive) continue;
      if (p.up?.reactor && s.frame % 10 === 0) p.charge = Math.min(100, p.charge + p.up.reactor);
      p.bullets.forEach(b => { b.y -= 9; b.x += b.vx || 0; });
      for (const b of p.bullets) {
        if (s.boss && Math.abs(b.x - s.boss.x) < 34 && Math.abs(b.y - s.boss.y) < 26) {
          b.y = -100; s.boss.hp--; p.score++; p.charge = Math.min(100, p.charge + 1);
          s.fx.push({ k: "spark", x: b.x, y: s.boss.y + 20 });
          if (s.boss.hp <= 0) { bossDown(s); break; }
          continue;
        }
        const h = s.enemies.findIndex(e => Math.abs(e.x - b.x) < ENEMY[e.type || 0].w && Math.abs(e.y - b.y) < 20);
        if (h >= 0) {
          const e = s.enemies[h], T = ENEMY[e.type || 0]; b.y = -100; e.hp--;
          if (e.hp > 0) { e.hit = s.frame; s.fx.push({ k: "spark", x: b.x, y: e.y }); continue; }
          s.enemies.splice(h, 1); p.score += T.pts; p.kills++; p.charge = Math.min(100, p.charge + T.charge);
          s.fx.push({ k: "boom", x: e.x, y: e.y, big: e.type === 2 ? 1 : 0 });
          if (Math.random() < 0.14) s.drops.push({ x: e.x, y: e.y, type: ["rapid", "shield", "heart", "nova"][Math.floor(Math.random() * 4)] });
        }
      }
      p.bullets = p.bullets.filter(b => b.y > -10 && b.x > -10 && b.x < 370);
      const c = s.enemies.findIndex(e => e.y > p.y - 27 && e.y < p.y + 45 && Math.abs(e.x - p.x) < 28);
      if (c >= 0) { s.fx.push({ k: "boom", x: s.enemies[c].x, y: s.enemies[c].y }); s.enemies.splice(c, 1); hit(p); }
      const eb = s.ebullets.findIndex(e => e.y > p.y - 7 && e.y < p.y + 28 && Math.abs(e.x - p.x) < 20);
      if (eb >= 0) { s.ebullets.splice(eb, 1); hit(p); }
      const d = s.drops.findIndex(x => x.y > p.y - 32 && x.y < p.y + 38 && Math.abs(x.x - p.x) < 30);
      if (d >= 0) {
        const t = s.drops[d].type; s.drops.splice(d, 1);
        if (t === "rapid") p.rapid = s.frame + 280; else if (t === "shield") p.shield = true; else if (t === "nova") p.charge = Math.min(100, p.charge + 50); else p.health = Math.min(5, p.health + 1);
        s.fx.push({ k: "pick", x: p.x, y: p.y + 8 });
        s.message = (t === "rapid" ? "⚡ Rapid fire!" : t === "shield" ? "🛡️ Shield on!" : t === "nova" ? "☢️ Nova charge +50%" : "❤️ Extra life!");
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
