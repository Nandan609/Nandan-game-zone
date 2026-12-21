// Polish: accessibility modes, loading screens with tips, smooth screen changes.
const a11y = k => localStorage.getItem("gameZoneA11y" + k) === "1";
function applyA11y() {
  const d = document.documentElement;
  d.classList.toggle("a-large", a11y("Large")); d.classList.toggle("a-cb", a11y("Cb")); d.classList.toggle("a-hc", a11y("Hc"));
}
function toggleA11y(k) { localStorage.setItem("gameZoneA11y" + k, a11y(k) ? "0" : "1"); applyA11y(); paintProfile(); }
applyA11y();

// ---------- tips ----------
const LOAD_TIPS = [
  "Win your first game each day for bonus gems.", "Finish all 3 daily missions to unlock a bonus spin.", "The game of the day pays double gems.",
  "In Cricket, press RUN together with your partner to take quick singles.", "Use NITRO on straight roads, not in bends.", "Level up to unlock new vehicles and rockets for free.",
  "Start a Tournament to play several rounds and crown a champion.", "Streaks pay extra: win 3 in a row for a gem bonus.", "Quick Quiz answers are worth more the faster you are.",
  "Share the room link on WhatsApp so friends can join in one tap.", "Turn on Car smooth mode in Settings if a race feels slow.", "Your season pass fills up with every gem you earn."
];
const randTip = () => LOAD_TIPS[Math.floor(Math.random() * LOAD_TIPS.length)];

// ---------- loading screen ----------
let loadEl = null, loadTimer = null;
function showLoading(label) {
  clearTimeout(loadTimer);
  loadTimer = setTimeout(() => {
    if (loadEl) return;
    loadEl = document.createElement("div"); loadEl.className = "load-screen"; loadEl.setAttribute("role", "status");
    loadEl.innerHTML = `<div class="ld-box"><div class="ld-spin"></div><b>${escapeHtml(label || "Loading…")}</b><p>💡 ${escapeHtml(randTip())}</p></div>`;
    document.body.appendChild(loadEl);
  }, 250);
}
function hideLoading() { clearTimeout(loadTimer); if (loadEl) { const e = loadEl; loadEl = null; e.classList.add("out"); setTimeout(() => e.remove(), 300); } }
// the 3D cricket engine is downloaded on demand: show a friendly screen while it loads
if (typeof ensureCricket === "function") {
  const _ens = ensureCricket;
  ensureCricket = function () { showLoading("Loading the 3D stadium…"); return _ens().then(r => { hideLoading(); return r; }, e => { hideLoading(); throw e; }); };
}
// tip on the intro splash
(function () { const sp = document.querySelector("#splash .splash-box"); if (sp && !sp.querySelector(".splash-tip")) sp.insertAdjacentHTML("beforeend", `<div class="splash-tip">💡 ${escapeHtml(randTip())}</div>`); })();

// switching language also refreshes the live strip, the hub buttons and the settings screen
const _setLang = setLang;
setLang = function (l) { _setLang(l); try { renderLive(); renderHubBar(); renderProfileCard(); if (modalKey === "profile") paintProfile(); } catch (e) {} };
applyLang();

// =====================================================================
// RELIABILITY: friendly reconnect screen inside a room, and a "waking up the server" page that keeps trying
// =====================================================================
(function () {
  let rc = null, rcTimer = null, rcTick = null, rcStart = 0;
  function showRc() {
    if (rc || !room) return;
    rcStart = Date.now();
    rc = document.createElement("div"); rc.className = "rc-overlay"; rc.setAttribute("role", "alert");
    rc.innerHTML = `<div class="rc-box"><div class="ld-spin"></div><b>${escapeHtml(tt("reconnecting"))}</b><p id="rcSub">We rejoin you automatically. Your game, score and seat are kept.</p></div>`;
    document.body.appendChild(rc);
    rcTick = setInterval(() => { const s = Math.round((Date.now() - rcStart) / 1000), e = document.getElementById("rcSub"); if (e) e.textContent = s < 8 ? "We rejoin you automatically. Your game, score and seat are kept." : "Still trying… (" + s + "s). Check your internet. You can also keep this page open and we will reconnect."; }, 1000);
  }
  function hideRc() { clearTimeout(rcTimer); clearInterval(rcTick); if (rc) { rc.remove(); rc = null; } }
  socket.on("disconnect", () => { clearTimeout(rcTimer); rcTimer = setTimeout(showRc, 1500); });
  socket.on("connect_error", () => { if (!rcTimer && room) rcTimer = setTimeout(showRc, 1500); });
  socket.on("connect", hideRc);

  // waking the server (free hosting sleeps): show progress and poll until it answers
  const down = document.getElementById("netDown"); if (!down) return;
  let poll = null, t0 = 0;
  function startWake() {
    if (poll) return; t0 = Date.now();
    const box = down.querySelector(".box"); if (box && !box.querySelector(".wake-bar")) box.querySelector("p").insertAdjacentHTML("afterend", `<div class="wake-bar"><i id="wakeFill"></i></div><small class="muted" id="wakeTxt"></small>`);
    const h2 = box && box.querySelector("h2"); if (h2) h2.textContent = tt("wake_title", h2.textContent);
    poll = setInterval(() => {
      const s = Math.round((Date.now() - t0) / 1000), f = document.getElementById("wakeFill"), tx = document.getElementById("wakeTxt");
      if (f) f.style.width = Math.min(95, 8 + s * 1.8) + "%"; if (tx) tx.textContent = "Waiting " + s + "s · this can take up to a minute the first time";
      if (s % 3 === 0) fetch("/api/status", { cache: "no-store" }).then(r => { if (r.ok && !socket.connected) socket.connect(); }).catch(() => {});
    }, 1000);
  }
  function stopWake() { clearInterval(poll); poll = null; }
  new MutationObserver(() => { down.hidden ? stopWake() : startWake(); }).observe(down, { attributes: true, attributeFilter: ["hidden"] });
})();
