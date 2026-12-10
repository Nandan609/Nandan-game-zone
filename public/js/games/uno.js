// UNO — client (2 to 6 players). The server only sends you your own cards.
let unoLastPlayN = 0, unoLastTurnId = null, unoPrevHand = new Set();
const UNO_SYM = { skip: "⊘", reverse: "⇄", draw2: "+2", wild: "★", wild4: "+4" };
const UNO_COLORS = { red: "Red", yellow: "Yellow", green: "Green", blue: "Blue" };
const UNO_ORDER = { red: 0, yellow: 1, green: 2, blue: 3, wild: 4 };
const unoFace = c => /^\d$/.test(c.v) ? c.v : UNO_SYM[c.v];

function unoCard(c, extra = "", attrs = "") {
  const f = unoFace(c);
  return `<button type="button" class="uno-card c-${c.c} ${extra}" ${attrs} aria-label="${c.c} ${c.v}"><span class="tl">${f}</span><span class="mid"><b>${f}</b></span><span class="br">${f}</span></button>`;
}
function unoJumpable(s, c) {            // house rule: identical card out of turn
  return !!(s.rules && s.rules.jumpIn && !s.winner && s.turnId !== myId && !s.challenge && !(s.pending > 0) && s.drawnId === null && c.c !== "wild" && c.c === s.top.c && c.v === s.top.v);
}
function unoCanPlay(s, c) {
  if (s.winner || s.challenge) return false;
  if (s.pending > 0) return !!(s.rules && s.rules.stack) && c.v === s.pendingType;
  if (s.drawnId !== null && c.id !== s.drawnId) return false;
  if (c.c === "wild") return c.v !== "wild4" || (s.rules && s.rules.challenge) || !s.me.some(x => x.c === s.color);
  return c.c === s.color || c.v === s.top.v;
}

function renderUno(s) {
  const mePl = s.order.find(p => p.id === myId);
  const isMine = s.turnId === myId && !s.winner;
  const turnPl = s.order.find(p => p.id === s.turnId);
  const hand = s.me.slice().sort((a, b) => (UNO_ORDER[a.c] - UNO_ORDER[b.c]) || String(a.v).localeCompare(String(b.v), undefined, { numeric: true }));

  // opponents, in the order they will play after me
  const myIdx = s.order.findIndex(p => p.id === myId);
  const others = [];
  for (let k = 1; k < s.order.length; k++) others.push(s.order[(myIdx + k) % s.order.length]);
  const opps = others.map(p => `<div class="uno-opp${p.id === s.turnId && !s.winner ? " turn" : ""}${p.away ? " away" : ""}">
      <span class="pts">${p.score ? p.score + " pts" : ""}</span>${p.count === 1 ? '<span class="tag">UNO!</span>' : ""}
      <b>${escapeHtml(p.name)}</b><div class="mini">${Array.from({ length: Math.min(p.count, 8) }, () => "<i></i>").join("")}</div>
      <small>${p.count} card${p.count === 1 ? "" : "s"}${p.away ? " · away" : ""}</small></div>`).join("");

  const fresh = s.lastPlay && s.lastPlay.n !== unoLastPlayN;
  const canDraw = isMine && s.drawnId === null && !s.challenge;
  const rulesTxt = s.rules ? [s.rules.stack && "stack +2/+4", s.rules.sevenZero && "7-0 swap", s.rules.jumpIn && "jump-in", s.rules.challenge && "challenge +4"].filter(Boolean).join(" · ") : "";
  const showUno = mePl && mePl.count <= 2 && !mePl.called && !s.winner;
  const urgent = s.unoPending === myId;
  const catchTarget = s.unoPending && s.unoPending !== myId ? s.order.find(p => p.id === s.unoPending) : null;

  const prev = document.querySelector(".uno-hand"), scroll = prev ? prev.scrollLeft : 0;
  let html = `<div class="uno-table">
    <div class="uno-opps">${opps}</div>
    <div class="uno-center">
      <button type="button" class="uno-card back draw${canDraw ? " glow" : ""}" onclick="unoDraw()" ${canDraw ? "" : "disabled"} aria-label="Draw a card"><span class="mid"><b>UNO</b></span><small>${s.pending > 0 ? "+" + s.pending : s.drawCount}</small></button>
      ${unoCard(s.top, fresh ? "fresh" : "", "disabled")}
      <div class="uno-dir"><span class="big">${s.dir === 1 ? "↻" : "↺"}</span><span class="dot col-${s.color}"></span><span>${UNO_COLORS[s.color]}</span></div>
    </div>
    ${s.winner ? "" : turnTimer(s.deadline, s.timerMs)}
    <div class="uno-status${isMine ? " mine" : ""}">${s.winner ? "" : isMine && s.challenge ? "Challenge the Wild Draw Four or accept the cards." : isMine && s.pending > 0 ? "Stack a " + (s.pendingType === "wild4" ? "Wild Draw Four" : "Draw Two") + " or draw " + s.pending + " cards." : isMine ? (s.drawnId !== null ? "You drew a playable card. Play it or keep it." : "Your turn! Play a card or draw.") : "Waiting for " + escapeHtml(turnPl ? turnPl.name : "player") + "…"}</div>
    <div class="uno-hint">${escapeHtml(s.message || "")}</div>
    ${rulesTxt ? `<div class="uno-hint">House rules: ${rulesTxt}</div>` : ""}
    ${s.winner ? "" : hostPower(s.turnId, turnPl ? turnPl.name : "")}
    <div class="uno-actions">
      ${showUno ? `<button class="uno-btn${urgent ? " urgent" : ""}" onclick="unoCall()">UNO!</button>` : ""}
      ${catchTarget ? `<button class="red" onclick="unoCatch()">🚨 Catch ${escapeHtml(catchTarget.name)}!</button>` : ""}
      ${isMine && s.drawnId !== null ? '<button class="secondary" onclick="unoKeep()">Keep card</button>' : ""}
      ${isMine && s.challenge ? '<button class="red" onclick="socket.emit(\'uno:challenge\',{yes:true})">⚖️ Challenge</button><button class="secondary" onclick="unoDraw()">Accept +4</button>' : ""}
      ${isMine && s.pending > 0 && !s.challenge ? `<button class="secondary" onclick="unoDraw()">Draw ${s.pending}</button>` : ""}
    </div>
    <div class="uno-hand mine">${hand.map(c => unoCard(c, (isMine ? (unoCanPlay(s, c) ? "ok" : "dim") : (unoJumpable(s, c) ? "ok" : "")) + (unoPrevHand.size && !unoPrevHand.has(c.id) ? " new" : ""), `onclick="unoTap(${c.id})"`)).join("")}</div>
    <div class="uno-hint">${hand.length} card${hand.length === 1 ? "" : "s"} in your hand</div>`;

  if (s.winner) {
    const w = s.order.find(p => p.id === s.winner);
    const rows = s.order.slice().sort((a, b) => b.score - a.score).map(p => `<div class="${p.id === s.winner ? "win" : ""}"><span>${p.id === s.winner ? "🏆 " : ""}${escapeHtml(p.name)}${p.id === myId ? " (you)" : ""}</span><b>${p.score} pts${p.id === s.winner ? " (+" + s.roundPoints + ")" : ""}</b></div>`).join("");
    html += `<div class="uno-over"><h2>${w && w.id === myId ? "🎉 You win the round!" : "🏆 " + escapeHtml(w ? w.name : "Winner") + " wins the round!"}</h2><p class="muted">+${s.roundPoints} points for the cards left in the other hands</p><div class="uno-board">${rows}</div>${room.hostId === myId ? '<button class="green" onclick="resetGame()">Deal next round</button>' : '<p class="muted">Waiting for the host to deal the next round…</p>'}</div>`;
  }
  html += "</div>";
  $("gameContent").innerHTML = html;
  unoAnimateDraws(s, others);
  const nh = document.querySelector(".uno-hand"); if (nh) nh.scrollLeft = scroll;

  // feedback: vibrate when it becomes my turn
  if (isMine && unoLastTurnId !== myId && navigator.vibrate) navigator.vibrate(80);
  unoLastTurnId = s.winner ? null : s.turnId;
  unoLastPlayN = s.lastPlay ? s.lastPlay.n : 0;
  unoPrevHand = new Set(s.me.map(c => c.id));
  $("gameStatus").textContent = s.winner ? "Round over" : (isMine ? "Your turn" : "UNO");
}

let unoSeen = null;
function unoAnimateDraws(s, others) {
  const now = { code: room.code, over: !!s.winner, n: Object.fromEntries(s.order.map(p => [p.id, p.count])) };
  const old = unoSeen; unoSeen = now;
  if (!old || old.over || old.code !== now.code) return;
  const diff = id => now.n[id] - (old.n[id] ?? now.n[id]);
  if (s.order.reduce((a, p) => a + diff(p.id), 0) < 1) return;   // 7-0 swaps are not draws
  const pile = document.querySelector(".uno-card.draw");
  s.order.forEach(p => {
    const n = diff(p.id);
    const to = p.id === myId ? document.querySelector(".uno-hand.mine") : document.querySelectorAll(".uno-opp")[others.findIndex(o => o.id === p.id)];
    if (n < 2 || !pile || !to) return;
    const a = pile.getBoundingClientRect(), b = to.getBoundingClientRect();
    const x = b.left + b.width / 2 - 24, y = b.top + b.height / 2 - 35;
    const add = (css, text) => { const e = document.createElement("div"); e.textContent = text; e.style.cssText = "position:fixed;z-index:9999;pointer-events:none;" + css; document.body.appendChild(e); return e; };
    add(`left:${x}px;top:${y}px;font:900 42px system-ui;color:#fff;text-shadow:0 3px 12px #000`, "+" + n)
      .animate([{ transform: "scale(.3)", opacity: 0 }, { transform: "scale(1.4)", opacity: 1, offset: .25 }, { transform: "translateY(-40px)", opacity: 0 }], { duration: 900 + n * 300 }).onfinish = e => e.target.effect.target.remove();
    for (let i = 0; i < n; i++) {
      const c = add(`left:${a.left}px;top:${a.top}px;width:48px;height:70px;border-radius:8px;border:3px solid #fff;background:#c62828;opacity:0`, "");
      c.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${x - a.left}px,${y - a.top}px) rotate(360deg)`, opacity: 1 }], { duration: 550, delay: i * 300, easing: "ease-in-out" }).onfinish = () => c.remove();
    }
    if (p.id === myId) to.querySelectorAll(".new").forEach((el, i) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 500 + i * 300, fill: "backwards" }));
  });
}

function unoTap(id) {
  const s = room && room.state; if (!s) return;
  const c = s.me.find(x => x.id === id); if (!c) return;
  if (s.winner) return toast("The round is over.");
  if (s.turnId !== myId) { if (unoJumpable(s, c)) return socket.emit("uno:jump", { cardId: id }); return toast("Wait for your turn."); }
  if (s.challenge) return toast("Challenge the Wild Draw Four, or press Accept.");
  if (!unoCanPlay(s, c)) {
    if (s.drawnId !== null && c.id !== s.drawnId) return toast("You can only play the card you just drew, or keep it.");
    return toast(c.v === "wild4" ? "Wild Draw Four only when you have no card of the current colour." : "That card does not match the colour or number.");
  }
  if (c.c === "wild") {
    openModal("unocolor", `<div class="m-emoji">🎨</div><h3>Choose a colour</h3><p>${c.v === "wild4" ? "The next player draws 4 cards and loses the turn." : "Pick the colour to play next."}</p>
      <div class="uno-colorpick">${Object.entries(UNO_COLORS).map(([k, n]) => `<button style="background:${{ red: "#e53935", yellow: "#e0a400", green: "#43a047", blue: "#1e88e5" }[k]}" onclick="unoPlay(${id},'${k}')">${n}</button>`).join("")}</div>
      <div class="m-actions"><button class="ghost" onclick="closeModal()">Cancel</button></div>`);
    return;
  }
  unoPlay(id);
}
function unoPlay(id, color) { closeModal(); socket.emit("uno:play", { cardId: id, color }); }
function unoDraw() { socket.emit("uno:draw"); }
function unoKeep() { socket.emit("uno:keep"); }
function unoCall() { socket.emit("uno:call"); }
function unoCatch() { socket.emit("uno:catch"); }
