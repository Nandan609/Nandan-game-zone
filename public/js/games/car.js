// Car Racing
// Client code for this game only. Shared helpers ($, socket, room, myId, toast, escapeHtml) come from js/core.

let held = { gas: false, brake: false, nitro: false };
// CAR RACING
function renderCar(s) {
  if (!$("raceCanvas")) {
    $("gameContent").innerHTML = `
      <div id="carGarage" class="car-garage"></div>
      <canvas id="raceCanvas" width="720" height="940"></canvas>
      <p>Distance: <b id="myDistance">0 m</b> / <span id="carTotal"></span> m · Collisions: <b id="myCollisions">0 / 5</b></p>
      <p id="myCarStatus" class="muted">Avoid other cars and traffic. Five collisions eliminate you!</p>
      <p>Hold GAS to accelerate. Hold BRAKE to slow down. Swipe on the road or press the lane buttons to change lanes yourself. Keyboard: <b>W</b> / ↑ gas, <b>S</b> / ↓ brake, <b>A</b> / ← left, <b>D</b> / → right, <b>N</b> or <b>Shift</b> nitro boost.</p>
      <div class="row" style="justify-content:center">
        <button id="gasToggle" onpointerdown="setCarControl('gas',true)" onpointerup="setCarControl('gas',false)" onpointerleave="setCarControl('gas',false)" ontouchcancel="setCarControl('gas',false)">⬆ HOLD GAS</button>
        <button class="nitro-btn" id="nitroBtn" onpointerdown="setCarControl('nitro',true)" onpointerup="setCarControl('nitro',false)" onpointerleave="setCarControl('nitro',false)" ontouchcancel="setCarControl('nitro',false)">🔥 NITRO</button>
        <button class="red" id="brakeToggle" onpointerdown="setCarControl('brake',true)" onpointerup="setCarControl('brake',false)" onpointerleave="setCarControl('brake',false)" ontouchcancel="setCarControl('brake',false)">BRAKE</button>
        <button class="lane-btn" onpointerdown="carLane('left')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();carLane('left')}">⬅ LANE</button>
        <button class="lane-btn" onpointerdown="carLane('right')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();carLane('right')}">LANE ➡</button>
      </div>
      <h3>Standings</h3><div id="carStandings"></div><h2 id="carWinner"></h2>
    `;
  }
  const cv = $("raceCanvas");
  if (cv && !cv.dataset.swipe) {
    cv.dataset.swipe = "1"; cv.style.touchAction = "none"; let sx = null, done = false;
    // you steer yourself: ONE deliberate swipe = ONE lane. Taps never steer. Use the lane buttons or keys too.
    cv.addEventListener("pointerdown", e => { sx = e.clientX; done = false; try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
    cv.addEventListener("pointermove", e => { if (sx === null || done) return; const dx = e.clientX - sx; if (Math.abs(dx) > 40) { done = true; carLane(dx < 0 ? "left" : "right"); } });
    cv.addEventListener("pointerup", () => { sx = null; done = false; });
    cv.addEventListener("pointercancel", () => { sx = null; done = false; });
  }
  $("carTotal").textContent = s.finishDistance;
  const host = room.hostId === myId, mine0 = s.players[myId], mySkin = (mine0 && mine0.skin) || "classic";
  // remember the vehicle on this device and send it once per room/state
  const saved = localStorage.getItem("gameZoneCarSkin");
  if (host && mine0 && saved && CAR_SKINS.some(k => k[0] === saved) && (typeof garageOk !== "function" || garageOk("car", saved)) && saved !== mySkin && carSkinSent !== saved + room.code) { carSkinSent = saved + room.code; socket.emit("car:skin", { skin: saved }); }
  const gOpen = !!(s.garage || s.over), gkey = `${s.level}|${host}|${s.garage}|${s.over}|${mySkin}`;
  if ($("carGarage").dataset.key !== gkey) {
    let html = "";
    try {
      const okCar = k => { try { return typeof garageOk !== "function" || garageOk("car", k); } catch (e) { return true; } };
      const lvlOf = k => { try { const it = garageItem("car", k); return it ? it[3] : 1; } catch (e) { return 1; } };
      html = !gOpen ? "" : `
      <div class="m-label">${host ? "Vehicle for everyone (you choose)" : "Vehicle chosen by the host"}</div>
      <div class="pick-row">${CAR_SKINS.map(([k, l]) => { const lock = host && !okCar(k); return `<button class="pick${k === mySkin ? " on" : ""}${lock ? " lk" : ""}" ${host ? "" : "disabled"} onclick="carPickSkin('${k}')"><span class="e">${lock ? "🔒" : l.split(" ")[0]}</span>${l.split(" ")[1]}${lock ? `<small class="lk-lv">Lv ${lvlOf(k)}</small>` : ""}</button>`; }).join("")}</div>
      ${(() => { const n = Object.values(s.players).filter(p => p.ai).length; return n ? `<p class="muted small car-cpu-note">🤖 ${n} computer racer${n > 1 ? "s" : ""} will race against you.</p>` : ""; })()}
      <div class="m-label">Level ${host ? "" : "(host picks)"}</div>
      <div class="car-levels">${CAR_TRACKS.map((t, i) => `<button class="${i === (s.level || 0) ? "green" : "secondary"}" ${host ? "" : "disabled"} onclick="socket.emit('car:level',{level:${i}})"><b>${i + 1}</b> ${t[0]}</button>`).join("")}</div>
      ${s.garage ? (host ? `<button class="green block" style="margin-top:12px" onclick="socket.emit('car:start')">🏁 START RACE</button>` : `<p class="muted" style="text-align:center">Waiting for the host to start the race…</p>`) : (host ? `<p class="muted small">Pick a level to set up the next race.</p>` : "")}`;
      $("carGarage").dataset.key = gkey;      // only remembered when it really rendered
    } catch (e) {
      console.error("car garage", e);
      html = gOpen ? `<div class="pick-row">${CAR_SKINS.map(([k, l]) => `<button class="pick${k === mySkin ? " on" : ""}" ${host ? "" : "disabled"} onclick="carPickSkin('${k}')">${l}</button>`).join("")}</div>${host && s.garage ? `<button class="green block" style="margin-top:12px" onclick="socket.emit('car:start')">🏁 START RACE</button>` : ""}` : "";
    }
    $("carGarage").innerHTML = html;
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
  const entries = Object.entries(s.players), nameOf = (id, p) => p.name || (room.players.find(x => x.id === id) || {}).name || "Player", ORD = ["1st", "2nd", "3rd", "4th", "5th", "6th"];
  $("carStandings").innerHTML = entries.sort((a, b) => (a[1].pos || 99) - (b[1].pos || 99)).map(([id, p]) =>
    `<div class="player car-row${id === myId ? " me" : ""}"><b class="car-pos">${ORD[(p.pos || 1) - 1] || p.pos}</b><i class="car-dot" style="background:${p.color}"></i><span class="car-nm">${p.ai ? "🤖 " : ""}${escapeHtml(nameOf(id, p))}${id === myId ? " (you)" : ""}</span><span>${Math.floor(p.distance)}m · ${Math.floor(p.speed)} km/h ${p.eliminated ? "💥 ELIMINATED" : p.finished ? "🏁 FINISHED" : (p.collisions || 0) + "/5 hits"}</span></div>`).join("");
  $("carWinner").textContent = s.over ? (s.winner ? "🏆 " + s.winner + " wins the race!" : "Race over! All racers were eliminated.") : (mine?.eliminated ? "💥 You are eliminated. You lost this race." : mine?.finished ? "You crossed the finish line! Waiting for other racers..." : "");
  drawCar(s);
}

const carVis = {};
const carPred = { lane: null, until: 0 };   // my own lane change is drawn at once; the server confirms a moment later
let carSkinSent = "";
const CAR_SKINS = [["classic", "🚗 Classic"], ["bike", "🏍️ Bike"], ["sport", "🏎️ Sport"], ["truck", "🚚 Truck"], ["jeep", "🚙 Jeep"], ["muscle", "🚘 Muscle"], ["super", "🏁 Super"]];
function carPickSkin(k) { if (typeof garageOk === "function" && !garageOk("car", k)) { toast("🔒 Locked. " + garageHint("car", k)); return; } localStorage.setItem("gameZoneCarSkin", k); carSkinSent = k + (room ? room.code : ""); socket.emit("car:skin", { skin: k }); }

// ---------- ten roads, each with its own sky, ground, kerbs and roadside ----------
// g = ground stripes, road = asphalt stripes, rum = kerb stripes, main/sec = roadside objects, gap = segments between objects
const CAR_THEMES = [
  { name: "City Streets", sky: ["#4aa3e8", "#d6edff"], g: ["#9aa0a8", "#8f959d"], road: ["#3b3f48", "#373b44"], rum: ["#f0f0f4", "#b8bcc7"], lane: "#f5f5f5", main: "building", sec: "tree", gap: 3, lamp: 1, pal: ["#8d99ae", "#b08968", "#6c8ead", "#9a8c98"], leaf: ["#3f8f4a", "#2f7a3c"], far: "#9fb4cc", mid: "#7f97b3", fog: "#d6edff", fogD: 3.5, sun: "#fff3b0" },
  { name: "Palm Coast", sky: ["#ff7e5f", "#ffd6a0"], g: ["#ecd392", "#e3c882"], road: ["#4a4a54", "#464650"], rum: ["#1fb6c9", "#f4fbff"], lane: "#fff", main: "palm", sec: "umbrella", gap: 4, pal: ["#e63946", "#ffb703", "#06d6a0"], leaf: ["#1f9d55", "#178a49"], far: "#2fa4b8", mid: "#e8a46b", fog: "#ffd6a0", fogD: 3, sun: "#fff1c9", sea: "#2eb5c9" },
  { name: "Desert Canyon", sky: ["#f4a259", "#ffe3b0"], g: ["#d28a4d", "#c77f42"], road: ["#5b4b45", "#564741"], rum: ["#e86a33", "#fbe9d0"], lane: "#ffe9b8", main: "cactus", sec: "rock", gap: 5, pal: ["#b5651d", "#a0522d"], leaf: ["#2f7a3c", "#27693a"], far: "#c86a3a", mid: "#a8522b", fog: "#ffe3b0", fogD: 3, sun: "#fff4d6", rockc: ["#b5651d", "#9a4f1a"] },
  { name: "Snow Pass", sky: ["#7f9bbd", "#e6eef7"], g: ["#f4f8fd", "#e3ecf6"], road: ["#585e69", "#545a65"], rum: ["#3a7bd5", "#ffffff"], lane: "#f1f5ff", main: "pine", sec: "rock", gap: 3, snow: 1, pal: ["#fff"], leaf: ["#24543f", "#1d4634"], far: "#a9bfd9", mid: "#8ea8c8", fog: "#e6eef7", fogD: 4, sun: "#fffbe8", rockc: ["#c5d3e3", "#aab9cc"], caps: 1 },
  { name: "Night Neon", sky: ["#070722", "#3b1d6e"], g: ["#171737", "#12122e"], road: ["#1e1e3c", "#1a1a36"], rum: ["#ff2ea6", "#2ef2ff"], lane: "#2ef2ff", main: "neon", sec: "billboard", gap: 3, lamp: 1, night: 1, pal: ["#ff3df2", "#2ef2ff", "#ffe14a"], leaf: ["#222"], far: "#2c1c63", mid: "#1d1347", fog: "#2a1560", fogD: 4, sun: "#e9e4ff", glow: 1 },
  { name: "Autumn Forest", sky: ["#c97b3a", "#ffe6bd"], g: ["#7d9440", "#728938"], road: ["#4d4844", "#49443f"], rum: ["#f5efe6", "#9a5b2a"], lane: "#f3e6c8", main: "tree", sec: "tree", gap: 2, pal: [], leaf: ["#e4572e", "#f3a712", "#c1440e", "#d98324"], far: "#b9793a", mid: "#9a6a2c", fog: "#ffe6bd", fogD: 3.2, sun: "#fff0c2" },
  { name: "Harbor Dusk", sky: ["#352463", "#ff9a76"], g: ["#566878", "#4e6070"], road: ["#2f3441", "#2b303d"], rum: ["#ffd23f", "#1b1b1b"], lane: "#ffe9a0", main: "container", sec: "crane", gap: 4, lamp: 1, pal: ["#e63946", "#2a9d8f", "#f4a261", "#457b9d", "#e9c46a"], leaf: ["#333"], far: "#3b3a6b", mid: "#2c3a56", fog: "#ff9a76", fogD: 3.4, sun: "#ffd9b0", sea: "#27406b" },
  { name: "Jungle Run", sky: ["#3aa66a", "#d9f7c8"], g: ["#2f7d3d", "#296f36"], road: ["#52463a", "#4d4136"], rum: ["#d9b779", "#6b4f2a"], lane: "#e9dcb0", main: "jungle", sec: "fern", gap: 2, pal: [], leaf: ["#1f8a4c", "#2aa85d", "#157a3f"], far: "#4aa56f", mid: "#2f8a52", fog: "#d9f7c8", fogD: 4.4, sun: "#f3ffd0", rain: 1 },
  { name: "Volcano Pass", sky: ["#2b0d0d", "#ff6a3d"], g: ["#2b1b1b", "#231515"], road: ["#2d2828", "#292424"], rum: ["#ff4d1f", "#1a1010"], lane: "#ffb27a", main: "rock", sec: "lava", gap: 4, ember: 1, lava: 1, pal: [], leaf: ["#222"], far: "#4a1d14", mid: "#341410", fog: "#8a2d14", fogD: 3.6, sun: "#ffd19a", rockc: ["#3a2a2a", "#2a1c1c"], volcano: 1 },
  { name: "Midnight Rush", sky: ["#04020d", "#1b0a4a"], g: ["#0e0e24", "#0a0a1d"], road: ["#16162e", "#121228"], rum: ["#ff2e93", "#ffe14a"], lane: "#ff2e93", main: "neon", sec: "billboard", gap: 2, lamp: 1, night: 1, rain: 1, glow: 1, pal: ["#ff2e93", "#2ef2ff", "#b6ff3b", "#ffe14a"], leaf: ["#222"], far: "#240b5e", mid: "#160744", fog: "#1d0b52", fogD: 4.4, sun: "#ffe1f6" }
];
const CAR_TRACKS = CAR_THEMES.map(t => [t.name]);      // names (used by the garage level picker)

// Picture quality: matches the screen (1x on normal monitors, up to 2x on phones) and drops by itself if the device is slow.
const carQ = { scale: Math.max(1, Math.min(2, window.devicePixelRatio || 1)), acc: 0, n: 0, lite: localStorage.getItem("gameZoneCarLite") === "1" };
const CW = 360, CH = 470, HZ = 176, SEGU = 200, ROAD = 880, LANEW = 440, CAMH = 1000, CAMD = 0.84, PZ = 700, DRAWN = 105;
const CU = SEGU / CarTrack.SEG;                         // world units per metre
const carAnim = { t: 0, bg: 0, shake: 0, flash: 0, parts: [], lastCol: -1, lastSkid: 0, key: "", out: null, last: null, raf: 0, hint: 0 };

function carBox(x, color, l, t, w, h, r) { x.fillStyle = color; x.beginPath(); x.roundRect ? x.roundRect(l, t, w, h, r) : x.rect(l, t, w, h); x.fill(); }
function carPoly(x, color, pts) { x.fillStyle = color; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.fill(); }
function carQuad(x, color, sx1, sy1, sw1, sx2, sy2, sw2, l, r) {
  x.fillStyle = color; x.beginPath();
  x.moveTo(sx1 + l * sw1, sy1); x.lineTo(sx1 + r * sw1, sy1); x.lineTo(sx2 + r * sw2, sy2); x.lineTo(sx2 + l * sw2, sy2); x.closePath(); x.fill();
}
const carHash = n => { n = Math.imul(n ^ (n >>> 15), 2246822507); n = Math.imul(n ^ (n >>> 13), 3266489909); return (n ^ (n >>> 16)) >>> 0; };

function carSprite(x, cx, base, k, color, skin, braking) {   // rear view of a vehicle, 72 units wide
  x.save(); x.translate(cx, base); x.scale(k, k);
  if (skin === "bike") {
    carBox(x, "#0006", -24, -6, 48, 10, 5);
    carBox(x, "#101014", -5, -28, 10, 28, 4);
    carBox(x, color, -10, -40, 20, 16, 6); carBox(x, braking ? "#ff5566" : "#ff2d3d", -6, -35, 12, 4, 2);
    carBox(x, "#15151b", -24, -56, 48, 5, 2);
    carBox(x, "#2b2f3a", -13, -64, 26, 28, 9);
    carBox(x, color, -15, -60, 6, 20, 3); carBox(x, color, 9, -60, 6, 20, 3);
    x.fillStyle = color; x.beginPath(); x.arc(0, -73, 10, 0, Math.PI * 2); x.fill();
    carBox(x, "#16324a", -7, -77, 14, 6, 3);
    x.restore(); return;
  }
  carBox(x, "#0007", -37, -7, 74, 12, 6);
  carBox(x, "#101014", -33, -20, 14, 22, 4); carBox(x, "#101014", 19, -20, 14, 22, 4);
  if (skin === "truck") {
    carBox(x, color, -31, -68, 62, 58, 5); carBox(x, "#ffffff22", -31, -68, 62, 8, 4);
    x.fillStyle = "#0004"; x.fillRect(-1, -62, 2, 46); carBox(x, "#0003", -28, -52, 56, 3, 1); carBox(x, "#0003", -28, -38, 56, 3, 1);
  } else if (skin === "jeep") {
    carBox(x, color, -30, -62, 60, 52, 6); carBox(x, "#ffffff22", -30, -62, 60, 7, 4);
    carBox(x, "#16324a", -22, -58, 44, 14, 3); carBox(x, "#0004", -26, -72, 52, 3, 1); carBox(x, "#0004", -26, -76, 52, 3, 1);
    x.fillStyle = "#15151b"; x.beginPath(); x.arc(0, -34, 14, 0, Math.PI * 2); x.fill(); x.fillStyle = "#3a3f4b"; x.beginPath(); x.arc(0, -34, 8, 0, Math.PI * 2); x.fill();
    carBox(x, "#0003", -28, -20, 56, 3, 1);
  } else {
    carPoly(x, color, [[-23, -30], [-16, -50], [16, -50], [23, -30]]);
    carPoly(x, "#16324a", [[-19, -31], [-13, -46], [13, -46], [19, -31]]);
    carPoly(x, "#ffffff40", [[-12, -45], [-3, -45], [-12, -32], [-17, -32]]);
    carBox(x, color, -32, -32, 64, 24, 8);
    carBox(x, "#ffffff35", -29, -31, 58, 4, 2);
    if (skin === "muscle") { carBox(x, "#ffffffd0", -10, -50, 7, 40, 1); carBox(x, "#ffffffd0", 3, -50, 7, 40, 1); carBox(x, "#15151b", -31, -40, 62, 5, 2); }
    if (skin === "super") { carBox(x, "#15151b", -36, -52, 72, 6, 2); carBox(x, "#15151b", -26, -48, 5, 16, 1); carBox(x, "#15151b", 21, -48, 5, 16, 1); carBox(x, "#ffffff55", -36, -52, 72, 1.5, 1); x.fillStyle = "#2b2f3a"; for (const d of [-1, 1]) { x.beginPath(); x.arc(d * 11, -9, 4.2, 0, Math.PI * 2); x.fill(); x.fillStyle = "#ff9a3c"; x.beginPath(); x.arc(d * 11, -9, 1.8, 0, Math.PI * 2); x.fill(); x.fillStyle = "#2b2f3a"; } }
    if (skin === "sport") { carBox(x, "#15151b", -33, -38, 66, 5, 2); x.fillStyle = "#fff9"; x.fillRect(-4, -50, 8, 4); carBox(x, "#0003", -33, -34, 4, 8, 1); carBox(x, "#0003", 29, -34, 4, 8, 1); }
  }
  const tl = braking ? "#ff6b78" : "#ff2d3d";
  if (braking) { x.shadowColor = "#ff2d3d"; x.shadowBlur = 16; }
  carBox(x, tl, -28, -25, 15, 6, 2); carBox(x, tl, 13, -25, 15, 6, 2);
  x.shadowBlur = 0;
  carBox(x, "#f4f4f4", -9, -22, 18, 8, 1); carBox(x, "#1c1c22", -30, -12, 60, 6, 2);
  x.restore();
}

// ---------- roadside objects (u = screen pixels per world unit, base centre at sx, sy) ----------
function carProp(x, kind, sx, sy, u, v, T) {
  const L = T.leaf, pal = T.pal;
  if (kind === "building" || kind === "neon") {
    const w = (520 + (v % 4) * 120) * u, h = (1500 + (v % 5) * 520) * u, c = pal[v % pal.length], neon = kind === "neon";
    x.fillStyle = neon ? "#12123a" : c; x.fillRect(sx - w / 2, sy - h, w, h);
    if (!neon) { x.fillStyle = "#0002"; x.fillRect(sx + w * .15, sy - h, w * .35, h); }
    if (w > (carQ.lite ? 26 : 15)) {
      const rows = w > 40 ? 7 : 4, cols = 3;
      for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
        const on = (carHash(v + r * 7 + q * 13) % 3) !== 0;
        x.fillStyle = neon ? (on ? pal[(r + q + v) % pal.length] : "#1d1d4f") : (on ? "#fff7c2" : "#ffffff55");
        x.fillRect(sx - w * .38 + q * w * .27, sy - h + (r + .6) * h / (rows + .6), w * .17, h / (rows * 2.1));
      }
    }
    if (neon) { x.fillStyle = pal[v % pal.length]; x.fillRect(sx - w / 2, sy - h, w, Math.max(2, 14 * u)); if (!carQ.lite && w > 30) { x.shadowColor = pal[v % pal.length]; x.shadowBlur = Math.min(24, 600 * u); x.fillRect(sx - w / 2, sy - h, w, Math.max(1, 6 * u)); x.shadowBlur = 0; } }
  } else if (kind === "tree") {
    const h = (1000 + (v % 4) * 160) * u, w = 520 * u, c = L[v % L.length];
    x.fillStyle = "#5a3b1e"; x.fillRect(sx - 40 * u, sy - h * .45, 80 * u, h * .45);
    x.fillStyle = c; x.beginPath(); x.arc(sx, sy - h * .72, w * .52, 0, 7); x.arc(sx - w * .34, sy - h * .52, w * .38, 0, 7); x.arc(sx + w * .34, sy - h * .52, w * .38, 0, 7); x.fill();
    x.fillStyle = "#ffffff22"; x.beginPath(); x.arc(sx - w * .14, sy - h * .8, w * .24, 0, 7); x.fill();
  } else if (kind === "pine") {
    const h = (1250 + (v % 3) * 200) * u;
    x.fillStyle = "#4b3322"; x.fillRect(sx - 30 * u, sy - h * .2, 60 * u, h * .2);
    for (let i = 0; i < 4; i++) {
      const yy = sy - h * (.12 + i * .21), ww = (360 - i * 70) * u;
      carPoly(x, L[i & 1], [[sx - ww, yy], [sx, yy - h * .36], [sx + ww, yy]]);
      if (T.snow) carPoly(x, "#f4f9ff", [[sx - ww * .62, yy - h * .14], [sx, yy - h * .36], [sx + ww * .62, yy - h * .14], [sx + ww * .3, yy - h * .1], [sx, yy - h * .17], [sx - ww * .3, yy - h * .1]]);
    }
  } else if (kind === "palm" || kind === "jungle") {
    const h = (kind === "jungle" ? 1500 : 1300) * u + (v % 3) * 140 * u, lean = (v & 1 ? 1 : -1) * 90 * u;
    x.strokeStyle = "#7a5230"; x.lineWidth = Math.max(1, 70 * u); x.beginPath(); x.moveTo(sx, sy); x.quadraticCurveTo(sx + lean, sy - h * .5, sx + lean * 1.6, sy - h); x.stroke();
    const tx = sx + lean * 1.6, ty = sy - h, c = L[v % L.length];
    for (let i = 0; i < 7; i++) { const a = -Math.PI + i * Math.PI / 6, lx = Math.cos(a) * 430 * u, ly = Math.sin(a) * 260 * u + 150 * u; x.fillStyle = i & 1 ? c : L[(v + 1) % L.length]; x.beginPath(); x.moveTo(tx, ty); x.quadraticCurveTo(tx + lx * .6, ty + ly * .2 - 90 * u, tx + lx, ty + ly); x.quadraticCurveTo(tx + lx * .5, ty + ly * .5 - 20 * u, tx, ty); x.fill(); }
    if (kind === "palm") { x.fillStyle = "#6b4423"; x.beginPath(); x.arc(tx - 26 * u, ty + 40 * u, 40 * u, 0, 7); x.arc(tx + 30 * u, ty + 46 * u, 40 * u, 0, 7); x.fill(); }
  } else if (kind === "fern") {
    for (let i = -2; i <= 2; i++) carPoly(x, L[(i + 2 + v) % L.length], [[sx + i * 60 * u, sy], [sx + i * 170 * u, sy - 520 * u], [sx + i * 60 * u + 70 * u, sy]]);
  } else if (kind === "cactus") {
    const h = (900 + (v % 3) * 200) * u, c = L[0];
    carBox(x, c, sx - 55 * u, sy - h, 110 * u, h, 55 * u);
    carBox(x, c, sx - 260 * u, sy - h * .62, 80 * u, 50 * u * 3, 40 * u); carBox(x, c, sx - 260 * u, sy - h * .62, 210 * u, 70 * u, 35 * u);
    carBox(x, c, sx + 180 * u, sy - h * .5, 80 * u, 150 * u, 40 * u); carBox(x, c, sx + 50 * u, sy - h * .42, 210 * u, 70 * u, 35 * u);
    x.fillStyle = "#ffffff22"; x.fillRect(sx - 12 * u, sy - h, 18 * u, h);
  } else if (kind === "rock" || kind === "lava") {
    const rc = T.rockc || ["#3a2a2a", "#2a1c1c"], w = (480 + (v % 3) * 160) * u, h = (520 + (v % 4) * 200) * u * (kind === "lava" ? 1.7 : 1);
    carPoly(x, rc[0], [[sx - w, sy], [sx - w * .6, sy - h * .7], [sx - w * .1, sy - h], [sx + w * .5, sy - h * .6], [sx + w, sy]]);
    carPoly(x, rc[1], [[sx + w * .05, sy], [sx - w * .1, sy - h], [sx + w * .5, sy - h * .6], [sx + w, sy]]);
    if (T.caps) carPoly(x, "#f4f9ff", [[sx - w * .6, sy - h * .7], [sx - w * .1, sy - h], [sx + w * .5, sy - h * .6], [sx + w * .1, sy - h * .55]]);
    if (kind === "lava") { x.shadowColor = "#ff5a1f"; x.shadowBlur = Math.min(20, 500 * u); x.fillStyle = "#ff7a2f"; x.fillRect(sx - 40 * u, sy - h, 80 * u, h * .8); x.shadowBlur = 0; x.fillStyle = "#ffd27a"; x.fillRect(sx - 14 * u, sy - h, 28 * u, h * .8); }
  } else if (kind === "lamp") {
    const h = 1250 * u; x.fillStyle = "#2b2f3a"; x.fillRect(sx - 18 * u, sy - h, 36 * u, h); x.fillRect(sx - 18 * u, sy - h, 250 * u * (v ? -1 : 1), 30 * u);
    const lx = sx + 230 * u * (v ? -1 : 1); x.shadowColor = "#ffe9a0"; x.shadowBlur = Math.min(26, 700 * u); x.fillStyle = "#fff3b0"; x.beginPath(); x.arc(lx, sy - h + 36 * u, Math.max(1.5, 46 * u), 0, 7); x.fill(); x.shadowBlur = 0;
  } else if (kind === "umbrella") {
    const c = pal[v % pal.length]; x.fillStyle = "#e9e9e9"; x.fillRect(sx - 14 * u, sy - 560 * u, 28 * u, 560 * u);
    carPoly(x, c, [[sx - 320 * u, sy - 520 * u], [sx, sy - 760 * u], [sx + 320 * u, sy - 520 * u]]); carPoly(x, "#fff", [[sx - 110 * u, sy - 520 * u], [sx, sy - 760 * u], [sx + 110 * u, sy - 520 * u]]);
  } else if (kind === "container") {
    const w = 560 * u, h = 260 * u;
    for (let i = 0; i < 1 + (v % 3); i++) { x.fillStyle = pal[(v + i) % pal.length]; x.fillRect(sx - w / 2, sy - h * (i + 1), w, h - 4 * u); x.fillStyle = "#0003"; for (let q = 1; q < 6; q++) x.fillRect(sx - w / 2 + q * w / 6, sy - h * (i + 1), 5 * u, h - 4 * u); }
  } else if (kind === "crane") {
    const h = 2300 * u; x.fillStyle = "#f4a261"; x.fillRect(sx - 40 * u, sy - h, 80 * u, h); x.fillRect(sx - 600 * u, sy - h, 1200 * u, 70 * u); x.fillStyle = "#e76f51"; x.fillRect(sx + 480 * u, sy - h, 18 * u, 500 * u);
    x.fillStyle = "#ff3b3b"; x.beginPath(); x.arc(sx, sy - h - 20 * u, Math.max(1.5, 36 * u), 0, 7); x.fill();
  } else if (kind === "billboard") {
    const w = 700 * u, h = 380 * u, c = pal[v % pal.length] || "#ff2e93";
    x.fillStyle = "#222"; x.fillRect(sx - 20 * u, sy - 1100 * u, 40 * u, 1100 * u);
    x.shadowColor = c; x.shadowBlur = Math.min(22, 500 * u); x.fillStyle = "#111"; x.fillRect(sx - w / 2, sy - 1100 * u - h, w, h); x.fillStyle = c; x.fillRect(sx - w / 2 + 14 * u, sy - 1100 * u - h + 14 * u, w - 28 * u, h - 28 * u); x.shadowBlur = 0;
    if (w > 22) { x.fillStyle = "#0b0b1f"; x.font = "bold " + Math.max(6, Math.round(130 * u)) + "px Arial"; x.textAlign = "center"; x.fillText("NANDAN", sx, sy - 1100 * u - h / 2 + 40 * u); x.textAlign = "left"; }
  }
}
// yellow warning board in front of a sharp corner, red-white chevrons through it
function carSign(x, sx, sy, u, dir, speed, chev) {
  if (chev) {
    const w = 330 * u, h = 380 * u, top = sy - 900 * u;
    x.fillStyle = "#333"; x.fillRect(sx - 12 * u, top, 24 * u, 900 * u);
    x.fillStyle = "#111"; x.fillRect(sx - w / 2 - 6 * u, top - h - 6 * u, w + 12 * u, h + 12 * u);
    x.fillStyle = "#fff"; x.fillRect(sx - w / 2, top - h, w, h);
    x.fillStyle = "#e63946"; x.beginPath();
    const d = dir; x.moveTo(sx - d * w * .3, top - h * .88); x.lineTo(sx + d * w * .28, top - h * .5); x.lineTo(sx - d * w * .3, top - h * .12); x.lineTo(sx - d * w * .06, top - h * .5); x.closePath(); x.fill();
    return;
  }
  const w = 420 * u, top = sy - 1000 * u;
  x.fillStyle = "#333"; x.fillRect(sx - 12 * u, top, 24 * u, 1000 * u);
  carPoly(x, "#111", [[sx, top - w * 1.0 - 8 * u], [sx + w * .62, top - w * .5], [sx, top + 8 * u], [sx - w * .62, top - w * .5]]);
  carPoly(x, "#ffcf1f", [[sx, top - w * .96], [sx + w * .57, top - w * .5], [sx, top - 4 * u], [sx - w * .57, top - w * .5]]);
  if (w > 18) {
    x.fillStyle = "#111"; x.font = "bold " + Math.max(7, Math.round(w * .3)) + "px Arial"; x.textAlign = "center";
    x.fillText(dir > 0 ? "➡" : "⬅", sx, top - w * .56); x.font = "bold " + Math.max(6, Math.round(w * .2)) + "px Arial"; x.fillText(String(speed), sx, top - w * .22); x.textAlign = "left";
  }
}
function carPropsAt(T, idx, lvl, fin) {
  const out = [], h1 = carHash(idx * 3 + lvl * 101), h2 = carHash(idx * 7 + lvl * 53 + 11), ROADW = ROAD;
  const c = CarTrack.curveAt(lvl, idx, fin), kind = CarTrack.kindAt(lvl, idx, fin);
  if (idx % T.gap === 0) out.push({ s: -1, k: T.main, o: 1.55 + (h1 % 90) / 90 * 2.2, v: h1 });
  if ((idx + (T.gap >> 1) + 1) % T.gap === 0) out.push({ s: 1, k: T.main, o: 1.55 + (h2 % 90) / 90 * 2.2, v: h2 });
  if (T.sec && idx % 9 === 4) out.push({ s: h1 & 1 ? 1 : -1, k: T.sec, o: 1.4 + (h2 % 60) / 60 * 1.4, v: h2 });
  if (T.lamp && idx % 10 === 0) out.push({ s: idx % 20 ? 1 : -1, k: "lamp", o: 1.22, v: idx % 20 ? 1 : 0 });
  return out;
}

// ---------- sky and far scenery (they slide sideways when the road bends) ----------
function carRidge(x, off, base, amp, f1, f2, color, par) {
  x.fillStyle = color; x.beginPath(); x.moveTo(0, HZ + 4);
  for (let px = 0; px <= CW + 6; px += 6) { const q = (px + off * par) / 60; x.lineTo(px, base - Math.abs(Math.sin(q * f1) * amp) - Math.sin(q * f2 + 1.7) * amp * .5 - amp * .5); }
  x.lineTo(CW, HZ + 4); x.closePath(); x.fill();
}
function carSky(x, T, bg, now) {
  const g = x.createLinearGradient(0, 0, 0, HZ + 6); g.addColorStop(0, T.sky[0]); g.addColorStop(1, T.sky[1]);
  x.fillStyle = g; x.fillRect(0, 0, CW, HZ + 6);
  if (T.night) { x.fillStyle = "#fff"; for (let i = 0; i < 46; i++) { const sx = (i * 83 + bg * .05) % CW, sy = (i * 37) % (HZ - 20); x.globalAlpha = .4 + .6 * Math.abs(Math.sin(now / 600 + i)); x.fillRect((sx + CW) % CW, sy, 1.6, 1.6); } x.globalAlpha = 1; }
  const sunx = ((230 + bg * .12) % (CW + 120) + CW + 120) % (CW + 120) - 60;
  const sg = x.createRadialGradient(sunx, 92, 2, sunx, 92, T.night ? 50 : 80); sg.addColorStop(0, T.sun); sg.addColorStop(.25, T.sun + "bb"); sg.addColorStop(1, "#ffffff00");
  x.fillStyle = sg; x.fillRect(sunx - 90, 0, 180, HZ);
  x.fillStyle = T.sun; x.beginPath(); x.arc(sunx, 92, T.night ? 16 : 22, 0, 7); x.fill();
  if (T.night) { x.fillStyle = T.sky[0]; x.beginPath(); x.arc(sunx + 6, 88, 14, 0, 7); x.fill(); }
  if (!T.night) { x.fillStyle = "#ffffff99"; for (let i = 0; i < 4; i++) { const cx = (((i * 140 + bg * .18) % (CW + 160)) + CW + 160) % (CW + 160) - 80, cy = 40 + (i * 23) % 60; x.beginPath(); x.ellipse(cx, cy, 44, 11, 0, 0, 7); x.ellipse(cx + 26, cy - 8, 28, 10, 0, 0, 7); x.ellipse(cx - 24, cy - 4, 24, 9, 0, 0, 7); x.fill(); } }
  if (T.volcano) {
    const vx = ((120 + bg * .4) % (CW + 240) + CW + 240) % (CW + 240) - 120;
    carPoly(x, "#2a1210", [[vx - 120, HZ + 2], [vx - 18, 82], [vx + 18, 82], [vx + 120, HZ + 2]]);
    x.shadowColor = "#ff6a3d"; x.shadowBlur = 24; carPoly(x, "#ff5a1f", [[vx - 18, 82], [vx - 7, 96], [vx, 84], [vx + 9, 98], [vx + 18, 82]]); x.shadowBlur = 0;
    x.fillStyle = "#3a1d1a88"; x.beginPath(); x.ellipse(vx, 60, 30, 16, 0, 0, 7); x.ellipse(vx + 24, 46, 24, 12, 0, 0, 7); x.fill();
  }
  if (T.sea) { x.fillStyle = T.sea; x.fillRect(0, HZ - 22, CW, 24); x.fillStyle = "#ffffff55"; for (let i = 0; i < 10; i++) x.fillRect((i * 47 + now / 40) % CW, HZ - 18 + (i * 7) % 18, 22, 1.5); }
  carRidge(x, bg, HZ, 26, 1.1, .7, T.far, .35);
  carRidge(x, bg, HZ + 2, 20, 1.9, 1.3, T.mid, .7);
  if (T.main === "building" || T.main === "neon") {
    for (let i = 0; i < 16; i++) { const bx = (((i * 31 + bg * .9) % (CW + 40)) + CW + 40) % (CW + 40) - 20, bh = 16 + (carHash(i) % 40); x.fillStyle = T.night ? ["#1b1450", "#241a66"][i & 1] : T.mid; x.fillRect(bx, HZ - bh, 22, bh + 2); if (T.night) { x.fillStyle = T.pal[i % T.pal.length]; x.globalAlpha = .7; x.fillRect(bx + 3, HZ - bh + 4, 3, 2); x.fillRect(bx + 11, HZ - bh + 10, 3, 2); x.globalAlpha = 1; } }
  }
}

function carRoadEnv(T, bg, speedFrac, now, dt, mineX, mineY, skid, braking) {
  const x = carAnim.cx;
  x.save();
  if (T.snow) { x.fillStyle = "#fff"; for (let i = 0; i < 70; i++) { const sx = (i * 53 + Math.sin(now / 900 + i) * 14 + now / 90 * ((i % 3) - 1)) % CW, sy = (i * 91 + now / (6 + (i % 4))) % CH; x.globalAlpha = .55 + (i % 3) * .15; x.fillRect((sx + CW) % CW, sy, 2.2, 2.2); } }
  if (T.rain) { x.strokeStyle = T.night ? "#9ad5ff88" : "#ffffff55"; x.lineWidth = 1; x.beginPath(); for (let i = 0; i < 60; i++) { const sx = (i * 59 + now / 14) % (CW + 40) - 20, sy = (i * 83 + now / 2.2) % CH; x.moveTo(sx, sy); x.lineTo(sx - 4, sy + 14); } x.stroke(); }
  if (T.ember) { for (let i = 0; i < 34; i++) { const sx = (i * 67 + Math.sin(now / 700 + i) * 20) % CW, sy = CH - ((i * 41 + now / (14 + i % 5)) % CH); x.fillStyle = i % 3 ? "#ff7a2f" : "#ffd27a"; x.globalAlpha = .8; x.fillRect((sx + CW) % CW, sy, 2.4, 2.4); } }
  x.globalAlpha = 1;
  if (speedFrac > .7) { x.strokeStyle = "#ffffff" + Math.round((speedFrac - .7) * 140).toString(16).padStart(2, "0"); x.lineWidth = 1.4; x.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 + .2, r0 = 120 + (i * 37) % 60, r1 = r0 + 40 + speedFrac * 70; x.moveTo(CW / 2 + Math.cos(a) * r0, HZ + 40 + Math.sin(a) * r0 * .9); x.lineTo(CW / 2 + Math.cos(a) * r1, HZ + 40 + Math.sin(a) * r1 * .9); } x.stroke(); }
  x.restore();
}

// ---------- one animation frame ----------
function carFrame(now) {
  carAnim.raf = 0;
  const L = carAnim.last, c = $("raceCanvas");
  if (!L || !c || currentGame !== "car" || !room) return;
  carAnim.raf = requestAnimationFrame(carFrame);
  const dt = Math.min(.05, (now - (carAnim.t || now)) / 1000); carAnim.t = now;
  const s = L.s, pdt = Math.min(.14, (now - L.t) / 1000);
  if (!carAnim.cx || carAnim.cv !== c || carAnim.sc !== carQ.scale) { c.width = Math.round(CW * carQ.scale); c.height = Math.round(CH * carQ.scale); carAnim.cx = c.getContext("2d", { alpha: false }); carAnim.cv = c; carAnim.sc = carQ.scale; }
  const x = carAnim.cx; x.setTransform(carQ.scale, 0, 0, carQ.scale, 0, 0);
  // slow device? measure real frame gaps and step the quality down (never up, so it does not flicker)
  if (carAnim.t && !document.hidden) { const gap = now - carAnim.t; if (gap < 250) { carQ.acc += gap; if (++carQ.n >= 60) { const avg = carQ.acc / carQ.n; carQ.acc = 0; carQ.n = 0; if (avg > 24) { if (carQ.scale > 1) carQ.scale = Math.max(1, carQ.scale - .5); else carQ.lite = true; } } } }
  const DRW = carQ.lite ? 72 : DRAWN;
  const lvl = s.level || 0, FIN = s.finishDistance, T = CAR_THEMES[lvl] || CAR_THEMES[0], running = !s.over && !s.garage && !(s.countdown > 0);
  const ents = Object.entries(s.players).map(([id, p]) => ({ id, p, d: p.distance + (running && !p.finished && !p.eliminated ? p.speed / 3.6 * pdt : 0) }));
  // Smooth every car between server updates (updates arrive ~20 times a second and not perfectly evenly):
  // the picture glides towards the latest position instead of jumping, which removes the "lagging vehicles" look.
  const vd = carAnim.vd || (carAnim.vd = {});
  for (const e of ents) { let v = vd[e.id]; if (v === undefined || !running || Math.abs(e.d - v) > 60) v = e.d; else v += (e.d - v) * (1 - Math.exp(-dt * 16)); vd[e.id] = v; e.d = v; }
  const mineE = ents.find(e => e.id === myId) || ents.slice().sort((a, b) => b.d - a.d)[0];
  if (!mineE) return;
  const mine = mineE.p, myD = mineE.d;
  if (carPred.lane !== null && (mine.lane === carPred.lane || performance.now() > carPred.until)) carPred.lane = null;
  const laneOf = e => (e.id === mineE.id && carPred.lane !== null) ? carPred.lane : e.p.lane;
  for (const e of ents) carVis[e.id] = carVis[e.id] === undefined ? laneOf(e) : carVis[e.id] + (laneOf(e) - carVis[e.id]) * Math.min(1, dt * (e.id === mineE.id ? 18 : 12));
  const spd = mine.speed, sf = Math.min(1, spd / 240);

  // camera
  const camX = (carVis[mineE.id] - 1.5) * LANEW, camZ = myD * CU - PZ, base = Math.floor(camZ / SEGU), pct = (camZ - base * SEGU) / SEGU;
  const hl = i => CarTrack.hillAt(lvl, i, FIN), cv = i => CarTrack.curveAt(lvl, i, FIN);
  const camY = CAMH + hl(base) + (hl(base + 1) - hl(base)) * pct;
  const curveHere = cv(base) + (cv(base + 1) - cv(base)) * pct;
  carAnim.bg -= curveHere * sf * 150 * dt;                              // horizon slides opposite to the bend
  const bg = carAnim.bg;

  // collisions / skids -> shake, flash, particles
  const col = mine.collisions || 0;
  if (carAnim.lastCol >= 0 && col > carAnim.lastCol) { carAnim.shake = .45; carAnim.flash = 1; for (let i = 0; i < 18; i++) carAnim.parts.push({ x: CW / 2, y: CH - 60, vx: (Math.random() - .5) * 260, vy: -Math.random() * 220 - 40, life: .7, c: ["#ffd23f", "#ff8a3d", "#fff"][i % 3], sz: 2.5 }); try { sfx.play("crash"); navigator.vibrate && navigator.vibrate(120); } catch (e) {} }
  carAnim.lastCol = col;
  carAnim.shake = Math.max(0, carAnim.shake - dt); carAnim.flash = Math.max(0, carAnim.flash - dt * 2.2);
  if (mine.boost && running) { for (let k = 0; k < 2; k++) { const side = k ? 20 : -20; carAnim.parts.push({ x: CW / 2 + side, y: CH - 34, vx: side * .5 + (Math.random() - .5) * 20, vy: 70 + Math.random() * 60, life: .45, c: Math.random() < .5 ? "#22d3ee" : "#ffffff", sz: 3 + Math.random() * 3 }); } carAnim.shake = Math.max(carAnim.shake || 0, .08); }
  if (mine.skid && running) { for (let k = 0; k < 2; k++) { const side = k ? 24 : -24; carAnim.parts.push({ x: CW / 2 + side, y: CH - 30, vx: side * .6 + (Math.random() - .5) * 30, vy: -20 - Math.random() * 40, life: .8, c: "#e8e8e8", sz: 5 + Math.random() * 5, smoke: 1 }); } }
  carAnim.parts = carAnim.parts.filter(p => (p.life -= dt) > 0);

  x.save();
  const roll = mine.skid ? Math.sin(now / 45) * .004 : 0;   // the car never sways or steers itself on bends
  x.translate(CW / 2, CH * .72); x.rotate(roll); x.scale(1.05, 1.05); x.translate(-CW / 2, -CH * .72);
  if (carAnim.shake > 0) x.translate((Math.random() - .5) * carAnim.shake * 14, (Math.random() - .5) * carAnim.shake * 14);

  carSky(x, T, bg, now);
  x.fillStyle = T.g[1]; x.fillRect(0, HZ, CW, CH - HZ + 10);

  // build the visible road, near -> far
  const segs = []; let off = 0, dx = -(cv(base) * pct), maxY = CH + 2;
  const proj = (z, wy) => { const sc = CAMD / z; return { sc, y: HZ + sc * (camY - wy) * (CH / 2) }; };
  for (let n = 0; n < DRW; n++) {
    const i = base + n, c0 = cv(i), z1 = Math.max(70, n * SEGU - pct * SEGU), z2 = (n + 1) * SEGU - pct * SEGU;
    const o1 = off, o2 = off + dx, a = proj(z1, hl(i)), b = proj(z2, hl(i + 1));
    off += dx; dx += c0;
    if (b.y >= maxY || z2 <= 0) continue;
    const sx1 = CW / 2 + a.sc * (o1 - camX) * CW / 2, sx2 = CW / 2 + b.sc * (o2 - camX) * CW / 2;
    segs[n] = { i, n, c: c0, sy1: a.y, sy2: b.y, sx1, sx2, sw1: a.sc * ROAD * CW / 2, sw2: b.sc * ROAD * CW / 2, o1, o2, clip: maxY, h1: hl(i), h2: hl(i + 1) };
    maxY = b.y;
  }
  // sprites bucketed by segment
  const buckets = {};
  const put = (z, f) => { const n = Math.floor(z / SEGU) - base; if (n >= 0 && n < DRW && segs[n]) (buckets[n] ||= []).push([z, f]); };
  const gh = carGhost(s, myD, carVis[mineE.id], now);
  if (gh) put(gh.d * CU, () => ({ kind: "ghost", g: gh }));
  for (const o of s.obstacles || []) put(o.distance * CU, () => ({ kind: "obs", o }));
  for (const e of ents) put(e.d * CU, () => ({ kind: "car", e }));
  const finI = Math.floor(FIN * CU / SEGU);
  const info = id => { const q = s.players[id]; return (q && q.name) || (room.players.find(p => p.id === id) || {}).name || "Player"; };

  for (let n = DRW - 1; n >= 0; n--) {
    const sg = segs[n]; if (!sg) continue;
    const alt = (Math.floor(sg.i / 3) & 1), fog = 1 - Math.exp(-Math.pow(n / DRW, 2) * T.fogD * 2.2), h = sg.sy1 - sg.sy2 + 1.2;
    x.fillStyle = T.g[alt]; x.fillRect(0, sg.sy2 - .4, CW, h);
    if (T.lava) { carQuad(x, alt ? "#ff5a1f" : "#c93a10", sg.sx1, sg.sy1 + .6, sg.sw1, sg.sx2, sg.sy2 - .4, sg.sw2, -2.1, -1.35); carQuad(x, alt ? "#ff5a1f" : "#c93a10", sg.sx1, sg.sy1 + .6, sg.sw1, sg.sx2, sg.sy2 - .4, sg.sw2, 1.35, 2.1); }
    if (T.sea && n < 80) { carQuad(x, alt ? "#2eb5c9" : "#28a6bb", sg.sx1, sg.sy1 + .6, sg.sw1, sg.sx2, sg.sy2 - .4, sg.sw2, -9, -2.4); }
    const kb = Math.floor(sg.i / 2) & 1;
    carQuad(x, T.rum[kb], sg.sx1, sg.sy1 + .6, sg.sw1, sg.sx2, sg.sy2 - .4, sg.sw2, -1.14, 1.14);
    carQuad(x, T.road[alt], sg.sx1, sg.sy1 + .6, sg.sw1, sg.sx2, sg.sy2 - .4, sg.sw2, -1, 1);
    if (n >= 70 && !T.glow) { /* far away: the white edge lines are too thin to see */ }
    else if (T.glow) { carQuad(x, T.rum[0] + "bb", sg.sx1, sg.sy1 + .6, sg.sw1, sg.sx2, sg.sy2 - .4, sg.sw2, -1.0, -.965); carQuad(x, T.rum[1] + "bb", sg.sx1, sg.sy1 + .6, sg.sw1, sg.sx2, sg.sy2 - .4, sg.sw2, .965, 1.0); }
    else { carQuad(x, "#ffffffcc", sg.sx1, sg.sy1 + .6, sg.sw1, sg.sx2, sg.sy2 - .4, sg.sw2, -.97, -.935); carQuad(x, "#ffffffcc", sg.sx1, sg.sy1 + .6, sg.sw1, sg.sx2, sg.sy2 - .4, sg.sw2, .935, .97); }
    if (n < 70 && (sg.i & 3) < 2) for (const lx of [-.5, 0, .5]) carQuad(x, T.lane, sg.sx1, sg.sy1 + .6, sg.sw1, sg.sx2, sg.sy2 - .4, sg.sw2, lx - .012, lx + .012);
    if (sg.i === finI || sg.i === finI + 1 || sg.i === 1 || sg.i === 2) for (let q = 0; q < 8; q++) carQuad(x, ((q + sg.i) & 1) ? "#fff" : "#111", sg.sx1, sg.sy1 + .6, sg.sw1, sg.sx2, sg.sy2 - .4, sg.sw2, -1 + q * .25, -.75 + q * .25);
    if (Math.abs(sg.c) >= 4 && n < 70) {   // guard rails on real corners (outer side)
      const sd = sg.c > 0 ? -1 : 1, lo = sd * 1.3, hi = sd * 1.34, rh1 = 110 * sg.sw1 / ROAD, rh2 = 110 * sg.sw2 / ROAD;
      x.fillStyle = "#c9ced8"; x.beginPath(); x.moveTo(sg.sx1 + lo * sg.sw1, sg.sy1 - rh1); x.lineTo(sg.sx1 + hi * sg.sw1, sg.sy1 - rh1); x.lineTo(sg.sx2 + hi * sg.sw2, sg.sy2 - rh2); x.lineTo(sg.sx2 + lo * sg.sw2, sg.sy2 - rh2); x.closePath(); x.fill();
      x.fillStyle = "#8d94a3"; x.beginPath(); x.moveTo(sg.sx1 + lo * sg.sw1, sg.sy1 - rh1 * .55); x.lineTo(sg.sx1 + hi * sg.sw1, sg.sy1 - rh1 * .55); x.lineTo(sg.sx2 + hi * sg.sw2, sg.sy2 - rh2 * .55); x.lineTo(sg.sx2 + lo * sg.sw2, sg.sy2 - rh2 * .55); x.closePath(); x.fill();
      if (!(sg.i & 1)) { x.fillStyle = "#4b5160"; x.fillRect(sg.sx1 + lo * sg.sw1 - 1, sg.sy1 - rh1, 2.4, rh1); }
    }
    // roadside objects
    const u = (CAMD / Math.max(70, n * SEGU - pct * SEGU + SEGU * .5)) * CW / 2;
    if (u * 900 > (carQ.lite ? 3.4 : 2.2) && n < DRW - 3) for (const pr of carPropsAt(T, sg.i, lvl, FIN)) {
      const px = sg.sx1 + (pr.s * (pr.o)) * sg.sw1, py = sg.sy1;
      if (px < -140 * u * 3 - 40 || px > CW + 140 * u * 3 + 40) continue;
      if (pr.k === "chev") carSign(x, px, py, u, pr.v, 0, true);
      else if (pr.k === "warn") carSign(x, px, py, u, pr.v, pr.sp, false);
      else carProp(x, pr.k, px, py, u, pr.v, T);
    }
    // cars and stopped traffic in this segment
    const lst = buckets[n];
    if (lst) {
      lst.sort((p, q) => q[0] - p[0]);
      for (const [z, f] of lst) {
        const it = f(), pc = (z - (base + n) * SEGU) / SEGU, zr = Math.max(70, z - camZ), sc = CAMD / zr;
        const oy = sg.h1 + (sg.h2 - sg.h1) * pc, ox = sg.o1 + (sg.o2 - sg.o1) * pc, sy = HZ + sc * (camY - oy) * (CH / 2), pu = sc * CW / 2;
        let lat, color, skin, label = null, alpha = 1, brk = false;
        if (it.kind === "obs") { lat = (it.o.lane - 1.5) * LANEW; const hh = carHash(it.o.id); color = ["#8b8f98", "#c9b037", "#4a6fa5", "#9b4d4d", "#5c8a5c"][hh % 5]; skin = hh % 3 === 0 ? "truck" : "classic"; }
        else if (it.kind === "ghost") { lat = (it.g.lane - 1.5) * LANEW; color = "#7df9ff"; skin = mine.skin; alpha = .4; label = "👻 Best " + it.g.time + "s"; }
        else { const e = it.e; if (e.id === mineE.id) continue; lat = (carVis[e.id] - 1.5) * LANEW; color = e.p.color; skin = e.p.skin; alpha = e.p.eliminated ? .35 : 1; label = (e.p.pos ? e.p.pos + " · " : "") + info(e.id); brk = e.p.brake; }
        const sx = CW / 2 + sc * (ox + lat - camX) * CW / 2, k = 4 * pu;
        if (sx < -80 || sx > CW + 80) continue;
        const cut = sy > sg.clip;
        if (cut) { x.save(); x.beginPath(); x.rect(0, 0, CW, sg.clip); x.clip(); }
        x.globalAlpha = alpha; carSprite(x, sx, sy, k, color, skin, brk); x.globalAlpha = 1;
        if (it.kind === "obs") { const on = Math.floor(now / 380) & 1; x.fillStyle = on ? "#ffb703" : "#7a5200"; x.shadowColor = "#ffb703"; x.shadowBlur = on ? 8 : 0; x.beginPath(); x.arc(sx - 30 * k, sy - 24 * k, Math.max(1, 3.2 * k), 0, 7); x.arc(sx + 30 * k, sy - 24 * k, Math.max(1, 3.2 * k), 0, 7); x.fill(); x.shadowBlur = 0; }
        if (label && k > .35) { x.font = "bold " + Math.max(8, Math.round(10 * Math.min(1.2, k * 1.4))) + "px Arial"; x.textAlign = "center"; x.fillStyle = "#000a"; x.fillText(label, sx + 1, sy - 80 * k + 1); x.fillStyle = "#fff"; x.fillText(label, sx, sy - 80 * k); x.textAlign = "left"; }
        if (cut) x.restore();
      }
    }
    if (fog > .01) { x.globalAlpha = Math.min(.96, fog); x.fillStyle = T.fog; x.fillRect(0, sg.sy2 - .6, CW, h + .4); x.globalAlpha = 1; }
  }

  // finish gantry banner
  // (the checkered road strip already marks the line; add a banner when it is close)
  const toFin = FIN - myD;
  if (toFin > 8 && toFin < 520 && segs[Math.min(DRW - 1, finI - base)]) {
    const sg = segs[finI - base];
    if (sg) { const w = sg.sw1 * 1.25, top = sg.sy1 - w * .62; x.fillStyle = "#222"; x.fillRect(sg.sx1 - w - 4, top, 8, sg.sy1 - top); x.fillRect(sg.sx1 + w - 4, top, 8, sg.sy1 - top); const bw = w * 2; for (let q = 0; q < 16; q++) { x.fillStyle = q & 1 ? "#fff" : "#111"; x.fillRect(sg.sx1 - w + q * bw / 16, top - w * .12, bw / 16, w * .09); x.fillStyle = q & 1 ? "#111" : "#fff"; x.fillRect(sg.sx1 - w + q * bw / 16, top - w * .03, bw / 16, w * .09); } x.fillStyle = "#e63946"; x.fillRect(sg.sx1 - w, top - w * .34, bw, w * .22); if (w > 40) { x.fillStyle = "#fff"; x.font = "bold " + Math.round(w * .16) + "px Arial"; x.textAlign = "center"; x.fillText("FINISH", sg.sx1, top - w * .17); x.textAlign = "left"; } }
  }

  carRoadEnv(T, bg, sf, now, dt);

  // my vehicle: bottom centre, leans into corners
  const lean = Math.max(-.2, Math.min(.2, (laneOf(mineE) - carVis[mineE.id]) * .12));
  const bob = Math.sin(now / (60 - sf * 30)) * sf * 1.4 + (hl(base + 1) - hl(base)) * -.006 * sf;
  const mx = CW / 2, my = CH - 26 + bob;
  x.save(); x.translate(mx, my); x.rotate(lean); x.globalAlpha = mine.eliminated ? .4 : 1; carSprite(x, 0, 0, .98, mine.color, mine.skin, mine.brake); x.globalAlpha = 1; x.restore();
  if (T.glow && !mine.eliminated) { x.fillStyle = mine.color + "33"; x.beginPath(); x.ellipse(mx, my + 6, 54, 9, 0, 0, 7); x.fill(); }
  for (const p of carAnim.parts) { x.globalAlpha = Math.max(0, p.life) * (p.smoke ? .55 : 1); x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, p.sz * (p.smoke ? (1.6 - p.life) : 1), 0, 7); x.fill(); p.x += p.vx * dt; p.y += p.vy * dt; if (!p.smoke) p.vy += 420 * dt; }
  x.globalAlpha = 1;
  x.restore();

  // ---- HUD (flat, no shake) ----
  if (carAnim.flash > 0) { x.fillStyle = "rgba(255,40,60," + (carAnim.flash * .35).toFixed(3) + ")"; x.fillRect(0, 0, CW, CH); }
  carHud(x, T, s, ents, mineE, mine, myD, FIN, lvl, base, now, running);
}

function carHud(x, T, s, ents, mineE, mine, myD, FIN, lvl, base, now, running) {
  // top bar
  carBox(x, "#000b", 8, 8, 344, 34, 12);
  const rank = mine.pos || 0, ORD = ["1ST", "2ND", "3RD", "4TH", "5TH", "6TH"], nm = e => e.p.name || (room.players.find(q => q.id === e.id) || {}).name || "Player";
  x.fillStyle = "#fff"; x.font = "bold 13px Arial"; x.fillText(T.name, 18, 30);
  if (ents.length > 1) { x.textAlign = "center"; x.fillStyle = "#ffd23f"; x.fillText((ORD[rank - 1] || "-") + " / " + ents.length, 190, 30); }
  x.textAlign = "right"; x.fillStyle = "#fff"; x.fillText(Math.max(0, Math.round(FIN - myD)) + " m left", 342, 30); x.textAlign = "left";
  carBox(x, "#0008", 8, 47, 344, 6, 3);
  for (const e of ents) { x.fillStyle = e.p.color; x.beginPath(); x.arc(10 + Math.min(1, e.d / FIN) * 340, 50, e.id === mineE.id ? 6 : 4.5, 0, 7); x.fill(); if (e.id === mineE.id) { x.strokeStyle = "#fff"; x.lineWidth = 1.5; x.stroke(); } }

  // live race positions: who is 1st, 2nd, 3rd...
  if (ents.length > 1) {
    const board = ents.slice().sort((a, b) => (a.p.pos || 9) - (b.p.pos || 9));
    carBox(x, "#000a", 8, 58, 74, board.length * 15 + 8, 10);
    board.forEach((e, i) => {
      const y = 74 + i * 15;
      x.fillStyle = e.p.color; x.beginPath(); x.arc(20, y - 3.5, 6, 0, 7); x.fill();
      if (e.id === mineE.id) { x.strokeStyle = "#fff"; x.lineWidth = 1.3; x.stroke(); }
      x.fillStyle = "#0b0b14"; x.font = "bold 8px Arial"; x.textAlign = "center"; x.fillText(String(e.p.pos || i + 1), 20, y - 1); x.textAlign = "left";
      x.fillStyle = e.id === mineE.id ? "#ffd23f" : "#fff"; x.font = "bold 9px Arial"; x.fillText((e.p.ai ? "" : "") + nm(e).slice(0, 8).toUpperCase(), 30, y);
    });
  }

  // mini map (real outline of this road)
  if (carAnim.key !== lvl + ":" + FIN) { carAnim.key = lvl + ":" + FIN; const pts = CarTrack.outline(lvl, FIN); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } carAnim.out = { pts, x0, y0, sc: 62 / Math.max(x1 - x0, y1 - y0, 1), w: (x1 - x0), h: (y1 - y0) }; }
  const O = carAnim.out, mx0 = 292 + (62 - O.w * O.sc) / 2, my0 = 64 + (62 - O.h * O.sc) / 2;
  carBox(x, "#000a", 284, 58, 70, 74, 12);
  x.strokeStyle = "#ffffffcc"; x.lineWidth = 2.2; x.lineJoin = "round"; x.beginPath(); O.pts.forEach((p, k) => { const px = mx0 + (p[0] - O.x0) * O.sc, py = my0 + (p[1] - O.y0) * O.sc; k ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke();
  const at = d => { const k = Math.max(0, Math.min(O.pts.length - 1, Math.round(d / (CarTrack.SEG * 2)))), p = O.pts[k]; return [mx0 + (p[0] - O.x0) * O.sc, my0 + (p[1] - O.y0) * O.sc]; };
  // every racer on the map, with their race position inside the dot (you are ringed in white and drawn on top)
  for (const e of ents.slice().sort((a, b) => (e => e.id === mineE.id ? 1 : 0)(a) - (e => e.id === mineE.id ? 1 : 0)(b))) {
    const [px, py] = at(e.d), me = e.id === mineE.id;
    x.fillStyle = e.p.color; x.beginPath(); x.arc(px, py, me ? 6 : 5, 0, 7); x.fill();
    x.strokeStyle = me ? "#fff" : "#0009"; x.lineWidth = me ? 1.6 : 1; x.stroke();
    x.fillStyle = "#0b0b14"; x.font = "bold 7.5px Arial"; x.textAlign = "center"; x.fillText(String(e.p.pos || ""), px, py + 2.6); x.textAlign = "left";
  }
  const [fx, fy] = at(FIN); x.fillStyle = "#fff"; x.fillRect(fx - 2, fy - 2, 4, 4);

  // speedometer
  const spd = mine.speed, cx = 52, cy = CH - 20, r = 40;
  carBox(x, "#000a", 6, CH - 78, 92, 72, 14);
  x.lineWidth = 6; x.lineCap = "round"; x.strokeStyle = "#ffffff26"; x.beginPath(); x.arc(cx, cy, r - 4, Math.PI * 1.05, Math.PI * 1.95); x.stroke();
  const fr = Math.min(1, spd / 240), gcol = fr > .8 ? "#ff3b5c" : fr > .55 ? "#ffd23f" : "#2cf5a6";
  x.strokeStyle = gcol; x.beginPath(); x.arc(cx, cy, r - 4, Math.PI * 1.05, Math.PI * (1.05 + .9 * fr)); x.stroke(); x.lineCap = "butt";
  x.fillStyle = "#fff"; x.font = "bold 22px Arial"; x.textAlign = "center"; x.fillText(String(Math.floor(spd)), cx, cy - 4); x.font = "bold 9px Arial"; x.fillStyle = "#ffffffaa"; x.fillText("KM/H", cx, cy + 8); x.textAlign = "left";
  // nitro charge
  { const nit = mine.nitro == null ? 60 : mine.nitro; carBox(x, "#000a", 236, CH - 66, 118, 22, 10); x.fillStyle = "#ffffff26"; x.fillRect(246, CH - 58, 98, 7);
    const g = x.createLinearGradient(246, 0, 344, 0); g.addColorStop(0, "#22d3ee"); g.addColorStop(1, mine.boost ? "#fff" : "#7c4dff"); x.fillStyle = g; x.fillRect(246, CH - 58, 98 * nit / 100, 7);
    x.font = "bold 8px Arial"; x.fillStyle = "#ffffffaa"; x.fillText(mine.boost ? "NITRO!" : "NITRO (N)", 246, CH - 48 + 1); }
  // damage
  carBox(x, "#000a", 236, CH - 40, 118, 34, 12); x.font = "bold 11px Arial"; x.fillStyle = "#ffffffaa"; x.fillText("DAMAGE", 246, CH - 19);
  for (let i = 0; i < 5; i++) { x.fillStyle = i < (mine.collisions || 0) ? "#ff3b5c" : "#ffffff30"; x.fillRect(306 + i * 8, CH - 31, 6, 15); }

  if (s.countdown > 0) {
    // 3 - 2 - 1: everybody is on the grid and is released at the same moment
    x.fillStyle = "#0008"; x.fillRect(0, 0, CW, CH);
    const k = (now % 1000) / 1000, sz = 130 + (1 - k) * 28;
    x.fillStyle = "#fff"; x.font = "bold " + sz + "px Arial"; x.textAlign = "center"; x.fillText(String(s.countdown), CW / 2, 280);
    x.font = "bold 14px Arial"; x.fillStyle = "#ffffffcc"; x.fillText("GET READY · ALL CARS START TOGETHER", CW / 2, 318); x.textAlign = "left";
  } else if (s.goUntil && Date.now() + (typeof clockSkew === "number" ? clockSkew : 0) < s.goUntil) {
    const k = Math.max(0, (s.goUntil - (Date.now() + (typeof clockSkew === "number" ? clockSkew : 0))) / 900);
    x.globalAlpha = Math.min(1, k * 1.6); x.fillStyle = "#2cf5a6"; x.font = "bold " + Math.round(96 + (1 - k) * 30) + "px Arial"; x.textAlign = "center"; x.fillText("GO!", CW / 2, 270); x.textAlign = "left"; x.globalAlpha = 1;
  }
  if (s.garage) {
    const cpu = ents.filter(e => e.p.ai).length;
    x.fillStyle = "#0006"; x.fillRect(0, 0, CW, CH); x.fillStyle = "#fff"; x.font = "bold 20px Arial"; x.textAlign = "center"; x.fillText("🏁 GET READY", CW / 2, CH / 2 - 6);
    x.font = "13px Arial"; x.fillStyle = "#ffffffcc"; x.fillText("⬆ Pick your vehicle above", CW / 2, CH / 2 + 18);
    if (cpu) x.fillText("🤖 " + cpu + " computer racer" + (cpu > 1 ? "s" : "") + " will race you", CW / 2, CH / 2 + 38);
    x.textAlign = "left";
  }
}

function drawCar(s) {
  carAnim.last = { s, t: performance.now() };
  if (!carAnim.raf) carAnim.raf = requestAnimationFrame(carFrame);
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
  const L = carAnim.last, me = L && L.s.players[myId];
  if (me && !me.finished && !me.eliminated && !L.s.garage && !L.s.over && !(L.s.countdown > 0 && false)) {
    const base = carPred.lane !== null ? carPred.lane : me.lane, to = Math.max(0, Math.min(3, base + (d === "left" ? -1 : 1)));
    if (to !== base) { carPred.lane = to; carPred.until = performance.now() + 450; }
    try { navigator.vibrate && navigator.vibrate(8); } catch (e) {}
  }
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

// Keyboard controls (desktop): W / ↑ gas · S / ↓ brake · A / ← left lane · D / → right lane
const carKeyDown = { gas: new Set(), brake: new Set(), nitro: new Set() };
const CAR_KEYS = { KeyW: ["gas"], ArrowUp: ["gas"], KeyS: ["brake"], KeyN: ["nitro"], ShiftLeft: ["nitro"], ShiftRight: ["nitro"], ArrowDown: ["brake"], KeyA: ["lane", "left"], ArrowLeft: ["lane", "left"], KeyD: ["lane", "right"], ArrowRight: ["lane", "right"] };
function carTyping(e) { const t = e.target; return t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable); }
window.addEventListener("keydown", e => {
  if (currentGame !== "car" || carTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  const m = CAR_KEYS[e.code]; if (!m) return;
  e.preventDefault();
  if (m[0] === "lane") { if (!e.repeat) carLane(m[1]); return; }
  carKeyDown[m[0]].add(e.code);
  if (!held[m[0]]) { held[m[0]] = true; sendCarInput(); }
});
window.addEventListener("keyup", e => {
  const m = CAR_KEYS[e.code]; if (!m || m[0] === "lane") return;
  carKeyDown[m[0]].delete(e.code);
  if (currentGame === "car" && !carKeyDown[m[0]].size && held[m[0]]) { held[m[0]] = false; sendCarInput(); }
});
window.addEventListener("blur", () => { carKeyDown.gas.clear(); carKeyDown.brake.clear(); carKeyDown.nitro.clear(); if (held.gas || held.brake || held.nitro) { held = { gas: false, brake: false, nitro: false }; if (currentGame === "car") sendCarInput(); } });
function carReset() { held = { gas: false, brake: false, nitro: false }; carKeyDown.gas.clear(); carKeyDown.brake.clear(); carKeyDown.nitro.clear(); }
