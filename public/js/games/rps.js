// Rock Paper Scissors
// Client code for this game only. Shared helpers ($, socket, room, myId, toast, escapeHtml) come from js/core.

// ROCK PAPER SCISSORS
function renderRps(s) {
  const submitted = !!s.moves[myId];

  $("gameContent").innerHTML = `
    <h3>Round ${s.round}</h3>

    <p>
      ${submitted
        ? "Your choice is locked in. Waiting for the other players."
        : "Choose your move:"}
    </p>
    <p class="muted">${(s.submittedCount ?? Object.keys(s.moves).length)} / ${room.players.length} players have chosen. Choices stay hidden until everyone submits.</p>

    <div class="row" style="justify-content:center">
      ${[
        ["rock", "✊"],
        ["paper", "✋"],
        ["scissors", "✌️"]
      ].map(([v, e]) => `
        <button class="choice"
          ${s.results || submitted ? "disabled" : ""}
          onclick="rpsMove('${v}')">
          ${e}<br><small>${v}</small>
        </button>
      `).join("")}
    </div>

    <h3>Players</h3>

    ${room.players.map(p => `
      <div class="player">
        ${escapeHtml(p.name)}
        <span>${s.results ? "✅ " + s.results.moves[p.id] : (s.moves[p.id] ? "✅ Choice submitted" : "⌛ Choosing")}</span>
      </div>
    `).join("")}

    ${s.results ? `
      <h3>Results</h3>

      ${room.players.map(p => `
        <div class="player">${escapeHtml(p.name)} <b>${s.results.moves[p.id] || "—"}</b></div>
      `).join("")}

      <h3>
        ${s.results.winners.length
          ? "Winner: " + s.results.winners.map(escapeHtml).join(", ")
          : "Draw!"}
      </h3>

      ${room.hostId === myId
        ? '<button onclick="nextRps()">NEXT ROUND</button>'
        : "Waiting for host to start next round..."}
    ` : ""}
  `;
}

function rpsMove(m) {
  socket.emit("rps:move", m);
}

function nextRps() {
  socket.emit("rps:next");
}

