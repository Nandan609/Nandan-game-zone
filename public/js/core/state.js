// Shared client state and small helpers. Loaded first.
const socket = io();

let room = null;
let currentGame = null;
let renderedGame = null;

const $ = id => document.getElementById(id);

// One entry per game. `sizes` must match server/games/<id>.js.
const GAME_INFO = {
  cricket: { emoji: "🏏", name: "Cricket Championship", short: "Cricket", sizes: [2, 3, 4, 5, 6], mode: { 2: "1v1", 3: "2v1", 4: "2v2", 5: "3v2", 6: "3v3" }, g1: "#12a36b", g2: "#0b6b8f", desc: "3D stadium cricket. Teams are split automatically." },
  ludo:    { emoji: "🎲", name: "Ludo", short: "Ludo", sizes: [2, 3, 4], g1: "#e0475b", g2: "#f2994a", desc: "Roll, capture and race your tokens home." },
  car:     { emoji: "🏎️", name: "Car Racing", short: "Racing", sizes: [1, 2, 3, 4], mode: { 1: "Solo", 2: "Duo", 3: "3 players", 4: "4 players" }, g1: "#2f6bff", g2: "#7a3cff", desc: "Heavy traffic and lane changes." },
  space:   { emoji: "🚀", name: "Space Shooter", short: "Space", sizes: [1, 2, 3, 4], mode: { 1: "Solo", 2: "Co-op", 3: "Squad", 4: "Squad" }, g1: "#7a3cff", g2: "#d946ef", desc: "Team up and clear the waves together." },
  tic:     { emoji: "⭕", name: "Tic Tac Toe", short: "Tic Tac", sizes: [2], g1: "#0ea5a4", g2: "#2563eb", desc: "Classic X versus O." },
  uno:     { emoji: "🃏", name: "UNO", short: "UNO", sizes: [2, 3, 4, 5, 6], g1: "#e53935", g2: "#fbc02d", desc: "Skip, Reverse, +2 and Wild +4 cards. Say UNO!" },
  rps:     { emoji: "✊", name: "Rock Paper Scissors", short: "RPS", sizes: [2], g1: "#f59e0b", g2: "#ef4444", desc: "Pick your move. The highest move wins." }
};
const names = Object.fromEntries(Object.entries(GAME_INFO).map(([k, v]) => [k, v.name]));
const sizeLabel = (g, n) => GAME_INFO[g].mode ? GAME_INFO[g].mode[n] : n + " players";

// Persistent player identity
let myId = localStorage.getItem("gameZonePlayerId");
if (!myId) { myId = crypto.randomUUID(); localStorage.setItem("gameZonePlayerId", myId); }

function toast(msg) {
  $("toast").textContent = msg;
  setTimeout(() => { if ($("toast").textContent === msg) $("toast").textContent = ""; }, 4000);
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function playerName() { return $("playerName").value.trim() || "Player"; }
function playerProfile() {
  return {
    avatar: $("playerAvatar")?.value || localStorage.getItem("gameZoneAvatar") || "🚀",
    color: $("playerColor")?.value || localStorage.getItem("gameZoneColor") || "#5b7cff"
  };
}
function savePlayerName() {
  localStorage.setItem("gameZonePlayerName", playerName());
  const p = playerProfile(); localStorage.setItem("gameZoneAvatar", p.avatar); localStorage.setItem("gameZoneColor", p.color);
}

// ---- modal ----
let modalKey = null;
function openModal(key, html) { modalKey = key; $("modalBox").innerHTML = html; $("modal").classList.remove("hidden"); }
function closeModal() { modalKey = null; $("modal").classList.add("hidden"); $("modalBox").innerHTML = ""; }
