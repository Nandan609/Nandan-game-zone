// Game screen: title bar, status line, restart / change-game buttons; hands drawing to js/games/<id>.js
function stopLocalLoops() { if (typeof carReset === "function") carReset(); }

function hostResetButton() {
  const host = room?.hostId === myId;
  $("restartBtn").classList.toggle("hidden", !host);
  $("changeGameBtn").classList.toggle("hidden", !host);
}

function renderGame() {
  if (!room?.game) return;
  currentGame = room.game;
  if (homeView) return chatUI();

  $("connect").classList.add("hidden");
  $("lobby").classList.add("hidden");
  $("game").classList.remove("hidden");
  $("leaveBtn").hidden = false; $("roomChipCode").textContent = room.code; $("roomChip").classList.remove("hidden");

  $("gameTitle").textContent = names[currentGame]; $("game").dataset.game = currentGame; document.body.dataset.screen = "game"; chatUI();
  hostResetButton();

  // Open seats: host approves late joiners
  const open = room.target.size - room.players.length;
  const note = $("gameOpenSeats");
  if (room.midJoin && open > 0) {
    note.hidden = false;
    note.innerHTML = `<b>${open} open seat${open > 1 ? "s" : ""}.</b> Friends can still join with code <b>${room.code}</b>${room.hostId === myId ? ". You will be asked to approve them." : ". The host approves them."}`;
  } else note.hidden = true;

  if (renderedGame !== currentGame) { $("gameContent").innerHTML = ""; renderedGame = currentGame; }
  const s = room.state;
  if (!s) return;
  $("gameStatus").textContent = s.message || "Game running";

  const drawers = { rps: renderRps, tic: renderTic, space: renderSpace, car: renderCar, ludo: renderLudo, cricket: renderCricket, uno: renderUno };
  if (currentGame === "cricket" && !window.THREE) {
    if (!window.__threeLoading) {
      window.__threeLoading = true;
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
      script.onload = () => { window.__threeLoading = false; renderGame(); };
      script.onerror = () => { window.__threeLoading = false; toast("3D engine could not load. Check your connection."); };
      document.head.appendChild(script);
    }
    $("gameStatus").textContent = "Loading 3D stadium…";
  } else if (drawers[currentGame]) drawers[currentGame](s);
  renderHostKickControls();
  renderSharedResult(s);
  showGameHowTo(currentGame);
}

function renderHostKickControls() {
  let el = document.getElementById("gameHostControls");
  if (!room || room.hostId !== myId || room.players.length < 2) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.id = "gameHostControls"; el.className = "host-controls"; $("gameContent").appendChild(el); }
  el.innerHTML = `<span>HOST CONTROLS</span>` + room.players.filter(p => p.id !== myId).map(p => `<button class="kick-btn" onclick="kickPlayer('${escapeHtml(p.id)}')">Remove ${escapeHtml(p.name)} ✕</button>`).join("");
}
function renderSharedResult(s) {
  let el = document.getElementById("sharedResult");
  if (!s.over) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement("section");
    el.id = "sharedResult";
    el.className = "result-vfx";
    $("gameContent").appendChild(el);
  }
  const title = s.winner ? `${s.winner} wins!` : (s.message || "Game complete");
  const score = currentGame === "car" ? Object.entries(s.players || {}).map(([id,p]) => `${escapeHtml(room.players.find(x=>x.id===id)?.name || "Player")}: ${Math.floor(p.distance || 0)}m`).join(" · ")
    : currentGame === "space" ? `Team score: ${Object.values(s.players || {}).reduce((n,p)=>n+(p.score||0),0)}` : (s.message || "Match complete");
  el.innerHTML = `<div class="result-kicker">MATCH COMPLETE</div><h2>🏆 ${escapeHtml(title)}</h2><p>${escapeHtml(score)}</p><div class="result-actions">${room.hostId === myId ? '<button class="green" onclick="resetGame()">↻ Play again</button><button class="secondary" onclick="openChangeGame()">⇄ Change game</button>' : '<p class="muted">Waiting for the host to start a rematch or change the game.</p>'}<button class="secondary" onclick="backToLobby()">Back to lobby</button></div>`;
}
function showGameHowTo(game) {
  if (localStorage.getItem("howtoSeen:" + game) || document.getElementById("gameHowTo")) return;
  const tips = {
    car: "Hold GAS to accelerate, BRAKE to slow down, and use lane controls to dodge traffic. Keyboard: arrow keys.",
    space: "Move left and right, then shoot incoming enemies. Keyboard: A/D or arrow keys and Space.",
    ludo: "Roll the dice and move a token along the track. Capture opponents and bring all tokens home.",
    uno: "Match the top card by colour, number or symbol. Use action cards strategically and call UNO.",
    candy: "Swap adjacent candies to make matches of three or more and complete each level goal.",
    cricket: "Time your batting and bowling actions carefully. Coordinate with your team.",
    tic: "Take turns placing X and O. Complete a row of three to win.",
    rps: "Choose rock, paper or scissors. Rock beats scissors, scissors beats paper, paper beats rock."
  };
  localStorage.setItem("howtoSeen:" + game, "1");
  const content = `<div id="gameHowTo" class="howto-vfx"><b>HOW TO PLAY · ${escapeHtml(GAME_INFO[game]?.short || game)}</b><p>${escapeHtml(tips[game] || "Play together and be the first to complete the objective.")}</p><button class="secondary" onclick="this.parentElement.remove()">Got it</button></div>`;
  $("gameContent").insertAdjacentHTML("afterbegin", content);
}
function resetGame() { socket.emit("game:reset"); }
