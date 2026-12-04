// Shared product polish: sound, profile continuity, reduced-motion preference and lightweight VFX.
let gameZoneAudio = null;
function soundEnabled() { return localStorage.getItem("gameZoneSound") !== "off"; }
function toggleSound() {
  const on = !soundEnabled();
  localStorage.setItem("gameZoneSound", on ? "on" : "off");
  const b = document.getElementById("soundBtn");
  if (b) { b.textContent = on ? "♫" : "♪̸"; b.classList.toggle("sound-off", !on); }
  if (on) playUiSound("tap");
  toast(on ? "Game sounds enabled" : "Game sounds muted");
}
function playUiSound(kind = "tap") {
  if (navigator.vibrate) navigator.vibrate(kind === "win" ? 28 : 8);
  if (!soundEnabled()) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    gameZoneAudio ||= new Ctx();
    if (gameZoneAudio.state === "suspended") gameZoneAudio.resume();
    const osc = gameZoneAudio.createOscillator(), gain = gameZoneAudio.createGain();
    const notes = { tap: 520, win: 880, error: 180, match: 660, dice: 430 };
    osc.type = kind === "error" ? "triangle" : "sine";
    osc.frequency.setValueAtTime(notes[kind] || 520, gameZoneAudio.currentTime);
    if (kind === "win") osc.frequency.exponentialRampToValueAtTime(1320, gameZoneAudio.currentTime + .18);
    gain.gain.setValueAtTime(.0001, gameZoneAudio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.075, gameZoneAudio.currentTime + .015);
    gain.gain.exponentialRampToValueAtTime(.0001, gameZoneAudio.currentTime + (kind === "win" ? .32 : .11));
    osc.connect(gain); gain.connect(gameZoneAudio.destination);
    osc.start(); osc.stop(gameZoneAudio.currentTime + .34);
  } catch (_) {}
}
document.addEventListener("click", e => {
  if (e.target.closest("button") && !e.target.closest("#soundBtn")) playUiSound("tap");
});
document.addEventListener("DOMContentLoaded", () => {
  const b = document.getElementById("soundBtn");
  if (b) { b.textContent = soundEnabled() ? "♫" : "♪̸"; b.classList.toggle("sound-off", !soundEnabled()); }
  const name = document.getElementById("playerName");
  if (name && !name.value) name.value = localStorage.getItem("gameZonePlayerName") || "";
  const avatar = document.getElementById("playerAvatar"), color = document.getElementById("playerColor");
  if (avatar) avatar.value = localStorage.getItem("gameZoneAvatar") || "🚀";
  if (color) color.value = localStorage.getItem("gameZoneColor") || "#5b7cff";
  const reduce = localStorage.getItem("gameZoneReduceMotion");
  if (reduce === "on" || (reduce === null && matchMedia("(prefers-reduced-motion: reduce)").matches)) document.documentElement.classList.add("reduce-motion");
});
function toggleReducedMotion() {
  const on = !document.documentElement.classList.contains("reduce-motion");
  document.documentElement.classList.toggle("reduce-motion", on);
  localStorage.setItem("gameZoneReduceMotion", on ? "on" : "off");
  toast(on ? "Reduced motion enabled" : "Full effects enabled");
}
