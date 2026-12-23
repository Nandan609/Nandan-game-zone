// Premium UI extras. Reads existing data only; never writes storage or changes game events.
(() => {
  const P = {
    "🏆":'<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v5M8 20h8"/>',
    "🎁":'<path d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C7 7 7 2 12 7c5-5 5 0 0 0"/>',
    "🌍":'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c4 4 4 14 0 18M12 3c-4 4-4 14 0 18"/>',
    "🔊":'<path d="M4 9h4l5-4v14l-5-4H4zM16 9c2 2 2 4 0 6"/>',
    "👤":'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-9 15-9 16 0"/>',
    "⚙":'<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"/>',
    "💬":'<path d="M4 5h16v11H9l-5 4z"/>', "👥":'<circle cx="9" cy="9" r="3"/><path d="M3 20c0-7 12-7 12 0M16 6a3 3 0 0 1 0 6M18 15c2 1 3 2 3 5"/>',
    "✕":'<path d="M6 6l12 12M18 6L6 18"/>', "▶":'<path d="M8 5l11 7-11 7z"/>'
  };
  const re = new RegExp("^\\s*(" + Object.keys(P).join("|") + ")\\uFE0F?\\s*");
  const UI = "button,h2,h3,.sw-ic,.hub-empty"; // chat and player text are left alone
  const swap = root => root.querySelectorAll(UI).forEach(el => {
    const n = el.firstChild, m = n && n.nodeType === 3 && n.nodeValue.match(re);
    if (!m) return;
    n.nodeValue = n.nodeValue.slice(m[0].length);
    el.insertAdjacentHTML("afterbegin", `<svg class="ui-ic" viewBox="0 0 24 24" aria-hidden="true">${P[m[1]]}</svg>`);
    if (m[1] === "✕") el.setAttribute("aria-label", "Close");
  });

  const hero = document.querySelector("#connect .hero");
  const dash = document.createElement("div"); dash.className = "dash";
  dash.innerHTML = '<div class="panel" id="dStats"></div><div class="panel" id="dDaily"></div><div class="panel" id="dLb"><h3>Leaderboard</h3><div class="skel"></div></div>';
  if (hero) hero.after(dash);
  const sum = o => Object.values(o || {}).reduce((a, b) => a + (+b || 0), 0);
  function paint() {
    if (!hero) return;
    const top = Object.entries(stats.played || {}).sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([g]) => `<button class="ghost" onclick="quickCreate('${escapeHtml(g)}')">${escapeHtml(GAME_INFO[g]?.name || g)}</button>`).join("");
    dash.querySelector("#dStats").innerHTML = `<h3>Your stats</h3><div class="nums"><span><b>${sum(stats.played)}</b>played</span><span><b>${sum(stats.wins)}</b>wins</span><span><b>${+stats.best || 0}</b>best streak</span></div><div class="row">${top || "Play a game to see your favourites here."}</div><button class="secondary" onclick="openProfile()">Profile and achievements</button>`;
    const ready = typeof dailyReady === "function" && dailyReady();
    dash.querySelector("#dDaily").innerHTML = `<h3>Daily reward</h3><p>${+profile.dayStreak || 0}-day streak</p><button ${ready ? "" : "disabled"} onclick="claimDaily()">${ready ? "Claim reward" : "Claimed today"}</button>`;
  }
  function board() {
    socket.emit("lb:get", { period: "week", game: "all", device: deviceId }, r => {
      const rows = (r?.top || []).slice(0, 3).map(x => `<div class="lb-row"><b>${+x.rank}</b> <span>${escapeHtml(String(x.name || "Player"))}</span></div>`).join("");
      dash.querySelector("#dLb").innerHTML = `<h3>This week’s leaders</h3>${rows || "<p>No scores yet this week.</p>"}<button class="ghost" onclick="openLeaderboard()">Full leaderboard</button>`;
    });
  }
  let queued = false;
  new MutationObserver(() => {
    if (queued) return; queued = true;
    requestAnimationFrame(() => { queued = false; swap(document.body); });
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  addEventListener("load", () => {
    swap(document.body);
    try { paint(); board(); } catch (e) { console.warn("dashboard", e); dash.remove(); return; }
    document.addEventListener("click", () => setTimeout(paint, 300));
  });
})();
