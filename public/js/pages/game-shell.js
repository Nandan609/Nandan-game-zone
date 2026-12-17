// Game screen: title bar, status line, restart / change-game buttons; hands drawing to js/games/<id>.js
function stopLocalLoops() { if (typeof carReset === "function") carReset(); }

function hostResetButton() {
  const host = room?.hostId === myId;
  $("restartBtn").classList.toggle("hidden", !host);
  $("changeGameBtn").classList.toggle("hidden", !host);
}

// Full screen for every game (browser full screen; phones that do not support it get an in-page full screen instead).
function gameFullscreen(id) {
  const el = $(id || "game"); if (!el) return;
  const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
  if (fsEl || el.classList.contains("pfs")) {
    try { if (fsEl) (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {}
    el.classList.remove("pfs"); document.body.classList.remove("pfs-on"); return;
  }
  const pseudo = () => { el.classList.add("pfs"); document.body.classList.add("pfs-on"); };
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return pseudo();
  try {
    Promise.resolve(req.call(el)).then(() => { if (id !== "candy" && currentGame === "cricket" && screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(() => {}); }).catch(pseudo);
  } catch (e) { pseudo(); }
}
new MutationObserver(() => { const g = $("game"); if (g && g.classList.contains("hidden")) { g.classList.remove("pfs"); document.body.classList.remove("pfs-on"); } }).observe($("game"), { attributes: true, attributeFilter: ["class"] });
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

  if (renderedGame !== currentGame) { $("gameContent").innerHTML = ""; renderedGame = currentGame; lastDrawKey = null; $("game").dataset.game = currentGame; setTimeout(() => maybeHowTo(currentGame), 350); }
  const s = room.state;
  if (!s) return;
  $("gameStatus").textContent = s.message || "Game running";

  document.body.dataset.gameNow = currentGame;
  ensureReactBar(); fxHooks();
  const drawers = { rps: renderRps, tic: renderTic, space: renderSpace, car: renderCar, ludo: renderLudo, cricket: renderCricketLazy, uno: renderUno };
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
