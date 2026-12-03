// Turn timers, host powers (nudge / skip) and the "your turn!" nudge alert. Used by Ludo and UNO.
let clockSkew = 0;                                   // server clock minus this device's clock
function syncClock(r) { if (r && r.serverTime) clockSkew = r.serverTime - Date.now(); }

// Countdown bar. `deadline` is a server timestamp, `total` the length of this timer in ms.
function turnTimer(deadline, total) {
  if (!deadline) return "";
  return `<div class="turn-timer" data-deadline="${deadline}" data-total="${total || 20000}"><i></i><span></span></div>`;
}
setInterval(() => {
  document.querySelectorAll(".turn-timer").forEach(el => {
    const total = Number(el.dataset.total), left = Math.max(0, Number(el.dataset.deadline) - (Date.now() + clockSkew));
    el.firstElementChild.style.width = Math.min(100, left / total * 100) + "%";
    el.lastElementChild.textContent = Math.ceil(left / 1000) + "s";
    el.classList.toggle("low", left < 6000);
  });
}, 200);

// Host-only buttons shown while another player is thinking (or has left the phone).
function hostPower(currentId, currentName) {
  if (!room || room.hostId !== myId || !currentId || currentId === myId) return "";
  const p = room.players.find(x => x.id === currentId);
  const away = p && p.connected === false;
  return `<div class="host-power"><span>👑 Host power${away ? " · " + escapeHtml(currentName) + " is offline" : ""}</span>
    <button class="secondary" onclick="hostNudge('${currentId}')">🔔 Nudge ${escapeHtml(currentName)}</button>
    <button class="red" onclick="hostSkip()">⏭ Skip turn</button></div>`;
}
function hostNudge(id) { socket.emit("game:nudge", { id }); }
function hostSkip() { socket.emit("game:host-skip"); }

// Shown on the phone of the player the host nudged.
function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.18].forEach(t => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.12, ctx.currentTime + t); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.12); });
  } catch (e) {}
}
function showNudge(by) {
  const el = $("nudgeBanner"); if (!el) return;
  el.innerHTML = `🔔 <b>${escapeHtml(by)}</b> is waiting for you. Make your move!`;
  el.hidden = false;
  if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 300]);
  beep();
  clearTimeout(showNudge.t);
  showNudge.t = setTimeout(() => { el.hidden = true; }, 7000);
}
