// Friends & community: tournament mode, quick chat, QR + WhatsApp invite, match rating.
// (Trust & safety additions live at the bottom of this file.)

// ---------- QR code made in the browser (works offline, no outside service) ----------
function localQr(text) { try { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createDataURL(5, 2); } catch (e) { return ""; } }
const _renderLobbyExtras = renderLobbyExtras;
renderLobbyExtras = function () {
  _renderLobbyExtras();
  try {
    const inv = $("inviteCard"); if (inv && room) {
      const link = inviteLink(), img = inv.querySelector("img"), qr = localQr(link);
      if (img && qr) { img.src = qr; img.removeAttribute("onerror"); img.width = 120; img.height = 120; }
      const row = inv.querySelector(".row");
      if (row && !row.querySelector(".wa")) row.insertAdjacentHTML("beforeend", `<button class="wa" onclick="shareWhatsApp()">💬 WhatsApp</button>`);
    }
    renderTourRow();
  } catch (e) { console.error("lobby extras", e); }
};
function shareWhatsApp() {
  if (!room) return;
  const text = `🎮 Join my game on Nandan Game Zone! Room code: ${room.code}\n${inviteLink()}`;
  window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
}

// ---------- quick chat phrases ----------
const QUICK_CHAT = ["GG 🤝", "Nice one! 👏", "Well played", "Hurry up ⏳", "One more? 🔁", "Oops 😅", "Let's go! 🔥", "Good luck 🍀"];
(function quickChat() {
  const form = document.querySelector("#chatPanel .chat-form"); if (!form || document.getElementById("chatQuick")) return;
  const q = document.createElement("div"); q.id = "chatQuick"; q.className = "chat-quick";
  q.innerHTML = QUICK_CHAT.map(t => `<button type="button">${t}</button>`).join("");
  q.addEventListener("click", e => { const b = e.target.closest("button"); if (b) socket.emit("chat:send", b.textContent); });
  form.parentNode.insertBefore(q, form);
})();

// ---------- tournament (a series of rounds, points add up, a champion is crowned) ----------
const TOUR_PTS = { 1: 10, 2: 6, 3: 3, 4: 1 };
function openTournament() {
  if (!room) return;
  const host = room.hostId === myId, s = room.series;
  openModal("tour", `<div class="m-emoji">🏆</div><h3>Tournament mode</h3><p>Play several rounds of the same game. Every round gives points (1st 10, 2nd 6, 3rd 3, 4th 1) and the player with the most points after the last round is crowned champion.</p>
    ${s ? `<div class="tour-live"><b>Round ${Math.min(s.played + 1, s.rounds)} of ${s.rounds}</b>${tourTable(s)}</div>` : ""}
    ${host ? `<div class="m-label">Rounds</div><div class="pick-row">${[0, 3, 5, 7].map(n => `<button class="pick${(s ? s.rounds : 0) === n ? " on" : ""}" onclick="setTournament(${n})"><span class="e">${n ? "🏆" : "⏹️"}</span>${n ? n + " rounds" : "Off"}</button>`).join("")}</div>` : `<p class="muted small">Only the host can start or stop a tournament.</p>`}
    <div class="m-actions"><button class="ghost" onclick="closeModal()">Close</button></div>`);
}
function setTournament(n) { socket.emit("series:set", { rounds: n }); closeModal(); toast(n ? "🏆 Tournament started: " + n + " rounds. Win rounds to collect points!" : "Tournament stopped."); }
function tourTable(s) {
  const rows = Object.entries(s.pts || {}).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return `<p class="muted small">No rounds played yet.</p>`;
  return `<div class="tour-table">${rows.map(([id, v], i) => `<div class="${id === myId ? "me" : ""}"><span>${["🥇", "🥈", "🥉"][i] || i + 1}</span><b>${escapeHtml((room.players.find(p => p.id === id) || {}).name || s.names[id] || "Player")}</b><em>${v} pts</em></div>`).join("")}</div>`;
}
function renderTourRow() {
  const rr = $("rulesRow"); if (!rr || !room || room.phase !== "lobby") return;
  const host = room.hostId === myId, s = room.series;
  if (!host && !s) return;
  let el = $("tourRow"); if (!el) { el = document.createElement("div"); el.id = "tourRow"; rr.parentNode.insertBefore(el, rr.nextSibling); }
  el.innerHTML = `<div class="m-label" style="margin-top:12px">🏆 ${tt("tournament")}</div><div class="row">${host ? [0, 3, 5, 7].map(n => `<button class="${(s ? s.rounds : 0) === n ? "green" : "secondary"}" style="min-height:38px;padding:4px 12px;font-size:13px" onclick="socket.emit('series:set',{rounds:${n}})">${n ? n + " rounds" : "Off"}</button>`).join("") : `<span class="chip">${s ? s.rounds + " rounds, " + s.played + " played" : "Off"}</span>`}</div>`;
}
function syncTourBtn() {
  const b = $("tourBtn"); if (!b) return;
  const show = !!(room && room.game && !spectating && (room.hostId === myId || room.series));
  b.classList.toggle("hidden", !show);
  const s = room && room.series; b.textContent = s ? (s.champion ? "🏆 Done" : "🏆 " + s.played + "/" + s.rounds) : "🏆";
}
function seriesReport(r) {
  if (!room || !room.series || room.hostId !== myId || room.series.champion) return;
  const n = room.players.length, pts = {};
  if (r.coop || r.draw) room.players.forEach(p => { pts[p.id] = 5; });
  else if (r.winners.length > 1 || room.game === "cricket") room.players.forEach(p => { pts[p.id] = r.winners.includes(p.id) ? 10 : 0; });
  else r.rows.forEach((x, i) => { pts[x.id] = TOUR_PTS[i + 1] || 0; });
  socket.emit("series:result", { key: r.key || (room.game + ":" + Date.now()), pts });
}
let champShown = null;
function paintTour() {
  const el = document.getElementById("tourBlock"); const s = room && room.series; if (!el || !s) return;
  const done = !!s.champion;
  el.innerHTML = `<div class="tour-box${done ? " done" : ""}"><b>${done ? "🏆 CHAMPION: " + escapeHtml(s.champion.name) + " (" + s.champion.pts + " pts)" : "🏆 Tournament · round " + s.played + " of " + s.rounds}</b>${tourTable(s)}${done && room.hostId === myId ? `<button class="green block" onclick="socket.emit('series:set',{rounds:${s.rounds}});closeModal()">🔁 New tournament</button>` : ""}</div>`;
  if (done && champShown !== s.startedAt) { champShown = s.startedAt; try { vfx.confetti(260); sfx.play("win"); sfx.haptic([100, 60, 200]); } catch (e) {} if (s.champion.id === myId) toast("🏆 YOU ARE THE TOURNAMENT CHAMPION!"); }
}
// ---------- decorate the result pop-up: tournament block + match rating ----------
const _showResult = showResult;
showResult = function (r) {
  _showResult(r);
  try {
    if (r.quiet) return;
    seriesReport(r);
    const box = document.querySelector("#modalBox .result-box"), act = box && box.querySelector(".m-actions"); if (!box || !act) return;
    if (!document.getElementById("tourBlock")) act.insertAdjacentHTML("beforebegin", `<div id="tourBlock"></div><div class="rate-row" id="rateRow"><small>${tt("rate_match")}</small><span>${[1, 2, 3, 4, 5].map(n => `<button type="button" onclick="rateMatch(${n})" aria-label="${n} stars">★</button>`).join("")}</span></div>`);
    paintTour();
    const mom = room.game === "cricket" ? cricketMom(r) : null;
    if (mom && !document.getElementById("momBox")) box.querySelector(".result-rows")?.insertAdjacentHTML("afterend", `<div class="mom-box" id="momBox"><span>⭐</span><div><small>${tt("mom")}</small><b>${escapeHtml(mom.name)}</b><em>${escapeHtml(mom.line)}</em></div></div>`);
  } catch (e) { console.error("result extras", e); }
};
function rateMatch(n) {
  const el = document.getElementById("rateRow"); if (el) el.innerHTML = `<small>Thanks for rating! ${"★".repeat(n)}${"☆".repeat(5 - n)}</small>`;
  try { eng.ratings = (eng.ratings || 0) + 1; saveEng(); } catch (e) {}
}
// run after the main handler has stored the new room data
socket.on("room:update", () => setTimeout(() => { syncTourBtn(); if (modalKey === "result") paintTour(); }, 0));
socket.on("room:joined", () => setTimeout(syncTourBtn, 0));
syncTourBtn();

// ---------- Man of the Match (cricket) ----------
function cricketMom(r) {
  const ps = room.state && room.state.pstats; if (!ps) return null;
  let best = null;
  for (const [id, p] of Object.entries(ps)) {
    const pl = room.players.find(x => x.id === id); if (!pl) continue;
    const score = p.runs + p.fours + p.sixes * 2 + p.wkts * 25 + (p.bowled ? Math.max(0, p.bowled * 1.2 - p.conc) : 0) + (r.winners.includes(id) ? 10 : 0);
    if (!best || score > best.score) best = { id, name: pl.name, score, p };
  }
  if (!best) return null;
  const p = best.p, bits = [];
  if (p.balls) bits.push(`${p.runs} (${p.balls})${p.sixes ? " · " + p.sixes + "×6" : ""}${p.fours ? " · " + p.fours + "×4" : ""}`);
  if (p.bowled) bits.push(`${p.wkts} wkt${p.wkts === 1 ? "" : "s"} for ${p.conc}`);
  return { name: best.name, line: bits.join(" · ") || "Great all-round effort" };
}

// =====================================================================
// TRUST & SAFETY: block and report players
// =====================================================================
const blockedIds = () => { try { return new Set(JSON.parse(localStorage.getItem("gameZoneBlocked") || "[]")); } catch (e) { return new Set(); } };
const isBlocked = id => blockedIds().has(id);
function setBlocked(id, on) {
  const s = blockedIds(); on ? s.add(id) : s.delete(id);
  localStorage.setItem("gameZoneBlocked", JSON.stringify([...s].slice(-60)));
  try { chatRender(); if (typeof renderLobby === "function") renderLobby(); else if (typeof renderRoom === "function") renderRoom(); } catch (e) {}
}
function blockPlayer(id) {
  const p = room && room.players.find(x => x.id === id); const was = isBlocked(id); setBlocked(id, !was);
  toast(was ? "Unblocked " + (p ? p.name : "player") : "🚫 Blocked " + (p ? p.name : "player") + ". Their chat and reactions are hidden for you.");
  closeModal(); try { renderGame && room && room.game && renderGame(); } catch (e) {}
}
const REPORT_REASONS = ["Rude or abusive chat", "Cheating or unfair play", "Inappropriate name or avatar", "Spamming", "Something else"];
function openReport(id) {
  const p = room && room.players.find(x => x.id === id); if (!p) return;
  openModal("report", `<div class="m-emoji">🚩</div><h3>Report ${escapeHtml(p.name)}</h3><p class="muted small">Tell us what happened. Reports are reviewed. You can also block this player so you do not see their chat.</p>
    <div class="rep-list">${REPORT_REASONS.map((r, i) => `<button class="secondary" onclick="sendReport('${id}',${i})">${r}</button>`).join("")}</div>
    <div class="m-actions"><button class="red" onclick="blockPlayer('${id}')">${isBlocked(id) ? "Unblock" : "🚫 Block this player"}</button><button class="ghost" onclick="closeModal()">Cancel</button></div>`);
}
function sendReport(id, i) {
  const p = room && room.players.find(x => x.id === id);
  socket.emit("report:player", { id, name: p ? p.name : "", why: REPORT_REASONS[i] });
  closeModal(); toast("✅ Thanks. Your report was sent.");
}
const _seatActions = seatActions;
seatActions = function (p) {
  const base = _seatActions(p);
  if (!room || p.id === myId || p.bot) return base;
  return base + `<button class="seat-act" onclick="openReport('${p.id}')" aria-label="Report ${escapeHtml(p.name)}" title="Report or block">🚩</button>`;
};
