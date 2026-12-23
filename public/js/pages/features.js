// v4 features: result screen + rematch + series, sound/visual hooks, reactions, how-to cards,
// invite link + QR, host controls (kick / mute / computer players), report a problem, lazy cricket.

// ---------- on-demand loading (Cricket + three.js are only fetched when needed) ----------
const _loaded = {};
function loadScript(src) {
  return _loaded[src] || (_loaded[src] = new Promise((ok, bad) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { delete _loaded[src]; bad(new Error(src)); }; document.head.appendChild(s); }));
}
function ensureCricket() {
  return loadScript("https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js").then(() => loadScript("/js/games/cricket-models.js")).then(() => loadScript("/js/games/cricket-stadium.js")).then(() => loadScript("/js/games/cricket.js"));
}
function renderCricketLazy(s) {
  if (typeof renderCricket === "function") return renderCricket(s);
  $("gameContent").innerHTML = '<div class="panel" style="text-align:center"><div style="font-size:48px">🏏</div><p class="muted">Loading the 3D stadium…</p></div>';
  ensureCricket().then(() => { if (room && room.game === "cricket") renderGame(); }).catch(() => toast("Could not load the 3D engine. Check your internet connection."));
}

// ---------- results, rematch, series ----------
const series = {};
let lastResultKey = null;
const pname = id => (room.players.find(p => p.id === id) || {}).name || (room.state && room.state.players && room.state.players[id] && room.state.players[id].name) || "Player";
function computeResult() {
  if (!room || !room.game || !room.state) return null;
  const s = room.state, g = room.game;
  if (g === "tic" && (s.winnerId || s.draw)) return { key: "tic" + s.board.join("|"), title: s.winnerId ? pname(s.winnerId) + " wins!" : "It's a draw!", winners: s.winnerId ? [s.winnerId] : [], draw: !s.winnerId, rows: [] };
  if (g === "rps" && s.matchWinner) {
    const rows = room.players.map(p => ({ id: p.id, name: p.name, text: ((s.wins || {})[p.id] || 0) + " round wins" })).sort((a, b) => parseInt(b.text) - parseInt(a.text));
    return { key: "rps" + s.matchWinner + JSON.stringify(s.wins), title: pname(s.matchWinner) + " wins the match!", winners: [s.matchWinner], rows };
  }
  if (g === "ludo" && s.winner) {
    const rows = s.turnOrder.map(id => ({ id, name: pname(id), text: (s.players[id].tokens.filter(t => t === 57).length) + "/4 home" })).sort((a, b) => parseInt(b.text) - parseInt(a.text));
    const team = s.winnerTeam && s.winnerTeam.length > 1 ? s.winnerTeam : [s.winner];
    return { key: "ludo" + s.winner + s.turnOrder.length, title: team.length > 1 ? "Team " + team.map(pname).join(" & ") + " wins!" : pname(s.winner) + " wins Ludo!", winners: team, rows };
  }
  if (g === "car" && s.over) {
    const rows = Object.entries(s.players).map(([id, p]) => ({ id, name: pname(id), sc: p.finished ? 1e6 - (p.place || 9) : p.distance, text: p.finished ? "finished #" + (p.place || "") : Math.round(p.distance) + " m" })).sort((a, b) => b.sc - a.sc);
    const win = s.winner ? rows[0] : null;
    return { key: "car" + (s.winner || "") + rows.map(r => Math.round(r.sc)).join(","), title: win ? win.name + " wins the race!" : "Race over", winners: win && rows.length > 1 ? [win.id] : [], podium: rows.length > 1 ? rows.slice(0, 3) : null, rows, solo: rows.length === 1 };
  }
  if (g === "space" && s.over) {
    const rows = Object.entries(s.players).map(([id, p]) => ({ id, name: pname(id), text: p.score + " pts" + (p.alive ? "" : " · down") })).sort((a, b) => parseInt(b.text) - parseInt(a.text));
    const total = Object.values(s.players).reduce((a, p) => a + p.score, 0);
    const best = Math.max(total, Number(localStorage.getItem("gameZoneSpaceBest") || 0)); const isBest = total >= best && total > 0 && total > Number(localStorage.getItem("gameZoneSpaceBest") || 0);
    if (isBest) localStorage.setItem("gameZoneSpaceBest", String(total));
    return { key: "space" + total + rows.length, title: "Mission over · team score " + total + (isBest ? " 🏅 new best!" : " · best " + best), winners: [], coop: true, rows };
  }
  if (g === "uno" && s.winner) {
    const order = s.order.slice().sort((a, b) => (a.id === s.winner ? -1 : b.id === s.winner ? 1 : a.count - b.count));
    return { key: "uno" + s.winner + JSON.stringify(s.order.map(p => p.score)), title: pname(s.winner) + " wins the round!", winners: [s.winner], quiet: true, rows: order.map(p => ({ id: p.id, name: p.name, text: p.count + " cards left" })) };
  }
  if (g === "quiz" && s.over) {
    const rows = room.players.map(p => ({ id: p.id, name: p.name, v: (s.scores || {})[p.id] || 0 })).sort((a, b) => b.v - a.v).map(x => ({ id: x.id, name: x.name, text: x.v + " pts" }));
    if (rows.length === 1) return { key: "quiz" + JSON.stringify(s.scores), title: rows[0].text.replace(" pts", "") >= 1000 ? "Brilliant quiz!" : "Quiz complete!", winners: [rows[0].id], coop: true, rows };
    return { key: "quiz" + JSON.stringify(s.scores), title: rows[0].name + " wins the quiz!", winners: [rows[0].id], rows };
  }
  if (g === "cricket" && s.result) {
    const rows = [0, 1].map(i => ({ id: "t" + i, name: s.teamNames[i], text: s.runs[i] + "/" + s.wickets[i] }));
    const w = [0, 1].find(i => s.result.indexOf(s.teamNames[i] + " win") === 0);
    return { key: "cr" + s.result, title: s.result, winners: w === undefined ? [] : s.teams[w], draw: w === undefined, rows };
  }
  return null;
}
function checkResult() {
  const r = computeResult();
  if (!r) { if (lastResultKey !== null) { lastResultKey = null; if (modalKey === "result") closeModal(); } return; }
  if (r.key === lastResultKey) { if (modalKey === "result") refreshRematch(); return; }
  if (modalKey && modalKey !== "result") return;           // do not stack on another popup; retry on the next update
  lastResultKey = r.key;
  showResult(r);
}
function showResult(r) {
  const mine = r.winners.includes(myId), amIn = room.players.some(p => p.id === myId);
  // Points: 1st place earns the most, 2nd and 3rd less, the last place earns nothing. Draws and co-op missions pay a flat amount.
  let earned = 0, placeTxt = "";
  if (amIn) {
    const rowsIds = r.rows.map(x => x.id), idx = rowsIds.indexOf(myId), nPl = r.rows.length > 1 && idx >= 0 ? r.rows.length : 0;
    if (r.coop) { earned = recordResult(room.game, false, 1, 2, 50); placeTxt = "Mission reward"; }
    else if (r.draw) { earned = recordResult(room.game, false, 1, 2, 30); placeTxt = "Draw"; }
    else if (r.winners.length > 1 || room.game === "cricket") { earned = recordResult(room.game, mine, mine ? 1 : 2, 2); placeTxt = mine ? "Winning team" : "Losing team"; }
    else if (nPl) { const place = idx + 1; earned = recordResult(room.game, mine, place, nPl); placeTxt = ORDW[place - 1] + " of " + nPl; }
    else { earned = recordResult(room.game, mine, mine ? 1 : 2, 2); placeTxt = mine ? "Winner" : "Runner-up"; }
    if (amIn && typeof isGotd === "function" && isGotd(room.game) && earned) placeTxt += " · ⭐ 2× game of the day";
    if (amIn && window.__streakBonus) placeTxt += " · 🔥 " + stats.streak + "-win streak +" + window.__streakBonus;
  }
  window.__lastEarn = { earned, placeTxt };
  if (r.quiet) { if (earned) toast("💎 +" + earned + " gems · " + placeTxt); return; }
  const sk = room.code + ":" + room.game, sr = series[sk] || (series[sk] = { wins: {}, games: 0 });
  sr.games++; r.winners.forEach(w => { sr.wins[w] = (sr.wins[w] || 0) + 1; });
  const humans = room.players.filter(p => !p.bot);
  const serLine = sr.games > 1 && !r.coop && room.game !== "cricket" ? `<div class="result-series">Series after ${sr.games} games: ${room.players.map(p => escapeHtml(p.name) + " " + (sr.wins[p.id] || 0)).join(" – ")}</div>` : "";
  const podium = r.podium ? `<div class="podium">${["p2", "p1", "p3"].map((c, i) => { const row = r.podium[[1, 0, 2][i]]; return row ? `<div class="${c}">${["🥈", "🥇", "🥉"][i]}<br>${escapeHtml(row.name)}</div>` : ""; }).join("")}</div>` : "";
  const rows = r.rows.length ? `<div class="result-rows">${r.rows.map((x, i) => `<div class="${r.winners.includes(x.id) ? "win" : ""}"><span>${i + 1}</span><b>${escapeHtml(x.name)}${x.id === myId ? " (you)" : ""}</b><span>${escapeHtml(x.text)}</span></div>`).join("")}</div>` : "";
  const host = room.hostId === myId;
  sfx.play(mine || r.coop ? "win" : r.draw ? "coin" : "lose");
  if (mine || (r.coop && amIn)) { vfx.confetti(mine ? 180 : 90); sfx.haptic([80, 50, 160]); }
  openModal("result", `<div class="result-box"><div class="result-trophy">${mine ? "🏆" : r.draw ? "🤝" : r.coop ? "🚀" : "🏁"}</div><h2>${escapeHtml(r.title)}</h2><p class="muted">${mine ? "You won! Brilliant play." : r.draw ? "Nobody wins this one." : r.coop ? "Great teamwork." : "Better luck in the rematch."}</p>${amIn ? `<div class="pts-badge${earned ? "" : " zero"}"><span>💎</span><div><b>+${earned} gems</b><small>${escapeHtml(placeTxt)}</small></div></div>` : ""}${podium}${rows}${serLine}
    <div class="m-actions"><button class="green" id="rematchBtn" onclick="rematch()">🔁 Rematch</button>${host ? '<button class="secondary" onclick="closeModal();openChangeGame()">⇄ Change game</button>' : ""}<button class="ghost" onclick="closeModal();backToLobby()">← Back to lobby</button><button class="ghost" onclick="closeModal()">Close</button></div></div>`);
  refreshRematch(humans.length);
}
function refreshRematch() {
  const b = $("rematchBtn"); if (!b || !room) return;
  const humans = room.players.filter(p => !p.bot).length, votes = (room.rematch || []).length, mineVoted = (room.rematch || []).includes(myId);
  b.disabled = mineVoted; b.textContent = mineVoted ? "⏳ Waiting for others (" + votes + "/" + humans + ")" : humans > 1 && votes ? "🔁 Rematch (" + votes + "/" + humans + " ready)" : "🔁 Rematch";
}
function rematch() { socket.emit("game:rematch"); const b = $("rematchBtn"); if (b) { b.disabled = true; b.textContent = "⏳ Waiting…"; } }

// ---------- sound + haptic hooks driven by state changes ----------
const fxPrev = {};
function fxHooks() {
  const s = room.state, g = room.game, p = fxPrev[g] || (fxPrev[g] = {});
  try {
    if (g === "ludo") {
      const mine = !s.winner && s.turnOrder[s.turn] === myId;
      if (mine && !p.mine) { sfx.play("turn"); sfx.haptic(60); } p.mine = mine;
      if (s.rolled && !p.rolled) { sfx.play("dice"); window.__diceRoll = Date.now(); } p.rolled = s.rolled;
      if (s.captureEffect && !p.cap) { sfx.play("crash"); sfx.haptic([80, 40, 120]); } p.cap = !!s.captureEffect;
    } else if (g === "uno") {
      const mine = !s.winner && s.turnId === myId;
      if (mine && !p.mine) { sfx.play("turn"); } p.mine = mine;
      const n = s.lastPlay ? s.lastPlay.n : 0; if (n !== p.n && n) sfx.play("card"); p.n = n;
      if (/UNO!/.test(s.message || "") && s.message !== p.msg) sfx.play("uno"); p.msg = s.message;
    } else if (g === "tic") {
      const c = s.board.filter(Boolean).length; if (c > (p.c || 0)) sfx.play("pop"); p.c = c;
      const mine = s.winner === null && !s.draw && s.active[s.turn] === myId; if (mine && !p.mine) sfx.play("turn"); p.mine = mine;
    } else if (g === "rps") {
      if (s.results && !p.res) sfx.play("flip"); p.res = !!s.results;
    } else if (g === "car") {
      const me = s.players[myId];
      if (me) { if (me.collisions > (p.col || 0)) { sfx.play("crash"); sfx.haptic([100, 50, 150]); } p.col = me.collisions; }
      if (s.countdown !== undefined && s.countdown !== p.cd) { if (s.countdown > 0) sfx.play("count"); else if (p.cd > 0) sfx.play("go"); } p.cd = s.countdown;
    } else if (g === "space") {
      const me = s.players[myId];
      if (me) { if (me.health < (p.h === undefined ? 99 : p.h)) { sfx.play("crash"); sfx.haptic(120); } p.h = me.health; if (me.score > (p.sc || 0) && me.score % 50 === 0) sfx.play("coin"); p.sc = me.score; }
    }
  } catch (e) {}
}

// ---------- per-game touches after each draw ----------
const unoLog = [];
function afterDraw() {
  try {
    const g = room.game, s = room.state;
    if (g === "ludo") {
      const ids = Object.keys(s.players);
      document.querySelectorAll(".ludo-player-card").forEach((c, i) => {
        const id = ids[i], pl = room.players.find(p => p.id === id);
        if ((s.missed && s.missed[id] >= 2) || (pl && pl.connected === false)) c.insertAdjacentHTML("beforeend", ' <span class="badge warn">😴 away</span>');
        if (s.teams) { const t = s.teams.findIndex(x => x.includes(id)); c.insertAdjacentHTML("beforeend", ' <span class="badge">' + (t === 0 ? "Team A" : "Team B") + "</span>"); }
      });
      const rl = s.rules ? [!s.rules.needSix && "any roll leaves the yard", s.rules.doubleSix && "double-six bonus", s.rules.team && "team mode"].filter(Boolean).join(" · ") : "";
      if (rl && $("gameContent") && !$("ludoRules")) $("gameContent").insertAdjacentHTML("afterbegin", '<p id="ludoRules" class="muted small" style="margin:0 0 6px">House rules: ' + rl + "</p>");
      const d = document.querySelector(".ludo-dice");
      if (d) { if (Date.now() - (window.__diceRoll || 0) < 900) d.classList.add("rolling"); if (!s.winner && !s.rolled && s.turnOrder[s.turn] === myId) { d.onclick = () => ludoRoll(); d.setAttribute("title", "Tap to roll"); } }
    } else if (g === "car") {
      const st = $("myCarStatus");
      if (st && !$("tiltBtn")) st.insertAdjacentHTML("afterend", `<button id="tiltBtn" class="secondary" style="margin:6px 0" onclick="toggleTilt()">📱 ${tiltOn ? "Tilt steering: on" : "Tilt steering"}</button>`);
    } else if (g === "cricket") {
      const bar = document.querySelector(".stage-top > div:last-child");
      if (bar && !bar.querySelector(".score-btn")) bar.insertAdjacentHTML("afterbegin", '<button class="icon-btn score-btn" onclick="showScorecard()" aria-label="Scorecard">📋</button>');
    } else if (g === "uno") {
      if (s.message && unoLog[0] !== s.message) { unoLog.unshift(s.message); unoLog.length = Math.min(unoLog.length, 5); }
      const box = $("gameContent"); if (box && unoLog.length) box.insertAdjacentHTML("beforeend", '<div class="uno-log"><b>Recent plays</b>' + unoLog.map(m => "<div>" + escapeHtml(m) + "</div>").join("") + "</div>");
    }
  } catch (e) {}
}

// ---------- cricket scorecard ----------
function showScorecard() {
  const s = room && room.state; if (!s || room.game !== "cricket") return;
  const over = arr => { const o = []; for (let i = 0; i < arr.length; i += 6) o.push(arr.slice(i, i + 6)); return o; };
  const inn = (t, label) => { const hist = s.overHistory[t] || []; if (!hist.length && s.battingTeam !== t) return ""; return `<div class="m-label" style="margin-top:10px">${label}: ${escapeHtml(s.teamNames[t])} ${s.runs[t]}/${s.wickets[t]}</div>` + (over(hist).map((o, i) => `<div class="result-series" style="text-align:left">Over ${i + 1}: ${o.map(b => `<b>${b}</b>`).join(" · ")}</div>`).join("") || '<p class="muted small">No balls yet.</p>'); };
  const first = s.firstBat === undefined ? 0 : s.firstBat;
  openModal("scorecard", `<div class="m-emoji">📋</div><h3>Scorecard</h3><p>${s.toss && s.toss.stage === "done" ? "🪙 " + escapeHtml(s.teamNames[s.toss.winner]) + " won the toss and chose to " + s.toss.choice + " · " : ""}${s.overs || 2} overs${s.target ? " · target " + s.target : ""}</p><div style="text-align:left;max-height:50vh;overflow:auto">${inn(first, "1st innings")}${inn(1 - first, "2nd innings")}</div><div class="m-actions" style="margin-top:12px"><button class="green" onclick="closeModal()">Close</button></div>`);
}

// ---------- emoji reactions ----------
const REACTS = ["👍", "😂", "😮", "😡", "🔥", "👏", "🎉", "GG"];
function ensureReactBar() {
  if ($("reactBar")) return;
  const bar = document.createElement("div"); bar.id = "reactBar"; bar.className = "react-bar";
  bar.innerHTML = REACTS.map(e => `<button onclick="sendReact('${e}')" aria-label="React ${e}">${e}</button>`).join("");
  const seats = $("gameOpenSeats"); seats.parentNode.insertBefore(bar, seats);
}
function sendReact(e) { socket.emit("room:react", e); }
socket.on("room:react", d => { if (typeof isBlocked === "function" && isBlocked(d.pid)) return; vfx.floatEmoji(d.emoji, escapeHtml(d.name)); sfx.play("pop"); });

// ---------- how to play ----------
const HOWTO = {
  ludo: ["🎲|Roll the dice when it is your turn.", "6️⃣|You need a 6 to bring a token out of the yard.", "⚔️|Land on another player's token to send it home (safe squares ⭐ protect you).", "🏠|Get all four tokens home with the exact roll to win."],
  uno: ["🃏|Play a card that matches the colour or the number/symbol on the pile.", "🚫|Skip, Reverse, +2 and Wild +4 change the game. Wild +4 only when you have no card of the colour.", "📣|With one card left press UNO! before someone catches you.", "🏆|Empty your hand first to win the round."],
  tic: ["❌|Take turns placing X and O.", "➖|Get three in a row, a column or a diagonal.", "🤖|Playing alone? The host can add a computer player in the lobby."],
  quiz: ["🧠|The host picks a topic and starts the quiz.", "⏱️|Each question has 15 seconds. Answer fast: quicker correct answers earn more points.", "🔥|Answer correctly in a row for a streak bonus.", "🏆|After 10 questions the highest score wins. You can play alone too."],
  rps: ["✊|Everyone picks Rock, Paper or Scissors in secret.", "👀|Moves are revealed together. Rock beats Scissors, Scissors beats Paper, Paper beats Rock.", "➡️|The host starts the next round."],
  car: ["🚗|The host picks the vehicle for everyone and the level, then starts. Unlock more vehicles by levelling up or with gems.", "⬅️➡️|Swipe on the road, press the lane buttons, or press A / D (or ← / →) to change lanes yourself.", "⛽|Hold W (or ↑) for gas and S (or ↓) to brake. On phones use the buttons.", "🚧|Avoid traffic and other cars. Five crashes and you are out.", "🏁|First to the finish line wins. You can race alone too."],
  space: ["👈👉|Move left and right.", "🔫|Fire with the big red button (or space bar).", "❤️|You have 3 lives. Don't let enemies reach you.", "🤝|Play together for a team score, or fly solo."],
  cricket: ["🏏|Batters time the shot with the meter: green is perfect.", "🎯|Bowlers choose pace, line and length, then press Bowl.", "📱|On phones swipe on the field to play a shot.", "🏃|After a hit into the gap, press RUN (or R) for every run. With two batters both must press RUN. DIVE (or F) saves a tight run but can end in a run out.","🧤|Fielders chase and dive. Bowlers can take return catches.","🎬|Given out? The batting team can press REVIEW (or V) for DRS. Umpire signals every four, six and wicket.","🏆|Score more runs than the other team in your overs."]
};
function showHowTo(game) {
  const h = HOWTO[game]; if (!h) return;
  openModal("howto", `<div class="m-emoji">${GAME_INFO[game].emoji}</div><h3>How to play ${GAME_INFO[game].short}</h3><ul class="howto-steps">${h.map(x => { const [e, t] = x.split("|"); return `<li><b>${e}</b><span>${t}</span></li>`; }).join("")}</ul><div class="m-actions"><button class="green" onclick="closeModal()">Got it, let's play!</button></div>`);
}
function maybeHowTo(game) {
  if (!HOWTO[game] || modalKey) return;
  const k = "gameZoneHowto_" + game;
  if (!localStorage.getItem(k)) { localStorage.setItem(k, "1"); showHowTo(game); }
}

// ---------- invite link, QR, host controls ----------
const inviteLink = () => location.origin + "/?room=" + (room ? room.code : "");
function shareRoom() {
  if (!room) return;
  const text = "Join my Nandan Game Zone room " + room.code;
  if (navigator.share) navigator.share({ title: "Nandan Game Zone", text, url: inviteLink() }).catch(() => {});
  else copyRoomCode();
}
function copyRoomCode() {
  if (!room) return;
  const link = inviteLink();
  (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => toast("Invite link copied!")).catch(() => toast("Room code: " + room.code));
}
function avatarHtml(p, k) {
  const col = p.color || AV_COLORS[k % 6];
  const fr = p.frame && p.frame !== "none" ? " fr-" + String(p.frame).replace(/[^a-z]/g, "") : "";
  return `<span class="avatar emo${fr}" style="--av:${col}">${p.avatar || escapeHtml((p.name || "?").trim().charAt(0).toUpperCase())}${typeof accHtml === "function" ? accHtml(p.acc) : ""}</span>`;
}
function seatActions(p) {
  if (!room || room.hostId !== myId || p.id === myId) return "";
  if (p.bot) return `<button class="seat-act" onclick="socket.emit('room:remove-bot',{id:'${p.id}'})" aria-label="Remove computer player" title="Remove">✕</button>`;
  return `<button class="seat-act" onclick="socket.emit('room:mute',{id:'${p.id}',muted:${!p.muted}})" aria-label="${p.muted ? "Unmute" : "Mute"} ${escapeHtml(p.name)}" title="${p.muted ? "Unmute chat" : "Mute chat"}">${p.muted ? "🔇" : "💬"}</button><button class="seat-act" onclick="askKick('${p.id}')" aria-label="Remove ${escapeHtml(p.name)}" title="Remove from room">✕</button>`;
}
function askKick(id) {
  const p = room.players.find(x => x.id === id); if (!p) return;
  openModal("kick", `<div class="m-emoji">🚪</div><h3>Remove ${escapeHtml(p.name)}?</h3><p>They will be taken out of the room.</p><div class="m-actions"><button class="red" onclick="socket.emit('room:kick',{id:'${id}'});closeModal()">Yes, remove</button><button class="ghost" onclick="closeModal()">Cancel</button></div>`);
}
function renderLobbyExtras() {
  if (!room || !room.target) return;
  const isHost = room.hostId === myId, n = room.players.length, t = room.target;
  const bot = $("botRow");
  if (bot) bot.innerHTML = isHost && room.botOk && n < t.size && room.phase === "lobby" ? `<button class="secondary" onclick="socket.emit('room:add-bot')">🤖 Add computer player</button>` : "";
  const rr = $("rulesRow");
  if (rr) {
    const rules = room.rules || {}, keys = Object.keys(rules), LAB = { needSix: "Need a 6 to start", doubleSix: "Double-six bonus (12 steps)", team: "Team mode (4 players)", stack: "Stack +2 / +4", sevenZero: "7-0 swap", jumpIn: "Jump-in", challenge: "Challenge Wild +4", overs: "Overs" };
    rr.innerHTML = keys.length && room.phase === "lobby" ? `<div class="m-label" style="margin-top:12px">${isHost ? "House rules" : "House rules (set by host)"}</div><div class="row">${keys.map(k => {
      if (k === "overs") return `<span class="chip">${LAB[k]}: ${isHost ? [2, 5, 10, 20].map(o => `<button class="${o === rules[k] ? "green" : "secondary"}" style="min-height:32px;padding:2px 10px;margin:0 2px" onclick="socket.emit('room:rules',{overs:${o}})">${o}</button>`).join("") : "<b>" + rules[k] + "</b>"}</span>`;
      const on = !!rules[k]; if (k === "team" && room.target.size !== 4) return "";
      return isHost ? `<button class="${on ? "green" : "secondary"}" style="min-height:38px;padding:4px 12px;font-size:13px" onclick="socket.emit('room:rules',{${k}:${!on}})">${on ? "✓ " : ""}${LAB[k]}</button>` : `<span class="chip">${on ? "✓" : "✗"} ${LAB[k]}</span>`;
    }).join("")}</div>` : "";
  }
  const inv = $("inviteCard");
  if (inv) {
    const link = inviteLink();
    inv.innerHTML = `<img alt="QR code to join room ${room.code}" width="112" height="112" src="https://api.qrserver.com/v1/create-qr-code/?size=224x224&margin=2&data=${encodeURIComponent(link)}" onerror="this.remove()"><div class="link"><b>Invite friends</b><br>Scan the QR code or share this link:<br><span>${escapeHtml(link)}</span></div><div class="row"><button class="secondary" onclick="copyRoomCode()">📋 Copy link</button><button onclick="shareRoom()">📤 Share</button></div>`;
  }
}
socket.on("room:kicked", d => { leaveRoom(); toast((d && d.message) || "You were removed from the room."); });

// ---------- spectator mode ----------
let spectating = false;
function spectateRoom() {
  const c = ($("roomCode").value || "").trim();
  if (!c) { toast("Type the room code you want to watch."); $("roomCode").focus(); return; }
  socket.emit("room:spectate", { code: c });
}
socket.on("room:spectating", r => {
  spectating = true; room = r;
  $("connect").classList.add("hidden"); $("leaveBtn").hidden = false;
  if (room.game) renderGame(); else showLobby();
  spectatorBanner();
});
function spectatorBanner() {
  let b = $("specBanner");
  if (!spectating) { if (b) b.hidden = true; return; }
  if (!b) { b = document.createElement("div"); b.id = "specBanner"; b.className = "mid-banner"; document.body.appendChild(b); }
  b.hidden = false; b.textContent = "👀 You are watching this room. Leave and join with the code to play.";
}
const _leaveRoom = leaveRoom;
leaveRoom = function () { if (voice.on) voiceStop(); if (spectating) { socket.emit("room:unspectate"); spectating = false; spectatorBanner(); } _leaveRoom(); };
const _renderJoinRequests = renderJoinRequests;
renderJoinRequests = function () { _renderJoinRequests(); spectatorBanner(); };

// ---------- tilt steering (car) ----------
let tiltOn = false, tiltLast = 0;
function onTilt(e) {
  const g = e.gamma; if (g == null || Date.now() - tiltLast < 420) return;
  if (g < -14) { markActive(); carLane("left"); tiltLast = Date.now(); } else if (g > 14) { markActive(); carLane("right"); tiltLast = Date.now(); }
}
async function toggleTilt() {
  if (tiltOn) { removeEventListener("deviceorientation", onTilt); tiltOn = false; toast("Tilt steering off"); return; }
  try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) { const r = await DeviceOrientationEvent.requestPermission(); if (r !== "granted") return toast("Motion access was not allowed."); } } catch (e) {}
  if (!("DeviceOrientationEvent" in window)) return toast("Tilt is not supported on this device.");
  addEventListener("deviceorientation", onTilt); tiltOn = true; toast("Tilt your phone left or right to steer!");
}

// ---------- voice chat (WebRTC, peer to peer; the server only relays handshakes) ----------
const voice = { on: false, stream: null, peers: {}, muted: false };
const ICE = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
function voiceUI() { const b = $("voiceBtn"); if (b) b.textContent = voice.on ? (voice.muted ? "🔇 Mic muted" : "🎙️ Voice on") : "🎙️ Voice"; }
async function toggleVoice() {
  if (voice.on) { voiceStop(); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return toast("Voice chat needs a modern browser with HTTPS.");
  try { voice.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { return toast("Microphone access was not allowed."); }
  voice.on = true; voice.muted = false; socket.emit("voice:join"); voiceUI(); toast("Voice chat on. Tap again to leave. Long-press the button to mute.");
}
function voiceStop() {
  voice.on = false; socket.emit("voice:leave");
  Object.keys(voice.peers).forEach(voiceDrop);
  if (voice.stream) voice.stream.getTracks().forEach(t => t.stop()); voice.stream = null; voiceUI();
}
function voiceMute() { if (!voice.on) return; voice.muted = !voice.muted; voice.stream.getAudioTracks().forEach(t => t.enabled = !voice.muted); voiceUI(); }
function voiceDrop(id) { const p = voice.peers[id]; if (!p) return; try { p.pc.close(); } catch (e) {} if (p.el) p.el.remove(); delete voice.peers[id]; }
function voicePeer(id) {
  if (voice.peers[id]) return voice.peers[id];
  const pc = new RTCPeerConnection(ICE), el = document.createElement("audio"); el.autoplay = true; document.body.appendChild(el);
  voice.stream.getTracks().forEach(t => pc.addTrack(t, voice.stream));
  pc.ontrack = e => { el.srcObject = e.streams[0]; };
  pc.onicecandidate = e => { if (e.candidate) socket.emit("voice:signal", { to: id, data: { ice: e.candidate } }); };
  pc.onconnectionstatechange = () => { if (["failed", "closed"].includes(pc.connectionState)) voiceDrop(id); };
  return voice.peers[id] = { pc, el };
}
socket.on("voice:peer", async d => {                      // someone joined voice: we (already in voice) call them
  if (!voice.on) return;
  const p = voicePeer(d.id), offer = await p.pc.createOffer(); await p.pc.setLocalDescription(offer);
  socket.emit("voice:signal", { to: d.id, data: { sdp: p.pc.localDescription } });
});
socket.on("voice:signal", async ({ from, data }) => {
  if (!voice.on || !data) return;
  const p = voicePeer(from);
  try {
    if (data.sdp) {
      await p.pc.setRemoteDescription(data.sdp);
      if (data.sdp.type === "offer") { const ans = await p.pc.createAnswer(); await p.pc.setLocalDescription(ans); socket.emit("voice:signal", { to: from, data: { sdp: p.pc.localDescription } }); }
    } else if (data.ice) await p.pc.addIceCandidate(data.ice);
  } catch (e) {}
});
socket.on("voice:gone", d => voiceDrop(d.id));

// ---------- report a problem ----------
function openReport() {
  openModal("report", `<div class="m-emoji">🛠️</div><h3>Report a problem</h3><p>Tell us what went wrong. We read every report.</p><textarea id="reportText" rows="4" maxlength="800" placeholder="What happened?" style="width:100%;background:var(--field);color:var(--text);border:1.5px solid var(--line);border-radius:13px;padding:12px;font:inherit"></textarea><div class="m-actions" style="margin-top:12px"><button class="green" onclick="sendReport()">Send</button><button class="ghost" onclick="closeModal()">Cancel</button></div>`);
}
function sendReport() { const t = ($("reportText").value || "").trim(); if (!t) return toast("Please describe the problem."); socket.emit("report:send", { text: t, room: room ? room.code : null, game: room ? room.game : null, ua: navigator.userAgent.slice(0, 120) }); closeModal(); toast("Thank you! Report sent."); }

// ---------- start-up ----------
(function init() {
  applyLang(); renderProfileCard();
  const sb = document.createElement("button"); sb.className = "theme-btn sound-btn" + (sfx.muted ? " off" : ""); sb.setAttribute("aria-label", "Sound on or off"); sb.onclick = () => sfx.toggle();
  const top = document.querySelector(".top-actions"); if (top) top.prepend(sb);
  const pb = document.createElement("button"); pb.className = "theme-btn"; pb.setAttribute("aria-label", "Your profile"); pb.textContent = profile.avatar; pb.id = "profileBtn"; pb.onclick = openProfile; if (top) top.prepend(pb);
  const gb = document.querySelector("#game .game-bar");
  if (gb) { const vb = document.createElement("button"); vb.className = "ghost"; vb.id = "voiceBtn"; vb.textContent = "🎙️ Voice"; vb.onclick = toggleVoice; vb.oncontextmenu = e => { e.preventDefault(); voiceMute(); }; let lp; vb.onpointerdown = () => { lp = setTimeout(voiceMute, 650); }; vb.onpointerup = vb.onpointerleave = () => clearTimeout(lp); gb.appendChild(vb); }
  if (gb) { const hb = document.createElement("button"); hb.className = "ghost"; hb.textContent = "❓"; hb.setAttribute("aria-label", "How to play"); hb.onclick = () => showHowTo(currentGame); gb.appendChild(hb); }
  // invite link:  /?room=ABC123
  const code = new URLSearchParams(location.search).get("room");
  if (code) {
    $("roomCode").value = code.toUpperCase().slice(0, 6);
    const go = () => {
      const n = localStorage.getItem("gameZonePlayerName");
      if (n && !sessionStorage.getItem("gameZoneRoomCode")) { $("playerName").value = n; setTimeout(() => joinRoom(), 300); }
      else if (!n) { toast("Enter your name to join room " + $("roomCode").value); $("playerName").focus(); }
      history.replaceState(null, "", "/");
    };
    socket.connected ? go() : socket.once("connect", go);
  }
  const nm = localStorage.getItem("gameZonePlayerName"); if (nm && $("playerName") && !$("playerName").value) $("playerName").value = nm;
})();
