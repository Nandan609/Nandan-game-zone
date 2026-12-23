// Rock Paper Scissors
// Client code for this game only. Shared helpers ($, socket, room, myId, toast, escapeHtml) come from js/core.

// ROCK PAPER SCISSORS
function renderRps(s) {
  const submitted = !!s.moves[myId];

  $("gameContent").innerHTML = `
${room.players.length === 2 ? `<div class="vs">${room.players.map(p => `<div>${escapeHtml(p.name)}<b>${(s.wins || {})[p.id] || 0}</b></div>`).join("<i>VS</i>")}</div>` : ""}
    <h3>Round ${s.round} <small class="muted">· first to ${s.target || 2} wins</small></h3>
    <div class="result-series">${room.players.map(p => escapeHtml(p.name) + " " + ((s.wins || {})[p.id] || 0)).join(" – ")}</div>
    ${room.hostId === myId && !Object.keys(s.moves).length && !s.results && !Object.keys(s.wins || {}).length ? `<div class="row" style="justify-content:center;margin-bottom:8px"><small class="muted">Match length:</small>${[[1, "Single round"], [2, "Best of 3"], [3, "Best of 5"]].map(([n, l]) => `<button class="${(s.target || 2) === n ? "green" : "secondary"}" style="min-height:36px;padding:4px 12px;margin:2px" onclick="socket.emit('rps:series',${n})">${l}</button>`).join("")}</div>` : ""}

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
        ? `<button onclick="nextRps()">${s.matchWinner ? "NEW MATCH" : "NEXT ROUND"}</button>`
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

