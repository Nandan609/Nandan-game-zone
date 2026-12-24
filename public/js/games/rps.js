// Rock Paper Scissors
// Client code for this game only. Shared helpers ($, socket, room, myId, toast, escapeHtml) come from js/core.

// ROCK PAPER SCISSORS
const RPS_MOVES = { rock: ["✊", "Rock"], paper: ["✋", "Paper"], scissors: ["✌️", "Scissors"] };

function renderRps(s) {
  const res = s.results, mine = s.moves[myId], playing = room.players.some(p => p.id === myId);
  const hasPicked = id => (s.submitted || Object.keys(s.moves)).includes(id);
  const count = s.submittedCount ?? Object.keys(s.moves).length;
  const rivals = room.players.filter(p => p.id !== myId && hasPicked(p.id)).map(p => p.name);
  const winners = res ? res.winners : [];
  const headline = res
    ? (winners.length === 1 ? escapeHtml(winners[0]) + " wins the round" : "It’s a draw")
    : mine ? "Waiting for the other player…"
    : rivals.length ? escapeHtml(rivals.join(", ")) + " has picked. Your turn!"
    : "Choose your move";
  const canSetLength = room.hostId === myId && !count && !res && !Object.keys(s.wins || {}).length;

  const card = p => {
    const move = res ? res.moves[p.id] : p.id === myId ? mine : null, picked = hasPicked(p.id);
    const icon = move ? RPS_MOVES[move][0] : picked ? "✅" : "⏳";
    const text = res ? (move ? RPS_MOVES[move][1] : "No pick")
      : p.id === myId ? (mine ? "You picked " + RPS_MOVES[mine][1] : "Your turn")
      : picked ? "Picked" : "Choosing…";
    return `<div class="rps-player${picked || res ? " done" : ""}">
      <b>${escapeHtml(p.name)}${p.id === myId ? " (you)" : ""}</b><span class="rps-icon">${icon}</span><span>${text}</span><small>Rounds won: ${(s.wins || {})[p.id] || 0}</small></div>`;
  };

  $("gameContent").innerHTML = `<div class="rps">
    <p class="rps-round">Round ${s.round} · first to ${s.target || 2} ${(s.target || 2) > 1 ? "wins" : "win"}</p>
    ${canSetLength ? `<div class="rps-length">${[[1, "Single round"], [2, "Best of 3"], [3, "Best of 5"]].map(([n, l]) => `<button class="${(s.target || 2) === n ? "on" : ""}" onclick="socket.emit('rps:series',${n})">${l}</button>`).join("")}</div>` : ""}
    <div class="rps-players">${room.players.map(card).join("")}</div>
    <h3 class="rps-head" aria-live="polite">${headline}</h3>
    ${!res && playing ? `<div class="rps-choices">${Object.entries(RPS_MOVES).map(([v, [e, l]]) => `<button class="choice${mine === v ? " on" : ""}" ${mine ? "disabled" : ""} onclick="rpsMove('${v}')"><span>${e}</span>${l}</button>`).join("")}</div>
      <p class="muted small">Picks stay secret until both players have chosen.</p>` : ""}
    ${res ? (room.hostId === myId ? `<button class="green" onclick="nextRps()">${s.matchWinner ? "New match" : "Next round"}</button>` : `<p class="muted">Waiting for the host to start the next round…</p>`) : ""}
  </div>`;
}

function rpsMove(m) {
  socket.emit("rps:move", m);
}

function nextRps() {
  socket.emit("rps:next");
}

