// Space Shooter
// Client code for this game only. Shared helpers ($, socket, room, myId, toast, escapeHtml) come from js/core.

// SPACE SHOOTER
function renderSpace(s) {
  const total = Object.values(s.players)
    .reduce((n, p) => n + p.score, 0);

  if (!$("spaceCanvas")) {
    $("gameContent").innerHTML = `
      <div id="spacePlayers" class="row" style="justify-content:center"></div>

      <canvas id="spaceCanvas" width="360" height="470"></canvas>

      <p>
        Team score: <b id="spaceTeamScore">0</b>
        · Use A/D or arrow keys and Space to shoot. Catch ⚡ rapid fire, 🛡️ shields and ❤️ lives. Bosses arrive at waves.
      </p>

      <div class="row" style="justify-content:center">
        <button onclick="spaceInput('left')">⬅ LEFT</button>
        <button class="red" onclick="spaceInput('shoot')">🔫 SHOOT</button>
        <button onclick="spaceInput('right')">RIGHT ➡</button>
      </div>

      <h2 id="spaceOver"></h2>
    `;
  }

  $("spacePlayers").innerHTML = Object.entries(s.players)
    .map(([id, p]) => {
      const n = room.players.find(x => x.id === id)?.name || "Player";

      return `
        <span class="player">
          ${escapeHtml(n)}: ❤️ ${p.health}${p.shield ? " 🛡️" : ""}${p.rapid > s.frame ? " ⚡" : ""} · ⭐ ${p.score}
        </span>
      `;
    }).join("");

  $("spaceTeamScore").textContent = total;

  $("spaceOver").textContent =
    s.over ? "Game over — team challenge complete!" : "";

  drawSpace(s);
}

function drawSpace(s) {
  const c = $("spaceCanvas");
  if (!c) return;

  const x = c.getContext("2d");

  x.fillStyle = "#050b18";
  x.fillRect(0, 0, 360, 470);

  x.fillStyle = "#e2e8f0";

  for (let i = 0; i < 35; i++) {
    const sx = (i * 73) % 360;
    const sy = (i * 97 + s.frame * 1.4) % 470;
    x.fillRect(sx, sy, 2, 2);
  }

  for (const e of s.enemies) {
    x.fillStyle = "#fb7185";
    x.fillRect(e.x - 12, e.y - 10, 24, 20);

    x.fillStyle = "#fff";
    x.fillText("👾", e.x - 10, e.y + 5);
  }

  // power-ups
  for (const d of (s.drops || [])) {
    x.font = "20px Arial"; x.fillText({ rapid: "⚡", shield: "🛡️", heart: "❤️" }[d.type] || "⭐", d.x - 10, d.y + 6);
  }
  // boss and its shots
  if (s.boss) {
    const b = s.boss;
    x.font = "44px Arial"; x.fillText("👹", b.x - 24, b.y + 14);
    x.fillStyle = "#0008"; x.fillRect(60, 8, 240, 10); x.fillStyle = b.hp / b.max > .4 ? "#f43f5e" : "#f59e0b"; x.fillRect(60, 8, 240 * Math.max(0, b.hp) / b.max, 10);
    x.fillStyle = "#fff"; x.font = "bold 10px Arial"; x.fillText("BOSS", 28, 17);
  }
  x.fillStyle = "#fb923c";
  for (const e of (s.ebullets || [])) { x.beginPath(); x.arc(e.x, e.y, 5, 0, 7); x.fill(); }
  for (const [id, p] of Object.entries(s.players)) {
    if (!p.alive) continue;

    x.fillStyle = id === myId ? "#38bdf8" : "#4ade80";

    x.beginPath();
    x.moveTo(p.x, 435);
    x.lineTo(p.x - 14, 458);
    x.lineTo(p.x + 14, 458);
    x.fill();

    if (p.shield) { x.strokeStyle = "#38bdf8"; x.lineWidth = 3; x.beginPath(); x.arc(p.x, 448, 22, 0, 7); x.stroke(); }
    if (p.rapid > s.frame) { x.fillStyle = "#fde04755"; x.beginPath(); x.arc(p.x, 448, 26, 0, 7); x.fill(); }
    x.fillStyle = "#fde047";

    p.bullets.forEach(b => {
      x.fillRect(b.x - 2, b.y, 4, 12);
    });
  }
}

function spaceInput(which) {
  socket.emit("space:input", {
    left: which === "left",
    right: which === "right",
    shoot: which === "shoot"
  });
}


// Keyboard controls (desktop)
window.addEventListener("keydown", e => {
  if (currentGame !== "space") return;
  if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") spaceInput("left");
  if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") spaceInput("right");
  if (e.code === "Space") { e.preventDefault(); spaceInput("shoot"); }
});
