// Car Racing
// Client code for this game only. Shared helpers ($, socket, room, myId, toast, escapeHtml) come from js/core.

let held = { gas: false, brake: false };
// CAR RACING
function renderCar(s) {
  if (!$("raceCanvas")) {
    $("gameContent").innerHTML = `
      <div class="row" style="justify-content:space-between"><b>START</b><b>FINISH · 3000 m</b></div>
      <canvas id="raceCanvas" width="360" height="470"></canvas>
      <p>Distance: <b id="myDistance">0 m</b> / 3000 m · Collisions: <b id="myCollisions">0 / 5</b></p>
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
function drawCar(s) {
  const c = $("raceCanvas"); if (!c) return;
  const x = c.getContext("2d");
  const K = 1.5, FIN = s.finishDistance || 3000, CAR_Y = 330, LINE_Y = 24;
  const mine = s.players[myId];
  const lead = mine ? mine.distance : Math.max(0, ...Object.values(s.players).map(p => p.distance));
  const cam = Math.min(lead, FIN - (CAR_Y - LINE_Y) / K);
  const Y = d => CAR_Y - (d - cam) * K;          // screen y of a car's FRONT at distance d
  x.fillStyle = "#166534"; x.fillRect(0, 0, 360, 470);
  x.fillStyle = "#374151"; x.fillRect(38, 0, 284, 470);
  x.fillStyle = "#9ca3af"; x.fillRect(45, 0, 270, 470);
  x.fillStyle = "#334155"; x.fillRect(50, 0, 260, 470);
  x.strokeStyle = "#f8fafc"; x.lineWidth = 3;
  x.setLineDash([22, 18]); x.lineDashOffset = -((cam * K) % 40);
  for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(50 + i * 65, 0); x.lineTo(50 + i * 65, 470); x.stroke(); }
  x.setLineDash([]); x.lineDashOffset = 0;
  const band = (y0, rows) => { for (let r = 0; r < rows; r++) for (let col = 0; col < 12; col++) { x.fillStyle = (r + col) % 2 ? "#fff" : "#111827"; x.fillRect(50 + col * 21.66, y0 + r * 12, 21.66, 12); } };
  const fy = Y(FIN) - 24; if (fy > -30 && fy < 470) band(fy, 2);       // finish line: cars touch it with their front
  const sy = Y(0) + 48; if (sy < 470) band(sy, 1);                      // start line
  for (const o of (s.obstacles || [])) {
    const y = Y(o.distance); if (y < -40 || y > 500) continue;
    const xx = 82 + o.lane * 65;
    x.fillStyle = "#f97316"; x.fillRect(xx - 12, y, 24, 30);
    x.fillStyle = "#111827"; x.fillRect(xx - 8, y + 6, 16, 7);
  }
  for (const [id, p] of Object.entries(s.players)) {
    carVis[id] = carVis[id] === undefined ? p.lane : carVis[id] + (p.lane - carVis[id]) * 0.4;
    const xx = 82 + carVis[id] * 65, y = Y(p.distance);
    if (y < -60 || y > 500) continue;
    x.globalAlpha = p.eliminated ? 0.35 : 1;
    const sk = p.skin || "classic";
    if (sk === "truck") { x.fillStyle = "#475569"; x.fillRect(xx - 14, y + 20, 28, 30); x.fillStyle = p.color; x.fillRect(xx - 14, y, 28, 22); }
    else if (sk === "sport") { x.fillStyle = p.color; x.fillRect(xx - 10, y, 20, 48); x.fillRect(xx - 15, y + 40, 30, 5); x.fillStyle = "#fff6"; x.fillRect(xx - 1, y + 2, 2, 44); }
    else { x.fillStyle = p.color; x.fillRect(xx - 13, y, 26, 48); }
    x.fillStyle = "#dbeafe"; x.fillRect(xx - 8, y + 7, 16, 10);
    x.fillStyle = "#111827"; x.fillRect(xx - 17, y + 7, 4, 10); x.fillRect(xx + 13, y + 7, 4, 10);
    if (id === myId) { x.strokeStyle = "#fff"; x.lineWidth = 2; x.strokeRect(xx - 17, y - 3, 34, 54); }
    if (p.eliminated) { x.fillStyle = "#fff"; x.font = "bold 11px Arial"; x.fillText("OUT", xx - 12, y - 7); }
    x.globalAlpha = 1;
  }
  x.fillStyle = "#fff"; x.font = "12px Arial"; x.fillText("TRACK · " + FIN + " m", 130, 462);
  // mini-map: everyone's progress along the track
  x.fillStyle = "#0008"; x.fillRect(344, 40, 10, 150); x.fillStyle = "#fff"; x.fillRect(344, 40, 10, 2);
  for (const [id, p] of Object.entries(s.players)) {
    const f = Math.min(1, p.distance / FIN), yy = 188 - f * 146;
    x.fillStyle = p.color; x.beginPath(); x.arc(349, yy, id === myId ? 6 : 4, 0, 7); x.fill();
    if (id === myId) { x.strokeStyle = "#fff"; x.lineWidth = 2; x.stroke(); }
  }
  // 3-2-1 countdown
  if (s.countdown > 0) {
    x.fillStyle = "#000a"; x.fillRect(0, 0, 360, 470);
    x.fillStyle = "#fff"; x.font = "bold 120px Arial"; x.textAlign = "center"; x.fillText(String(s.countdown), 180, 270);
    x.font = "bold 18px Arial"; x.fillText("GET READY", 180, 310); x.textAlign = "left";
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
