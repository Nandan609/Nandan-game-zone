// Space Shooter — client. Canvas drawing, effects and controls. Rules live in server/games/space.js.
// Logical canvas is 360x470 (same as the server); it is drawn at 2x for sharp rockets.
const SPW = 360, SPH = 470, SP_END = 2700, SP_BOSS = [500, 1100, 1700];
const SP_ZONES = [
  { name: "Asteroid Belt", a: "#2b6cff", b: "#18d6ff", sky: ["#02030a", "#0a1740"], planet: ["#6cc4ff", "#1b4f9c"] },
  { name: "Violet Nebula", a: "#9b3cff", b: "#ff3cac", sky: ["#04020c", "#26104f"], planet: ["#ffb36c", "#9c3b1b"] },
  { name: "Mothership Fortress", a: "#ff3b3b", b: "#ff8a3d", sky: ["#080204", "#3a0c12"], planet: ["#b0b8c8", "#3b4252"] }
];
const spaceFx = { raf: 0, last: null, t: 0, parts: [], rings: [], shake: 0, flash: 0, seen: -1, bgy: 0, vis: {}, timer: 0, ann: null, lastBoss: false, lastZone: -1, lastShot: 0, stars: null, rocks: null, over: false };
const spaceCtl = { l: false, r: false, u: false, d: false, fire: false, drag: false, tx: 180, ty: 432 };
const SP_YMIN = 175, SP_YMAX = 440;

const spHex = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const spMix = (a, b, t) => { const p = h => parseInt(h.slice(1), 16), x = p(a), y = p(b), m = (s) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t); return `rgb(${m(16)},${m(8)},${m(0)})`; };
const spInfo = id => room.players.find(p => p.id === id) || {};

function renderSpace(s) {
  if (!$("spaceCanvas")) {
    $("gameContent").innerHTML = `
      <div class="sp-wrap">
        <div class="sp-mission"><div class="sp-zone"><span id="spZone">Asteroid Belt</span><b>TEAM <em id="spaceTeamScore">0</em></b></div><div class="sp-prog"><i id="spProg"></i>${SP_BOSS.map(f => `<u style="left:${f / SP_END * 100}%">☠</u>`).join("")}</div></div>
        <div id="spacePlayers" class="sp-squad"></div>
        <div class="sp-stage"><canvas id="spaceCanvas" width="720" height="940"></canvas></div>
        <div class="sp-deck">
          <button class="sp-btn sp-move" id="spL" aria-label="Move left">◀</button>
          <button class="sp-btn sp-fire" id="spF" aria-label="Fire">🔥<span>FIRE</span></button>
          <button class="sp-btn sp-nova" id="spN" aria-label="Nova bomb"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" class="bg"/><circle cx="18" cy="18" r="15" class="fg" id="spRing"/></svg><span id="spNovaT">NOVA</span></button>
          <button class="sp-btn sp-move" id="spR" aria-label="Move right">▶</button>
        </div>
        <div class="sp-deck sp-vert">
          <button class="sp-btn sp-move" id="spU" aria-label="Fly up">▲<span>UP</span></button>
          <button class="sp-btn sp-move" id="spD" aria-label="Fly down">▼<span>DOWN</span></button>
        </div>
        <p class="sp-help">Drag on the screen to fly (up, down, left, right) and auto-fire · or hold <b>◀ ▶ ▲ ▼</b> and <b>FIRE</b> · keys: <b>A / D</b> sideways, <b>W / S</b> up and down, <b>Space</b>, <b>B</b> = Nova bomb. Kill ships to charge Nova.</p>
        <h2 id="spaceOver"></h2>
      </div>`;
    spaceBind();
  }
  const total = Object.values(s.players).reduce((n, p) => n + p.score, 0);
  $("spaceTeamScore").textContent = total;
  const z = Math.min(2, Math.floor(s.frame / SP_END * 3));
  $("spZone").textContent = "Zone " + (z + 1) + " · " + SP_ZONES[z].name;
  $("spProg").style.width = Math.min(100, s.frame / SP_END * 100) + "%";
  const cards = Object.entries(s.players).map(([id, p]) => {
    const r = spInfo(id), col = r.color || "#5b7cff";
    const hearts = Array.from({ length: Math.max(3, p.health) }, (_, i) => `<i class="${i < p.health ? "on" : ""}"></i>`).join("");
    return `<div class="sp-pilot${id === myId ? " me" : ""}${p.alive ? "" : " down"}" style="--c:${col}"><span class="sp-av">${r.avatar || "🚀"}</span><div class="sp-pi"><b>${escapeHtml(r.name || "Pilot")}</b><div class="sp-hearts">${hearts}</div><div class="sp-bar"><i style="width:${p.charge || 0}%"></i></div></div><div class="sp-sc">${p.score}<small>${p.shield ? "🛡️" : ""}${p.rapid > s.frame ? "⚡" : ""}${!p.alive ? "💥" : ""}</small></div></div>`;
  }).join("");
  if ($("spacePlayers").dataset.k !== cards) { $("spacePlayers").dataset.k = cards; $("spacePlayers").innerHTML = cards; }
  const me = s.players[myId], ready = me && me.alive && me.charge >= 100;
  const nb = $("spN"); if (nb) { nb.classList.toggle("ready", !!ready); nb.disabled = !ready; $("spRing").style.strokeDashoffset = 94.2 * (1 - (me ? me.charge : 0) / 100); $("spNovaT").textContent = ready ? "NOVA!" : Math.floor(me ? me.charge : 0) + "%"; }
  $("spaceOver").textContent = s.over ? (Object.values(s.players).some(p => p.alive) ? "🏆 Mission complete! The squad survived." : "💥 Mission failed. The squad was destroyed.") : "";
  spaceUpgradeUI(me, s);
  spaceFx.last = { s, t: performance.now() };
  if (!spaceFx.raf) spaceFx.raf = requestAnimationFrame(spaceFrame);
  if (!spaceFx.timer) spaceFx.timer = setInterval(spaceSend, 45);
}

// ---------- controls ----------
function spaceBind() {
  const cv = $("spaceCanvas");
  cv.style.touchAction = "none";
  const at = e => {
    const r = cv.getBoundingClientRect();
    spaceCtl.tx = Math.max(20, Math.min(340, (e.clientX - r.left) / r.width * SPW));
    // on touch screens the rocket flies a little above the finger so it stays visible
    spaceCtl.ty = Math.max(SP_YMIN, Math.min(SP_YMAX, (e.clientY - r.top) / r.height * SPH - (e.pointerType === "touch" ? 48 : 0)));
  };
  cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); spaceCtl.drag = true; at(e); });
  cv.addEventListener("pointermove", e => { if (spaceCtl.drag) at(e); });
  const up = () => { spaceCtl.drag = false; };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  const hold = (id, key) => { const b = $(id); const on = v => e => { e.preventDefault(); spaceCtl[key] = v; }; b.addEventListener("pointerdown", on(true)); ["pointerup", "pointerleave", "pointercancel"].forEach(t => b.addEventListener(t, on(false))); b.addEventListener("contextmenu", e => e.preventDefault()); };
  hold("spL", "l"); hold("spR", "r"); hold("spU", "u"); hold("spD", "d"); hold("spF", "fire");
  $("spN").addEventListener("click", () => socket.emit("space:bomb"));
}
function spaceSend() {
  if (currentGame !== "space" || !$("spaceCanvas")) { clearInterval(spaceFx.timer); spaceFx.timer = 0; return; }
  const s = room && room.state; if (!s || s.over) return;
  const fire = spaceCtl.fire || spaceCtl.drag;
  if (spaceCtl.drag) socket.emit("space:move", { x: spaceCtl.tx, y: spaceCtl.ty });
  if (spaceCtl.l || spaceCtl.r || spaceCtl.u || spaceCtl.d || fire) socket.emit("space:input", { left: spaceCtl.l && !spaceCtl.r, right: spaceCtl.r && !spaceCtl.l, up: spaceCtl.u && !spaceCtl.d, down: spaceCtl.d && !spaceCtl.u, shoot: fire });
}
function spaceInput(which) { socket.emit("space:input", { left: which === "left", right: which === "right", shoot: which === "shoot" }); }
const SP_KEYS = { ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r", ArrowUp: "u", KeyW: "u", ArrowDown: "d", KeyS: "d", Space: "fire" };
window.addEventListener("keydown", e => {
  if (currentGame !== "space" || carTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === "KeyB" || e.code === "KeyN" || e.code === "Enter") { e.preventDefault(); socket.emit("space:bomb"); return; }
  const k = SP_KEYS[e.code]; if (k) { e.preventDefault(); spaceCtl[k] = true; }
});
window.addEventListener("keyup", e => { const k = SP_KEYS[e.code]; if (k) spaceCtl[k] = false; });
window.addEventListener("blur", () => { spaceCtl.l = spaceCtl.r = spaceCtl.u = spaceCtl.d = spaceCtl.fire = spaceCtl.drag = false; });

// ---------- effects ----------
function spBoom(x, y, big) {
  const F = spaceFx;
  F.rings.push({ x, y, r: 4, max: big ? 70 : 34, life: .5, max2: .5, c: "#ffb347" });
  if (big) F.rings.push({ x, y, r: 2, max: 110, life: .7, max2: .7, c: "#ffffff" });
  const n = big ? 34 : 15;
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (big ? 40 : 25) + Math.random() * (big ? 190 : 130); F.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .5 + Math.random() * .5, max: 1, c: ["#fff3b0", "#ffb347", "#ff6a2f", "#ff3b3b"][i & 3], sz: 1.6 + Math.random() * 2.4, g: 0 }); }
  for (let i = 0; i < (big ? 8 : 4); i++) F.parts.push({ x: x + (Math.random() - .5) * 16, y: y + (Math.random() - .5) * 16, vx: (Math.random() - .5) * 40, vy: (Math.random() - .5) * 40, life: .9, max: .9, c: "#55556a", sz: 6 + Math.random() * 6, smoke: 1 });
  F.shake = Math.max(F.shake, big ? .5 : .1);
  sfx.play("boom");
}
function spaceEvents(s) {
  if (spaceFx.seen === s.frame) return;
  const F = spaceFx;
  if (F.seen > s.frame) { F.parts = []; F.rings = []; F.over = false; }   // new match
  F.seen = s.frame;
  for (const f of s.fx || []) {
    if (f.k === "boom") spBoom(f.x, f.y, f.big);
    else if (f.k === "spark") for (let i = 0; i < 4; i++) F.parts.push({ x: f.x, y: f.y, vx: (Math.random() - .5) * 140, vy: (Math.random() - .8) * 120, life: .3, max: .3, c: "#ffe27a", sz: 1.6 });
    else if (f.k === "hit") { F.flash = .9; F.shake = Math.max(F.shake, .35); sfx.play("crash"); sfx.haptic(80); }
    else if (f.k === "pick") { F.rings.push({ x: f.x, y: f.y, r: 6, max: 40, life: .5, max2: .5, c: "#6cf0ff" }); sfx.play("coin"); }
    else if (f.k === "nova") { F.rings.push({ x: f.x, y: f.y, r: 10, max: 520, life: .9, max2: .9, c: "#ffffff", nova: 1 }); F.flash = 1.3; F.shake = .6; sfx.play("nova"); sfx.haptic([60, 40, 120]); }
  }
  const z = Math.min(2, Math.floor(s.frame / SP_END * 3));
  if (F.lastZone !== z) { if (F.lastZone >= 0) F.ann = { text: "ZONE " + (z + 1) + " · " + SP_ZONES[z].name.toUpperCase(), t: 2.6, c: SP_ZONES[z].b }; F.lastZone = z; }
  if (s.boss && !F.lastBoss) { F.ann = { text: "⚠ WARNING · " + ["MOTHERSHIP", "HYDRA", "DREADNOUGHT"][s.boss.kind || 0], t: 3, c: "#ff3b5c" }; sfx.play("warn"); }
  F.lastBoss = !!s.boss;
}

// ---------- drawing helpers ----------
// rocket skins (unlocked in Profile > Rewards): body colours, flame colours and wing style
const SP_SKINS = {
  falcon: { body: ["#7b8fb8", "#eaf2ff", "#b4c6e6", "#5a6f99"], flame: ["#38bdf8", "#7dd3fc", "#ffffff"], wing: "#38bdf8", wings: "jet" },
  phoenix: { body: ["#a33a1a", "#ffd9a0", "#e8903a", "#7a2410"], flame: ["#ff3d00", "#ffb300", "#fff7c8"], wing: "#ff6a00", wings: "fire", long: 1.5 },
  stealth: { body: ["#0b0f1a", "#2a3550", "#161d30", "#070a12"], flame: ["#8b5cff", "#c4b5fd", "#ffffff"], wing: "#8b5cff", wings: "jet" },
  nova: { body: ["#5b21b6", "#fdf4ff", "#c4b5fd", "#4c1d95"], flame: ["#22d3ee", "#a5f3fc", "#ffffff"], wing: "#f0abfc", wings: "jet", rainbow: 1, long: 1.25 }
};
function spRocket(x, cx, cy, sc, col, o) {
  x.save(); x.translate(cx, cy); x.scale(sc, sc);
  const fl = o.flame || 1, sk = SP_SKINS[o.skin] || null;
  if (sk && sk.rainbow) col = `hsl(${(o.t / 6) % 360},90%,62%)`;
  const FL = sk ? sk.flame : ["#ff7a18", "#ffd84a", "#fff"], BG = sk ? sk.body : ["#9aa4bb", "#ffffff", "#d3dae8", "#7f8aa3"];
  // exhaust flame + glow
  const g = x.createRadialGradient(0, 30, 1, 0, 34, 30 * fl); g.addColorStop(0, "#fff7c8aa"); g.addColorStop(.4, "#ff9a3c55"); g.addColorStop(1, "#ff5a1f00");
  x.fillStyle = g; x.fillRect(-30, 14, 60, 56);
  const L = (16 + fl * 12) * (sk && sk.long || 1);
  x.fillStyle = FL[0]; x.beginPath(); x.moveTo(-5.5, 26); x.quadraticCurveTo(0, 26 + L * 1.35, 5.5, 26); x.fill();
  x.fillStyle = FL[1]; x.beginPath(); x.moveTo(-3.6, 26); x.quadraticCurveTo(0, 26 + L, 3.6, 26); x.fill();
  x.fillStyle = FL[2]; x.beginPath(); x.moveTo(-1.8, 26); x.quadraticCurveTo(0, 26 + L * .55, 1.8, 26); x.fill();
  // side boosters + fins
  for (const d of [-1, 1]) {
    x.fillStyle = col; x.beginPath(); x.moveTo(d * 10, 4); x.lineTo(d * 25, 28); x.lineTo(d * 22, 31); x.lineTo(d * 10, 23); x.closePath(); x.fill();
    x.fillStyle = "#0004"; x.beginPath(); x.moveTo(d * 10, 14); x.lineTo(d * 22, 31); x.lineTo(d * 10, 23); x.closePath(); x.fill();
    x.fillStyle = "#dfe5f2"; x.beginPath(); x.roundRect(d * 12 - 3.5, 6, 7, 20, 3); x.fill();
    x.fillStyle = col; x.fillRect(d * 12 - 3.5, 6, 7, 4);
  }
  // skin wings
  if (sk) for (const d of [-1, 1]) {
    x.fillStyle = sk.wing; x.beginPath(); x.moveTo(d * 10, -8); x.lineTo(d * 36, 24); x.lineTo(d * 28, 27); x.lineTo(d * 10, 16); x.closePath(); x.fill();
    x.fillStyle = "#0004"; x.beginPath(); x.moveTo(d * 10, 4); x.lineTo(d * 30, 26); x.lineTo(d * 10, 16); x.closePath(); x.fill();
    if (sk.wings === "fire") { x.fillStyle = "#ffd84a"; x.beginPath(); x.moveTo(d * 24, 8); x.lineTo(d * 38, 30); x.lineTo(d * 30, 24); x.closePath(); x.fill(); }
  }
  // body
  const bg = x.createLinearGradient(-12, 0, 12, 0); bg.addColorStop(0, BG[0]); bg.addColorStop(.35, BG[1]); bg.addColorStop(.7, BG[2]); bg.addColorStop(1, BG[3]);
  x.fillStyle = bg; x.beginPath(); x.moveTo(0, -36); x.bezierCurveTo(10, -26, 12, -10, 12, 4); x.lineTo(12, 20); x.quadraticCurveTo(12, 26, 8, 26); x.lineTo(-8, 26); x.quadraticCurveTo(-12, 26, -12, 20); x.lineTo(-12, 4); x.bezierCurveTo(-12, -10, -10, -26, 0, -36); x.fill();
  // nose cone
  x.save(); x.clip(); const ng = x.createLinearGradient(-12, 0, 12, 0); ng.addColorStop(0, "#00000040"); ng.addColorStop(.3, "#ffffff55"); ng.addColorStop(1, "#00000055");
  x.fillStyle = col; x.fillRect(-14, -38, 28, 25); x.fillStyle = ng; x.fillRect(-14, -38, 28, 25);
  x.fillStyle = col; x.fillRect(-14, 13, 28, 4); x.fillStyle = "#0003"; x.fillRect(-14, 17, 28, 1.4); x.restore();
  // window
  x.fillStyle = "#1c2438"; x.beginPath(); x.arc(0, -4, 6.4, 0, 7); x.fill();
  const wg = x.createRadialGradient(-2, -6, 1, 0, -4, 5.4); wg.addColorStop(0, "#d7fbff"); wg.addColorStop(.5, "#5cc8ff"); wg.addColorStop(1, "#1f5fa6");
  x.fillStyle = wg; x.beginPath(); x.arc(0, -4, 5, 0, 7); x.fill(); x.fillStyle = "#fff9"; x.beginPath(); x.ellipse(-1.8, -6, 1.8, 1, -.6, 0, 7); x.fill();
  // nozzle
  x.fillStyle = "#3a4050"; x.beginPath(); x.moveTo(-7, 26); x.lineTo(7, 26); x.lineTo(5, 31); x.lineTo(-5, 31); x.fill(); x.fillStyle = "#ff9a3c"; x.fillRect(-4, 29.4, 8, 1.6);
  if (o.rapid) { x.fillStyle = "#ffe27a"; for (const d of [-1, 1]) { x.beginPath(); x.arc(d * 18, 18, 2.4, 0, 7); x.fill(); } }
  x.restore();
  if (o.shield) {
    const t = o.t / 400, r = 34 + Math.sin(t) * 1.5, sg = x.createRadialGradient(cx, cy, r * .5, cx, cy, r); sg.addColorStop(0, "#38bdf800"); sg.addColorStop(.8, "#38bdf833"); sg.addColorStop(1, "#8be9ffcc");
    x.fillStyle = sg; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.strokeStyle = "#bff4ff"; x.lineWidth = 1; x.beginPath(); x.arc(cx, cy, r, t, t + 2); x.stroke();
  }
}
function spEnemy(x, e, now, flash) {
  x.save(); x.translate(e.x, e.y); const t = e.type || 0, pulse = .6 + .4 * Math.sin(now / 90 + (e.id || 0));
  if (t === 0) {   // scout: teal dart
    x.fillStyle = "#38f5c8"; x.globalAlpha = .35 * pulse; x.beginPath(); x.arc(0, -10, 9, 0, 7); x.fill(); x.globalAlpha = 1;
    const g = x.createLinearGradient(-12, 0, 12, 0); g.addColorStop(0, "#0f766e"); g.addColorStop(.5, "#5eead4"); g.addColorStop(1, "#115e59");
    x.fillStyle = g; x.beginPath(); x.moveTo(0, 15); x.lineTo(-13, -10); x.lineTo(-4, -5); x.lineTo(0, -12); x.lineTo(4, -5); x.lineTo(13, -10); x.closePath(); x.fill();
    x.fillStyle = "#06201d"; x.beginPath(); x.moveTo(0, 8); x.lineTo(-3.4, -2); x.lineTo(3.4, -2); x.fill(); x.fillStyle = "#ff3b5c"; x.beginPath(); x.arc(0, 1, 1.6, 0, 7); x.fill();
  } else if (t === 1) {   // fighter: violet winged
    x.fillStyle = "#c084fc"; x.globalAlpha = .3 * pulse; x.beginPath(); x.arc(-8, -12, 6, 0, 7); x.arc(8, -12, 6, 0, 7); x.fill(); x.globalAlpha = 1;
    const wg = x.createLinearGradient(-26, 0, 26, 0); wg.addColorStop(0, "#581c87"); wg.addColorStop(.5, "#a855f7"); wg.addColorStop(1, "#581c87");
    x.fillStyle = wg; x.beginPath(); x.moveTo(0, 8); x.lineTo(-26, -8); x.lineTo(-22, -14); x.lineTo(-8, -6); x.lineTo(8, -6); x.lineTo(22, -14); x.lineTo(26, -8); x.closePath(); x.fill();
    x.fillStyle = "#ff3b5c"; x.beginPath(); x.moveTo(-26, -8); x.lineTo(-22, -14); x.lineTo(-20, -6); x.fill(); x.beginPath(); x.moveTo(26, -8); x.lineTo(22, -14); x.lineTo(20, -6); x.fill();
    const hg = x.createLinearGradient(-8, 0, 8, 0); hg.addColorStop(0, "#3b0764"); hg.addColorStop(.5, "#d8b4fe"); hg.addColorStop(1, "#3b0764");
    x.fillStyle = hg; x.beginPath(); x.ellipse(0, -2, 8, 15, 0, 0, 7); x.fill();
    x.fillStyle = "#0b1020"; x.beginPath(); x.ellipse(0, 2, 3.4, 5.5, 0, 0, 7); x.fill(); x.fillStyle = "#7cf3ff"; x.beginPath(); x.ellipse(-.8, .6, 1.2, 2, 0, 0, 7); x.fill();
    x.fillStyle = "#222"; x.fillRect(-13, 2, 3, 8); x.fillRect(10, 2, 3, 8);
  } else {   // bomber: armoured gunship
    x.fillStyle = "#fb923c"; x.globalAlpha = .3 * pulse; x.beginPath(); x.arc(-14, -16, 8, 0, 7); x.arc(14, -16, 8, 0, 7); x.fill(); x.globalAlpha = 1;
    const bg = x.createLinearGradient(-32, 0, 32, 0); bg.addColorStop(0, "#334155"); bg.addColorStop(.5, "#94a3b8"); bg.addColorStop(1, "#334155");
    x.fillStyle = bg; x.beginPath(); x.moveTo(-32, -4); x.lineTo(-20, -18); x.lineTo(20, -18); x.lineTo(32, -4); x.lineTo(22, 12); x.lineTo(8, 18); x.lineTo(-8, 18); x.lineTo(-22, 12); x.closePath(); x.fill();
    x.fillStyle = "#1e293b"; x.beginPath(); x.moveTo(-18, -12); x.lineTo(18, -12); x.lineTo(12, 8); x.lineTo(-12, 8); x.fill();
    x.strokeStyle = "#cbd5e1aa"; x.lineWidth = 1; x.beginPath(); x.moveTo(-26, -4); x.lineTo(26, -4); x.stroke();
    x.fillStyle = Math.floor(now / 250 + (e.id || 0)) & 1 ? "#ff3b3b" : "#7f1d1d"; x.beginPath(); x.arc(0, -3, 4.2, 0, 7); x.fill();
    x.fillStyle = "#fb923c"; for (const d of [-1, 1]) { x.beginPath(); x.arc(d * 20, 4, 3.4, 0, 7); x.fill(); x.fillStyle = "#475569"; x.fillRect(d * 20 - 1.4, 6, 2.8, 9); x.fillStyle = "#fb923c"; }
  }
  if (flash) { x.fillStyle = "#ffffffaa"; x.beginPath(); x.arc(0, 0, t === 2 ? 30 : t === 1 ? 22 : 15, 0, 7); x.fill(); }
  if (e.max > 1 && e.hp < e.max) { x.fillStyle = "#0009"; x.fillRect(-14, -26, 28, 4); x.fillStyle = e.hp / e.max > .4 ? "#4ade80" : "#fb7185"; x.fillRect(-13, -25, 26 * e.hp / e.max, 2); }
  x.restore();
}
function spBoss(x, b, now) {
  x.save(); x.translate(b.x, b.y); if (b.kind) x.filter = `hue-rotate(${b.kind * 120}deg)`;
  const hover = Math.sin(now / 400) * 2; x.translate(0, hover);
  const gl = x.createRadialGradient(0, 8, 10, 0, 10, 90); gl.addColorStop(0, "#ff3b5c55"); gl.addColorStop(1, "#ff3b5c00"); x.fillStyle = gl; x.fillRect(-100, -50, 200, 130);
  const hg = x.createLinearGradient(0, -22, 0, 26); hg.addColorStop(0, "#8b95ad"); hg.addColorStop(.5, "#3c455c"); hg.addColorStop(1, "#181d2b");
  x.fillStyle = hg; x.beginPath(); x.ellipse(0, 6, 62, 22, 0, 0, 7); x.fill();
  x.fillStyle = "#0e1220"; x.beginPath(); x.ellipse(0, 14, 40, 10, 0, 0, 7); x.fill();
  const dg = x.createRadialGradient(-6, -18, 2, 0, -12, 26); dg.addColorStop(0, "#c8fbff"); dg.addColorStop(.5, "#3dbdd8"); dg.addColorStop(1, "#134b66");
  x.fillStyle = dg; x.beginPath(); x.ellipse(0, -8, 24, 18, 0, Math.PI, 0); x.fill(); x.fillStyle = "#0a2a3a"; x.beginPath(); x.ellipse(0, -9, 6, 8, 0, 0, 7); x.fill(); x.fillStyle = "#7cf3ff"; x.fillRect(-3, -12, 2, 2); x.fillRect(2, -12, 2, 2);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + now / 500, lx = Math.cos(a) * 52, ly = 6 + Math.sin(a) * 9; if (Math.sin(a) < -.2) continue; x.fillStyle = (i & 1) ? "#ff3b5c" : "#ffd84a"; x.beginPath(); x.arc(lx, ly, 2.2, 0, 7); x.fill(); }
  x.fillStyle = "#222a3d"; for (const d of [-1, 1]) { x.fillRect(d * 30 - 4, 22, 8, 12); x.fillStyle = "#ff3b5c"; x.beginPath(); x.arc(d * 30, 36, 3 + Math.sin(now / 120) * .8, 0, 7); x.fill(); x.fillStyle = "#222a3d"; }
  x.fillStyle = "#ff3b5c"; x.beginPath(); x.arc(0, 26, 5, 0, 7); x.fill();
  x.restore();
  // health bar
  x.fillStyle = "#000a"; x.beginPath(); x.roundRect(72, 6, 276, 14, 7); x.fill();
  const f = Math.max(0, b.hp) / b.max, g = x.createLinearGradient(75, 0, 345, 0); g.addColorStop(0, "#ff3b5c"); g.addColorStop(1, f > .4 ? "#ff8a3d" : "#ffd84a");
  x.fillStyle = g; x.beginPath(); x.roundRect(75, 9, 270 * f, 8, 4); x.fill();
  x.fillStyle = "#fff"; x.font = "bold 9px Arial"; x.fillText("MOTHERSHIP", 10, 17);
}

// ---------- the frame ----------
function spaceFrame(now) {
  const F = spaceFx; F.raf = 0;
  const L = F.last, c = $("spaceCanvas");
  if (!L || !c || currentGame !== "space" || !room) return;
  F.raf = requestAnimationFrame(spaceFrame);
  const dt = Math.min(.05, (now - (F.t || now)) / 1000); F.t = now;
  if (F.cv !== c) { c.width = SPW * 2; c.height = SPH * 2; F.cx = c.getContext("2d"); F.cv = c; F.stars = null; }
  const s = L.s, x = F.cx, tk = Math.min(1.3, (now - L.t) / 50), running = !s.over;
  spaceEvents(s);
  x.setTransform(2, 0, 0, 2, 0, 0);
  if (!F.stars) {
    const r = (a => () => (a = (a * 16807) % 2147483647) / 2147483647)(777);
    F.stars = Array.from({ length: 90 }, (_, i) => ({ x: r() * SPW, y: r() * SPH, l: i % 3, tw: r() * 6 }));
    F.rocks = Array.from({ length: 5 }, () => ({ x: r() * SPW, y: r() * SPH, s: 5 + r() * 10, v: 6 + r() * 14, a: r() * 6, pts: Array.from({ length: 8 }, (_, k) => .65 + r() * .5) }));
  }
  F.bgy += dt * (running ? 1 : .3);
  const zf = Math.min(2.999, s.frame / SP_END * 3), z0 = Math.floor(zf), z1 = Math.min(2, z0 + 1), zt = Math.min(1, Math.max(0, (zf - z0 - .8) / .2)), ZA = SP_ZONES[z0], ZB = SP_ZONES[z1];
  x.save();
  if (F.shake > 0) { F.shake = Math.max(0, F.shake - dt); x.translate((Math.random() - .5) * F.shake * 16, (Math.random() - .5) * F.shake * 16); }
  // sky
  const sg = x.createLinearGradient(0, 0, 0, SPH); sg.addColorStop(0, spMix(ZA.sky[0], ZB.sky[0], zt)); sg.addColorStop(1, spMix(ZA.sky[1], ZB.sky[1], zt)); x.fillStyle = sg; x.fillRect(-10, -10, SPW + 20, SPH + 20);
  const ca = spMix(ZA.a, ZB.a, zt);
  for (let i = 0; i < 3; i++) { const nx = 60 + i * 130 + Math.sin(F.bgy / 6 + i * 2) * 30, ny = 120 + ((F.bgy * (6 + i * 3) + i * 170) % 560) - 90, ng = x.createRadialGradient(nx, ny, 4, nx, ny, 150); ng.addColorStop(0, ca.replace("rgb", "rgba").replace(")", ",.3)")); ng.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = ng; x.fillRect(nx - 150, ny - 150, 300, 300); }
  // planet
  const py = ((F.bgy * 5) % (SPH + 360)) - 170, pr = 52, pg = x.createRadialGradient(262, py - 16, 4, 270, py, pr); pg.addColorStop(0, spMix(ZA.planet[0], ZB.planet[0], zt)); pg.addColorStop(1, spMix(ZA.planet[1], ZB.planet[1], zt));
  x.fillStyle = pg; x.beginPath(); x.arc(270, py, pr, 0, 7); x.fill(); x.fillStyle = "#00000066"; x.beginPath(); x.arc(286, py + 10, pr, 0, 7); x.arc(270, py, pr, 0, 7, true); x.fill("evenodd");
  x.strokeStyle = "#ffffff44"; x.lineWidth = 5; x.beginPath(); x.ellipse(270, py, pr * 1.7, pr * .32, -.35, 0, 7); x.stroke();
  // stars (3 parallax layers; streak when fast)
  for (const st of F.stars) { const sp = [10, 26, 55][st.l], yy = (st.y + F.bgy * sp) % SPH, tw = .55 + .45 * Math.sin(now / 500 + st.tw); x.globalAlpha = tw * (.4 + st.l * .3); x.fillStyle = st.l === 2 ? "#cfe8ff" : "#fff"; x.fillRect(st.x, yy, st.l + .9, st.l === 2 ? 4 + sp * .04 : st.l + .9); }
  x.globalAlpha = 1;
  for (const k of F.rocks) { const yy = (k.y + F.bgy * k.v) % (SPH + 40) - 20; x.save(); x.translate(k.x, yy); x.rotate(k.a + F.bgy * .3); x.fillStyle = "#3b3f52"; x.beginPath(); k.pts.forEach((m, i) => { const a = i / 8 * 6.283; i ? x.lineTo(Math.cos(a) * k.s * m, Math.sin(a) * k.s * m) : x.moveTo(k.s * m, 0); }); x.fill(); x.fillStyle = "#ffffff15"; x.fillRect(-k.s * .4, -k.s * .5, k.s * .5, 2); x.restore(); }

  // drops
  for (const d of s.drops || []) {
    const y = d.y + 2 * tk, col = { rapid: "#ffd84a", shield: "#38bdf8", heart: "#ff5a7a", nova: "#c084fc" }[d.type] || "#fff", p = 1 + .15 * Math.sin(now / 160);
    const g = x.createRadialGradient(d.x, y, 2, d.x, y, 20 * p); g.addColorStop(0, col + "cc"); g.addColorStop(1, col + "00"); x.fillStyle = g; x.fillRect(d.x - 22, y - 22, 44, 44);
    x.fillStyle = "#0b1020"; x.beginPath(); x.arc(d.x, y, 11, 0, 7); x.fill(); x.strokeStyle = col; x.lineWidth = 2; x.stroke();
    x.font = "13px Arial"; x.textAlign = "center"; x.fillStyle = "#fff"; x.fillText({ rapid: "⚡", shield: "🛡", heart: "❤", nova: "☢" }[d.type] || "★", d.x, y + 5); x.textAlign = "left";
  }
  // enemies
  for (const e of s.enemies || []) { const m = e.type === 0 ? 1.15 : e.type === 2 ? .62 : .9, sp = (2.7 + Math.min(1.5, s.frame / 1500)) * m; spEnemy(x, { ...e, y: e.y + sp * tk }, now, s.frame - (e.hit || -99) < 3); }
  if (s.boss) spBoss(x, { ...s.boss, x: s.boss.x + 2.2 * s.boss.dir * tk }, now);
  // enemy shots
  for (const b of s.ebullets || []) { const bx = b.x + (b.vx || 0) * tk, by = b.y + 5 * tk, g = x.createRadialGradient(bx, by, 0, bx, by, 9); g.addColorStop(0, "#fff"); g.addColorStop(.35, "#ff8a3d"); g.addColorStop(1, "#ff3b3b00"); x.fillStyle = g; x.fillRect(bx - 10, by - 14, 20, 28); }
  // pilots' shots
  x.globalCompositeOperation = "lighter";
  for (const [id, p] of Object.entries(s.players)) { const col = spInfo(id).color || "#5bd0ff"; for (const b of p.bullets) { const by = b.y - 9 * tk, bx = b.x + (b.vx || 0) * tk; x.strokeStyle = spHex(col, .35); x.lineWidth = 6; x.lineCap = "round"; x.beginPath(); x.moveTo(bx, by); x.lineTo(bx, by + 14); x.stroke(); x.strokeStyle = "#fff"; x.lineWidth = 2; x.beginPath(); x.moveTo(bx, by + 1); x.lineTo(bx, by + 12); x.stroke(); } }
  x.globalCompositeOperation = "source-over";
  // rockets
  for (const [id, p] of Object.entries(s.players)) {
    if (!p.alive) continue;
    F.vis[id] = F.vis[id] === undefined ? p.x : F.vis[id] + (p.x - F.vis[id]) * Math.min(1, dt * 18);
    const pyT = p.y === undefined ? 432 : p.y;
    F.visY = F.visY || {}; F.visY[id] = F.visY[id] === undefined ? pyT : F.visY[id] + (pyT - F.visY[id]) * Math.min(1, dt * 18);
    const py = F.visY[id], px = F.vis[id], r = spInfo(id), col = r.color || "#5b7cff", flame = .8 + .4 * Math.sin(now / 40 + px), hurt = s.frame - p.hurt < 8 && (Math.floor(now / 60) & 1);
    for (let i = 0; i < 2; i++) F.parts.push({ x: px + (Math.random() - .5) * 5, y: py + 28, vx: (Math.random() - .5) * 20, vy: 60 + Math.random() * 80, life: .35, max: .35, c: ["#ffd84a", "#ff8a3d", "#ff5a1f"][i + (Math.random() > .6 ? 1 : 0)], sz: 1.5 + Math.random() * 1.6 });
    x.globalAlpha = hurt ? .35 : 1; spRocket(x, px, py, 1, col, { skin: spInfo(id).rocket, flame, shield: p.shield, rapid: p.rapid > s.frame, t: now }); x.globalAlpha = 1;
    if (id === myId) { x.fillStyle = "#ffd84a"; x.beginPath(); x.moveTo(px, py + 36); x.lineTo(px - 5, py + 42); x.lineTo(px + 5, py + 42); x.fill(); }
    else { x.font = "bold 9px Arial"; x.textAlign = "center"; x.fillStyle = "#fff"; x.fillText((r.name || "").slice(0, 8), px, py - 36); x.textAlign = "left"; }
  }
  // explosions, sparks, smoke
  x.globalCompositeOperation = "lighter";
  F.rings = F.rings.filter(r => (r.life -= dt) > 0);
  for (const r of F.rings) { const k = 1 - r.life / r.max2, rad = r.r + (r.max - r.r) * Math.sqrt(k); x.globalAlpha = Math.max(0, 1 - k); if (r.nova) { x.strokeStyle = "#e9d5ff"; x.lineWidth = 14 * (1 - k) + 2; x.beginPath(); x.arc(r.x, r.y, rad, 0, 7); x.stroke(); } else { const g = x.createRadialGradient(r.x, r.y, 0, r.x, r.y, rad); g.addColorStop(0, "#fff8"); g.addColorStop(.5, r.c + "88"); g.addColorStop(1, r.c + "00"); x.fillStyle = g; x.beginPath(); x.arc(r.x, r.y, rad, 0, 7); x.fill(); } }
  x.globalAlpha = 1;
  F.parts = F.parts.filter(p => (p.life -= dt) > 0); if (F.parts.length > 520) F.parts.splice(0, F.parts.length - 520);
  for (const p of F.parts) { const k = p.life / p.max; if (p.smoke) { x.globalCompositeOperation = "source-over"; x.globalAlpha = k * .35; x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, p.sz * (1.6 - k), 0, 7); x.fill(); x.globalCompositeOperation = "lighter"; } else { x.globalAlpha = k; x.fillStyle = p.c; x.fillRect(p.x - p.sz / 2, p.y - p.sz / 2, p.sz, p.sz); } p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .985; }
  x.globalCompositeOperation = "source-over"; x.globalAlpha = 1;
  x.restore();

  // flash + announcements + end screen (not shaken)
  if (F.flash > 0) { x.fillStyle = `rgba(255,${F.flash > 1 ? 255 : 60},${F.flash > 1 ? 255 : 80},${Math.min(.55, F.flash * .3)})`; x.fillRect(0, 0, SPW, SPH); F.flash = Math.max(0, F.flash - dt * 2.2); }
  if (F.ann && (F.ann.t -= dt) > 0) { const a = Math.min(1, F.ann.t, (3 - F.ann.t) * 3); x.globalAlpha = Math.max(0, a); x.fillStyle = "#000a"; x.fillRect(0, 150, SPW, 44); x.fillStyle = F.ann.c; x.font = "bold 17px Arial"; x.textAlign = "center"; x.fillText(F.ann.text, SPW / 2, 178); x.textAlign = "left"; x.globalAlpha = 1; }
  if (s.over) { const win = Object.values(s.players).some(p => p.alive); x.fillStyle = "#000a"; x.fillRect(0, 0, SPW, SPH); x.textAlign = "center"; x.fillStyle = win ? "#6cf0ff" : "#ff5a7a"; x.font = "bold 26px Arial"; x.fillText(win ? "MISSION COMPLETE" : "MISSION FAILED", SPW / 2, 220); x.fillStyle = "#fff"; x.font = "14px Arial"; x.fillText("Team score " + Object.values(s.players).reduce((n, p) => n + p.score, 0), SPW / 2, 248); x.textAlign = "left"; }
  // vignette
  const vg = x.createRadialGradient(SPW / 2, SPH / 2, 170, SPW / 2, SPH / 2, 320); vg.addColorStop(0, "#0000"); vg.addColorStop(1, "#0007"); x.fillStyle = vg; x.fillRect(0, 0, SPW, SPH);
}
