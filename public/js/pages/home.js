const PZ_ICONS = {"cricket": "<path d=\"M14 4l6 6-9 9-6-6zM8 16l-5 5\"/><circle cx=\"18\" cy=\"18\" r=\"3\"/>", "ludo": "<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"4\"/><path d=\"M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01\"/>", "uno": "<rect x=\"9\" y=\"4\" width=\"10\" height=\"15\" rx=\"2\" transform=\"rotate(12 14 12)\"/><rect x=\"4\" y=\"5\" width=\"10\" height=\"15\" rx=\"2\"/>", "car": "<path d=\"M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v3M17 16v3\"/>", "space": "<path d=\"M12 3c4 3 5 8 3 13H9C7 11 8 6 12 3zM9 13l-4 5h4M15 13l4 5h-4M11 19v2M13 19v2\"/>", "tic": "<path d=\"M9 3v18M15 3v18M3 9h18M3 15h18\"/>", "rps": "<circle cx=\"6\" cy=\"7\" r=\"3\"/><path d=\"M14 4h6v8h-6zM8 14l5 7H3z\"/>", "quiz": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 1-1 1.7M12 17h.01\"/>"};
// Home page: hero (create / join), Candy Crush card, animated playground, gallery.
let homeView = false;

function leaveHomeView() {
  homeView = false;
  if ($("resumeBar")) { $("resumeBar").classList.add("hidden"); $("joinForm").classList.remove("hidden"); }
}
// The brand logo goes home without leaving the room ("Back to my room" button appears).
function goHome(e) {
  if (e) e.preventDefault();
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
  if (room) {
    homeView = true;
    $("connect").classList.remove("hidden");
    $("lobby").classList.add("hidden");
    $("game").classList.add("hidden");
    $("resumeBar").classList.remove("hidden");
    $("joinForm").classList.add("hidden");
    $("resumeCode").textContent = room.code;
    document.body.dataset.screen = "home";
    chatUI();
  } else showConnect();
  window.scrollTo({ top: 0, behavior: "smooth" });
  return false;
}
function resumeRoom() {
  leaveHomeView();
  if (room?.game) renderGame(); else showLobby();
  window.scrollTo({ top: 0 });
}

function showConnect() {
  leaveHomeView(); document.body.dataset.screen = "home"; setTimeout(chatUI, 0);
  $("connect").classList.remove("hidden");
  $("lobby").classList.add("hidden");
  $("game").classList.add("hidden");
  $("leaveBtn").hidden = true; $("roomChip").classList.add("hidden");
  candyPromo();
}

function needName() {
  if (!$("playerName").value.trim()) {
    toast("Enter your name first."); $("playerName").focus();
    $("playerName").scrollIntoView({ block: "center", behavior: "smooth" });
    return false;
  }
  return true;
}

// Room codes are always capitals: typed, pasted or auto-filled, no Caps Lock needed.
function forceRoomCaps(el) {
  const a = el.selectionStart, v = el.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (v !== el.value) { el.value = v; try { el.setSelectionRange(Math.min(a, v.length), Math.min(a, v.length)); } catch (e) {} }
}
function joinRoom() {
  if (!socket.connected) return toast("Connecting to server. Try again.");
  if (!needName()) return;
  savePlayerName();
  socket.emit("room:join", { name: playerName(), code: $("roomCode").value.toUpperCase().trim(), playerId: myId, ...profilePayload() });
}

// ---- create a room ----
// The room is created WITHOUT a game. The host chooses one inside the lobby ("Choose a game").
let pendingPick = null;   // set when a game card on the home page was tapped: the picker opens for it inside the room
function openCreate() {
  if (!socket.connected) return toast("Connecting to server. Try again.");
  if (!needName()) return;
  createRoom();
}
function createRoom() {
  closeModal(); savePlayerName();
  socket.emit("room:create", { name: playerName(), playerId: myId, ...profilePayload() });
}

function leaveRoom() {
  socket.emit("room:leave");
  closeModal(); closeCandy(); renderJoinRequests();
  leaveHomeView(); document.body.dataset.screen = "home"; setTimeout(chatUI, 0);
  sessionStorage.removeItem("gameZoneRoomCode");
  document.documentElement.classList.remove("restoring");
  localStorage.removeItem("gameZonePlayerName");
  room = null; currentGame = null; renderedGame = null;
  stopLocalLoops();
  $("connect").classList.remove("hidden");
  $("lobby").classList.add("hidden");
  $("game").classList.add("hidden");
  $("leaveBtn").hidden = true; $("roomChip").classList.add("hidden");
  $("playerName").value = ""; $("roomCode").value = "";
}

function shareRoom() {
  if (!room) return;
  const text = "Join my Nandan Game Zone room with code " + room.code;
  if (navigator.share) navigator.share({ title: "Nandan Game Zone", text, url: location.href }).catch(() => {});
  else copyRoomCode();
}
function copyRoomCode() {
  if (!room) return;
  navigator.clipboard?.writeText(room.code).then(() => toast("Room code copied!")).catch(() => toast("Room code: " + room.code));
}

// ---- Game library (home page): one cover card per game, built from GAME_INFO ----
const LIB_TAGS = {
  cricket: ["3D stadium", "Teams"],
  ludo: ["Classic", "Vs bots"],
  car: ["Solo or race", "Fast"],
  space: ["Co-op", "Solo OK"],
  tic: ["Quick", "Vs bot"],
  uno: ["Cards", "Vs bots"],
  quiz: ["Brain game", "Solo OK"],
  rps: ["10 seconds", "Vs bot"]
};
function playersLabel(i) { const a = Math.min(...i.sizes), b = Math.max(...i.sizes); return a === b ? a + " players" : a + "–" + b + " players"; }
function renderLibrary() {
  const box = $("gameLibrary"); if (!box) return;
  box.innerHTML = Object.entries(GAME_INFO).map(([g, i], k) =>
    `<div class="lib-card${""}" data-game="${g}" role="button" tabindex="0" style="--g1:${i.g1};--g2:${i.g2}" onclick="quickCreate('${g}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();quickCreate('${g}')}" aria-label="Create a ${i.name} room">
      <span class="lib-go">PLAY ▶</span>
      <div class="lib-art"><span class="lib-emoji" aria-hidden="true">${PZ_ICONS[g] ? `<svg class="gi" viewBox="0 0 24 24">${PZ_ICONS[g]}</svg>` : i.emoji}</span></div>
      <div class="lib-body"><h3>${i.name}</h3><p>${i.desc}</p><div class="lib-tags"><i>👥 ${playersLabel(i)}</i>${(LIB_TAGS[g] || []).map(t => `<i>${t}</i>`).join("")}</div></div>
    </div>`).join("");
  const solo = $("soloLibrary"); if (solo) solo.innerHTML = candyLibCard() + soloLibCards();
}
function soloRecordText(g) {
  let r = {}; try { r = JSON.parse(localStorage.getItem("gameZoneSoloRecords")) || {}; } catch (e) {}
  if (g === "blocks") { const hi = Math.max(+localStorage.getItem("gameZoneBlockBest") || 0, r.blocks?.[0]?.score || 0); return hi ? "🏆 High score " + hi : "No score yet"; }
  const all = Object.values(r.sudoku || {}), n = all.reduce((a, x) => a + x.solved, 0);
  return n ? "🏆 " + n + " solved · fastest " + soloClock(Math.min(...all.map(x => x.best))) : "No record yet";
}
function soloClock(t) { return (t / 60 | 0) + ":" + String(t % 60).padStart(2, "0"); }
function soloLibCards() {
  return [["sudoku", "Sudoku", "4×4 and 9×9 puzzles with notes and hints.", "#1763a6", "#14263a", ""], ["blocks", "Block Puzzle", "Fit blocks and clear rows and columns.", "#8f7ae5", "#231b2e", "b"]].map(([g, name, desc, a, b, art]) =>
    `<div class="lib-card" data-game="${g}" role="button" tabindex="0" style="--g1:${a};--g2:${b}" onclick="openSolo('${g}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openSolo('${g}')}" aria-label="Play ${name}"><span class="lib-go">PLAY ▶</span><div class="lib-art"><div class="solo-art ${art}" aria-hidden="true"></div></div><div class="lib-body"><h3>${name}</h3><p>${desc}</p><p><b>${soloRecordText(g)}</b></p><div class="lib-tags"><i>1 player</i><i>Puzzle</i></div></div></div>`).join("");
}
// Candy Crush is a solo overlay (not a room game), so it gets its own card at the end of the library.
function candyLibCard() {
  return `<div class="lib-card" data-game="candy" role="button" tabindex="0" style="--g1:#ff4fa3;--g2:#8a5cff" onclick="openCandy()" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openCandy()}" aria-label="Play Candy Crush">
      <span class="lib-go">PLAY ▶</span>
      <div class="lib-art"><span class="lib-emoji" aria-hidden="true">🍬</span></div>
      <div class="lib-body"><h3>Candy Crush</h3><p>60 levels of match-3 puzzles. Play solo, no room needed.</p><div class="lib-tags"><i>👤 1 player</i><i>60 levels</i><i>Puzzle</i></div></div>
    </div>`;
}
// Tapping a game card opens the create-room dialog with that game already selected.
function quickCreate(g) { if (!socket.connected) return toast("Connecting to server. Try again."); if (!needName()) return; pendingPick = g; createRoom(); }
renderLibrary();
