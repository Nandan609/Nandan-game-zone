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
        · Use A/D or arrow keys and Space to shoot.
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
          ${escapeHtml(n)}: ❤️ ${p.health} · ⭐ ${p.score}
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

  for (const [id, p] of Object.entries(s.players)) {
    if (!p.alive) continue;

    x.fillStyle = id === myId ? "#38bdf8" : "#4ade80";

    x.beginPath();
    x.moveTo(p.x, 435);
    x.lineTo(p.x - 14, 458);
    x.lineTo(p.x + 14, 458);
    x.fill();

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
