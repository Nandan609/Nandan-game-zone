// Car Racing
// Client code for this game only. Shared helpers ($, socket, room, myId, toast, escapeHtml) come from js/core.

let held = { gas: false, brake: false };
// CAR RACING
function renderCar(s) {
  if (!$("raceCanvas")) {
    $("gameContent").innerHTML = `
      <div class="row" style="justify-content:space-between"><div id="carLevels"></div></div>
      <canvas id="raceCanvas" width="360" height="470"></canvas>
      <p>Distance: <b id="myDistance">0 m</b> / <span id="carTotal"></span> m · Collisions: <b id="myCollisions">0 / 5</b></p>
      <p id="myCarStatus" class="muted">Avoid other cars and traffic. Five collisions eliminate you!</p>
      <p>Hold GAS to accelerate. Hold BRAKE to slow down. Swipe (or tap the left/right side of the road) to change lanes. Keyboard: ↑ gas, ↓ brake, ←/→ lanes.</p>
      <div class="row" style="justify-content:center">
        <button id="gasToggle" onpointerdown="setCarControl('gas',true)" onpointerup="setCarControl('gas',false)" onpointerleave="setCarControl('gas',false)" ontouchcancel="setCarControl('gas',false)">⬆ HOLD GAS</button>
        <button class="red" id="brakeToggle" onpointerdown="setCarControl('brake',true)" onpointerup="setCarControl('brake',false)" onpointerleave="setCarControl('brake',false)" ontouchcancel="setCarControl('brake',false)">BRAKE</button>
        <button onclick="carLane('left')">⬅ LANE</button>
        <button onclick="carLane('right')">LANE ➡</button>
      </div>
      <h3>Standings</h3><div id="carStandings"></div><h2 id="carWinner"></h2>
    `;
  }
  const cv = $("raceCanvas");
  if (cv && !cv.dataset.swipe) {
    cv.dataset.swipe = "1"; cv.style.touchAction = "none"; let sx = null;
    cv.addEventListener("pointerdown", e => { sx = e.clientX; });
    cv.addEventListener("pointerup", e => { if (sx === null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 28) carLane(dx < 0 ? "left" : "right"); else { const r = cv.getBoundingClientRect(); carLane(e.clientX - r.left < r.width / 2 ? "left" : "right"); } });
  }
  $("carTotal").textContent = s.finishDistance;
  const host = room.hostId === myId, open = s.over || s.countdown > 0, key = `${s.level}|${host}|${open}`;
  if ($("carLevels").dataset.key !== key) {
    $("carLevels").dataset.key = key;
    $("carLevels").innerHTML = CAR_TRACKS.map((t, i) => `<button class="${i === (s.level || 0) ? "green" : "secondary"}" ${host && open ? "" : "disabled"} onclick="socket.emit('car:level',{level:${i}})">${i + 1}. ${t[0]}</button>`).join("");
  }
  const mine = s.players[myId];
  if (mine) {
    $("myDistance").textContent = Math.floor(mine.distance) + " m";
    $("myCollisions").textContent = (mine.collisions || 0) + " / 5";
    $("myCarStatus").textContent = mine.eliminated
      ? "💥 You were eliminated after 5 collisions."
      : mine.finished ? "🏁 You reached the finish line!"
      : (mine.collisions >= 3 ? "⚠️ Be careful! " + (5 - mine.collisions) + " collision(s) left." : "Avoid other cars and traffic. Five collisions eliminate you!");
  }
  const entries = Object.entries(s.players);
  $("carStandings").innerHTML = entries.sort((a,b)=>b[1].distance-a[1].distance).map(([id,p],i)=>
    `<div class="player">${i+1}. ${escapeHtml(room.players.find(x=>x.id===id)?.name||"Player")} <span>${Math.floor(p.distance)}m · ${Math.floor(p.speed)} km/h ${p.eliminated?"💥 ELIMINATED":p.finished?"🏁 FINISHED":(p.collisions||0)+"/5 hits"}</span></div>`).join("");
  $("carWinner").textContent = s.over ? (s.winner ? "🏆 " + s.winner + " wins the race!" : "Race over! All racers were eliminated.") : (mine?.eliminated ? "💥 You are eliminated. You lost this race." : mine?.finished ? "You crossed the finish line! Waiting for other racers..." : "");
  drawCar(s);
}

const carVis = {};
const CAR_TRACKS = [   // name, sky, horizon, ground, ground2, scenery, bend
  ["City Streets", "#5aa9e6", "#cfe8ff", "#4d7c46", "#47733f", "city", .5],
  ["Palm Coast", "#ff8a5b", "#ffd59e", "#e5c07b", "#dbb36a", "palm", .8],
  ["Desert Canyon", "#f4a259", "#ffe0a8", "#c9783d", "#bd6d34", "cactus", 1],
  ["Snow Pass", "#7a96b8", "#dfe9f5", "#eef4fb", "#dde7f3", "pine", 1.25],
  ["Night Neon", "#090a24", "#3b1d6e", "#14142e", "#101027", "neon", 1.5]
];
function carBox(x, color, l, t, w, h, r) { x.fillStyle = color; x.beginPath(); x.roundRect ? x.roundRect(l, t, w, h, r) : x.rect(l, t, w, h); x.fill(); }
function carPoly(x, color, pts) { x.fillStyle = color; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.fill(); }
function carSprite(x, cx, base, k, color, skin) {   // rear view of a car, 64 units wide
  x.save(); x.translate(cx, base); x.scale(k, k);
  carBox(x, "#0006", -36, -7, 72, 12, 6);
  carBox(x, "#101014", -33, -20, 14, 22, 4); carBox(x, "#101014", 19, -20, 14, 22, 4);
  if (skin === "truck") { carBox(x, color, -31, -66, 62, 56, 5); x.fillStyle = "#0004"; x.fillRect(-1, -62, 2, 44); }
  else {
    carPoly(x, color, [[-23, -30], [-16, -50], [16, -50], [23, -30]]);
    carPoly(x, "#16324a", [[-19, -31], [-13, -46], [13, -46], [19, -31]]);
    carPoly(x, "#ffffff40", [[-12, -45], [-3, -45], [-12, -32], [-17, -32]]);
    carBox(x, color, -32, -32, 64, 24, 8);
    carBox(x, "#ffffff35", -29, -31, 58, 4, 2);
    if (skin === "sport") { carBox(x, "#15151b", -33, -38, 66, 5, 2); x.fillStyle = "#fff9"; x.fillRect(-4, -50, 8, 4); }
  }
  carBox(x, "#ff2d3d", -28, -25, 15, 6, 2); carBox(x, "#ff2d3d", 13, -25, 15, 6, 2);
  carBox(x, "#f4f4f4", -9, -22, 18, 8, 1); carBox(x, "#1c1c22", -30, -12, 60, 6, 2);
  x.restore();
}
function carProp(x, kind, px, base, k, n) {
  const h = 90 * k;
  if (kind === "city" || kind === "neon") {
    const tall = h * (1.3 + (n % 3) * .5), w = 60 * k;
    x.fillStyle = kind === "neon" ? "#1d1b45" : ["#8d99ae", "#b08968", "#6c8ead"][n % 3]; x.fillRect(px - w / 2, base - tall, w, tall);
    x.fillStyle = kind === "neon" ? ["#ff3df2", "#2ef2ff", "#ffe14a"][n % 3] : "#ffffffaa";
    for (let r = 1; r < 6; r++) x.fillRect(px - w * .35, base - tall + r * tall / 7, w * .7, 4 * k);
  } else if (kind === "cactus") {
    carBox(x, "#2f6b3a", px - 7 * k, base - h, 14 * k, h, 7 * k); carBox(x, "#2f6b3a", px - 24 * k, base - h * .65, 48 * k, 9 * k, 4 * k);
  } else if (kind === "pine") {
    for (let i = 0; i < 3; i++) carPoly(x, i === 2 ? "#e8f1f8" : "#24543f", [[px - (30 - i * 7) * k, base - i * h * .3], [px, base - h * (.6 + i * .3)], [px + (30 - i * 7) * k, base - i * h * .3]]);
  } else {
    x.fillStyle = "#8a5a2b"; x.fillRect(px - 4 * k, base - h, 8 * k, h);
    for (const dx of [-34, -18, 18, 34]) carPoly(x, "#1f8a4c", [[px, base - h - 8 * k], [px + dx * k, base - h + 8 * k], [px, base - h + 4 * k]]);
  }
}
function drawCar(s) {
  const c = $("raceCanvas"); if (!c) return;
  const x = c.getContext("2d"), T = CAR_TRACKS[s.level || 0], FIN = s.finishDistance;
  const mine = s.players[myId] || Object.values(s.players).sort((a, b) => b.distance - a.distance)[0];
  if (!mine) return;
  for (const [id, p] of Object.entries(s.players)) carVis[id] = carVis[id] === undefined ? p.lane : carVis[id] + (p.lane - carVis[id]) * .35;
  const cam = mine.distance - 14, side = ((carVis[s.players[myId] ? myId : ""] ?? 1.5) - 1.5) * 45;
  const turn = T[6] * Math.sin(cam / 110) * Math.min(1, mine.distance / 150);
  const at = d => { const k = 14 / d; return { k, y: 150 + 270 * k, mid: 180 + turn * 190 * Math.pow(Math.min(d, 240) / 240, 1.6) - side * k }; };
  const sky = x.createLinearGradient(0, 0, 0, 170); sky.addColorStop(0, T[1]); sky.addColorStop(1, T[2]);
  x.fillStyle = sky; x.fillRect(0, 0, 360, 470);
  for (let i = -1; i < 6; i++) { const hx = i * 110 - turn * 60; carPoly(x, T[4], [[hx - 80, 166], [hx, 118 + (i & 1) * 20], [hx + 80, 166]]); }
  const ds = []; for (let d = 9; d < 260; d += Math.max(.6, d * .07)) ds.push(d); ds.push(260);
  for (let i = ds.length - 2; i >= 0; i--) {
    const a = at(ds[i]), b = at(ds[i + 1]), pos = cam + ds[i], alt = Math.floor(pos / 9) % 2;
    const quad = (color, l, r) => carPoly(x, color, [[a.mid + l * a.k, a.y + 1], [a.mid + r * a.k, a.y + 1], [b.mid + r * b.k, b.y], [b.mid + l * b.k, b.y]]);
    x.fillStyle = alt ? T[3] : T[4]; x.fillRect(0, b.y, 360, a.y - b.y + 1);
    quad(alt ? "#e63946" : "#fff", -172, 172); quad(alt ? "#4a4e57" : "#464a53", -150, 150);
    if (alt) for (const l of [-75, 0, 75]) quad("#f1f1f1", l - 2, l + 2);
    if (Math.abs(pos - FIN) < 4 || Math.abs(pos) < 3) for (let n = 0; n < 10; n++) quad(n % 2 ? "#fff" : "#111", -150 + n * 30, -120 + n * 30);
  }
  const items = [];
  for (let n = Math.ceil((cam + 12) / 28); n * 28 < cam + 250; n++) {
    const d = n * 28 - cam; items.push([d, a => carProp(x, T[5], a.mid + (n % 2 ? 250 : -250) * a.k, a.y, a.k, Math.abs(n))]);
  }
  for (const o of s.obstacles || []) items.push([o.distance - cam, a => carSprite(x, a.mid + (o.lane - 1.5) * 75 * a.k, a.y, a.k, "#8b8f98", "truck")]);
  for (const [id, p] of Object.entries(s.players)) items.push([p.distance - cam, a => {
    const cx = a.mid + (carVis[id] - 1.5) * 75 * a.k;
    x.globalAlpha = p.eliminated ? .35 : 1; carSprite(x, cx, a.y, a.k, p.color, p.skin); x.globalAlpha = 1;
    if (id === myId) carPoly(x, "#ffd23f", [[cx - 7, a.y - 78 * a.k], [cx + 7, a.y - 78 * a.k], [cx, a.y - 68 * a.k]]);
  }]);
  items.filter(i => i[0] > 9 && i[0] < 250).sort((a, b) => b[0] - a[0]).forEach(i => i[1](at(i[0])));
  carBox(x, "#000a", 8, 8, 344, 38, 10);
  x.fillStyle = "#fff"; x.font = "bold 13px Arial"; x.fillText(T[0] + (Math.abs(turn) > .35 ? (turn > 0 ? "  ➡ bend" : "  ⬅ bend") : ""), 18, 32);
  x.textAlign = "right"; x.fillText(Math.floor(mine.speed) + " km/h", 342, 32); x.textAlign = "left";
  carBox(x, "#0008", 8, 52, 344, 6, 3);
  for (const p of Object.values(s.players)) carBox(x, p.color, 8 + Math.min(1, p.distance / FIN) * 336, 49, 9, 12, 4);
  if (s.countdown > 0) {
    x.fillStyle = "#0007"; x.fillRect(0, 0, 360, 470);
    x.fillStyle = "#fff"; x.font = "bold 120px Arial"; x.textAlign = "center"; x.fillText(String(s.countdown), 180, 270); x.textAlign = "left";
  }
}

function setCarControl(k, value) {
  held[k] = value;
  sendCarInput();
}

function toggleCar(k) {
  held[k] = !held[k];
  sendCarInput();
}

function carLane(d) {
  socket.emit("car:input", {
    left: d === "left",
    right: d === "right",
    gas: held.gas,
    brake: held.brake
  });
}

function sendCarInput() {
  socket.emit("car:input", held);
}

// LUDO BOARD — classic 15 × 15 cross-shaped board

// Keyboard controls (desktop)
window.addEventListener("keydown", e => {
  if (currentGame !== "car") return;
  if (e.key === "ArrowLeft") carLane("left");
  if (e.key === "ArrowRight") carLane("right");
  if (e.key === "ArrowUp" && !held.gas) { held.gas = true; sendCarInput(); }
  if (e.key === "ArrowDown" && !held.brake) { held.brake = true; sendCarInput(); }
});
window.addEventListener("keyup", e => {
  if (currentGame !== "car") return;
  if (e.key === "ArrowUp") { held.gas = false; sendCarInput(); }
  if (e.key === "ArrowDown") { held.brake = false; sendCarInput(); }
});
function carReset() { held = { gas: false, brake: false }; }
