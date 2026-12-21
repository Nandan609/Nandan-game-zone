// Game screen: title bar, status line, restart / change-game buttons; hands drawing to js/games/<id>.js
function stopLocalLoops() { if (typeof carReset === "function") carReset(); }

function hostResetButton() {
  const host = room?.hostId === myId;
  $("restartBtn").classList.toggle("hidden", !host);
  $("changeGameBtn").classList.toggle("hidden", !host);
}

let lastDrawKey = null;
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

  if (renderedGame !== currentGame) { $("gameContent").innerHTML = ""; renderedGame = currentGame; lastDrawKey = null; setTimeout(() => maybeHowTo(currentGame), 350); }
  const s = room.state;
  if (!s) return;
  $("gameStatus").textContent = s.message || "Game running";

  document.body.dataset.gameNow = currentGame;
  ensureReactBar(); fxHooks();
  const drawers = { rps: renderRps, tic: renderTic, space: renderSpace, car: renderCar, ludo: renderLudo, cricket: renderCricketLazy, uno: renderUno, quiz: renderQuiz };
  if (drawers[currentGame]) {
    // Ludo and Tic-Tac-Toe: if nothing in the game changed (chat, presence...), do not rebuild the whole board
    const memo = currentGame === "ludo" || currentGame === "tic";
    const key = memo ? currentGame + "|" + myId + "|" + spectating + "|" + JSON.stringify(s) + JSON.stringify(room.players) : null;
    if (!memo || key !== lastDrawKey || !$("gameContent").firstChild) { lastDrawKey = key; drawers[currentGame](s); }
  }
  afterDraw();
  checkResult();
}
function resetGame() { socket.emit("game:reset"); }

// Full screen for every game (and Candy Crush). Works on desktop and phones; landscape is requested for games that like it.
function toggleFullscreen(id) {
  const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
  if (fsEl) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
  const el = $(id || "gamePanel");
  try {
    const r = (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
    Promise.resolve(r).then(() => {
      if (id === "gamePanel" && screen.orientation && screen.orientation.lock && ["car", "cricket", "space"].includes(currentGame)) screen.orientation.lock("landscape").catch(() => {});
    }).catch(() => toast("Full screen is not supported on this browser."));
  } catch (e) { toast("Full screen is not supported on this browser."); }
}
function fsSync() {
  const el = document.fullscreenElement || document.webkitFullscreenElement;
  document.body.classList.toggle("is-fs", !!el);
  document.querySelectorAll(".fs-exit").forEach(b => b.remove());
  if (!el) return;
  const b = document.createElement("button");   // the exit button lives inside the full screen element so it is visible
  b.className = "fs-exit"; b.textContent = "✕ Exit full screen"; b.onclick = () => toggleFullscreen();
  el.appendChild(b);
}
document.addEventListener("fullscreenchange", fsSync);
document.addEventListener("webkitfullscreenchange", fsSync);

// popups (results, profile...) cannot show inside a full screen card, so leave full screen when one opens
function fsLeave() { if (document.fullscreenElement || document.webkitFullscreenElement) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} } }
