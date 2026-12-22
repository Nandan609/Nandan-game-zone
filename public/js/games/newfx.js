// Cricket slow-motion replay, car ghost, space upgrades, Ludo and UNO animations.
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const fxEl = (parent, html, css) => { const d = document.createElement("div"); d.innerHTML = html; d.style.cssText = css; parent.appendChild(d); return d; };
const PILL = "border:0;border-radius:99px;padding:8px 14px;font-weight:700;cursor:pointer;background:#fff;color:#111";

// ---- Cricket ----
let slowLast = null, slowTimer = 0;
function slowStop() { clearTimeout(slowTimer); window.__slow = null; }
function slowStart(s) {
  slowStop(); window.__slow = { start: performance.now() };
  slowTimer = setTimeout(() => { window.__slow = null; if (room?.state === s) renderCricket(s); }, 9200);
  renderCricket(s);
}
function slowReplay(s, action) {
  const o = s.lastOutcome;
  if (action === "delivery" || s.pendingDelivery) { slowStop(); slowLast = null; return action; }
  if (action === "shot" && !window.__slow && o && !o.drs) {
    slowLast = o.seq;
    if (o.wicket || o.runs >= 4) slowTimer = setTimeout(() => { if (room?.state?.lastOutcome?.seq === o.seq && !room.state.pendingDelivery) slowStart(room.state); }, 3900);
  }
  return window.__slow ? "shot" : action;
}
function slowUI(s) {
  const host = document.getElementById("cricket3D"), on = !!window.__slow;
  if (!host || s.pendingDelivery || slowLast === null || slowLast !== s.lastOutcome?.seq) return;
  const b = fxEl(host, `<button style="${PILL}">${on ? "Slow motion · Skip" : "Watch in slow motion"}</button>`, "position:absolute;right:10px;top:56px;z-index:8");
  b.onclick = () => { if (on) { slowStop(); renderCricket(room.state); } else slowStart(room.state); };
}

// ---- Car ghost: your best run on each track, saved on this device ----
let ghostRun = null;
function carGhost(s, d, lane, now) {
  if (s.garage || s.countdown > 0) { ghostRun = null; return null; }
  const key = `gzGhost:${s.level || 0}:${s.finishDistance}`;
  if (!ghostRun) {
    if (d > 40) return null;   // joined mid-race: not a full run
    let best = null; try { best = JSON.parse(localStorage.getItem(key)); } catch (e) {}
    ghostRun = { t0: now, path: [], best, done: false };
  }
  const g = ghostRun, i = Math.floor((now - g.t0) / 100);
  if (!g.done && !s.over) while (g.path.length <= i) g.path.push([Math.round(d), Math.round((lane ?? 1.5) * 10) / 10]);
  if (!g.done && d >= s.finishDistance) {
    g.done = true;
    if (!g.best || g.path.length < g.best.length) try { localStorage.setItem(key, JSON.stringify(g.path)); toast("👻 New best run saved as your ghost"); } catch (e) {}
  }
  const p = g.best && g.best[i];
  return p ? { d: p[0], lane: p[1], time: (g.best.length / 10).toFixed(1) } : null;
}

// ---- Space upgrades ----
function spaceUpgradeUI(me, s) {
  const wrap = document.querySelector(".sp-wrap"); let box = document.getElementById("spUp");
  if (!wrap || !me?.pick || !me.alive || s.over) { box?.remove(); return; }
  if (box) return;
  box = fxEl(wrap, `<b style="width:100%;text-align:center">Boss down! Pick an upgrade</b>` + [["cannon", "Extra cannons"], ["hull", "Repair + shield"], ["reactor", "Faster Nova"]].map(([k, l]) => `<button data-k="${k}" style="${PILL}">${l}</button>`).join(""), "display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding:10px");
  box.id = "spUp"; wrap.prepend(box);
  box.onclick = e => { const k = e.target.dataset.k; if (k) socket.emit("space:upgrade", k); };
}

// ---- Shared burst ----
function burst(x, y, chars, n = 14) {
  if (calm()) return;
  for (let i = 0; i < n; i++) {
    const d = fxEl(document.body, chars[i % chars.length], `position:fixed;left:${x}px;top:${y}px;z-index:999;pointer-events:none;font-size:20px`), a = i / n * 6.28;
    d.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${Math.cos(a) * 90}px,${Math.sin(a) * 90 + 30}px) rotate(300deg)`, opacity: 0 }], { duration: 900, easing: "ease-out" }).onfinish = () => d.remove();
  }
}
const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

// ---- Ludo: tokens hop, dice tumbles, captures and wins burst ----
const ludoBase = renderLudo; let ludoPrev = {};
renderLudo = function (s) {
  const tokens = () => [...document.querySelectorAll("#gameContent .ludo-piece, #gameContent .ludo-yard-token")];
  const old = {}; tokens().forEach(t => old[t.ariaLabel] = mid(t));
  ludoBase(s);
  tokens().forEach(t => {
    const a = old[t.ariaLabel]; if (!a || calm()) return;
    const b = mid(t), dx = a[0] - b[0], dy = a[1] - b[1]; if (Math.hypot(dx, dy) < 4) return;
    t.animate([{ translate: `${dx}px ${dy}px` }, { translate: `${dx / 2}px ${dy / 2 - 34}px`, scale: 1.5 }, { translate: "0 0", scale: 1 }], { duration: 480, easing: "ease-in-out" });
  });
  const die = document.querySelector(".ludo-dice"), cap = document.querySelector(".ludo-capture-pop");
  const capKey = JSON.stringify(s.captureEffect || null);
  if (die && s.dice && s.dice !== ludoPrev.dice && !calm()) die.animate([{ rotate: "0deg", scale: .5 }, { rotate: "720deg", scale: 1.35 }, { rotate: "720deg", scale: 1 }], { duration: 600 });
  if (cap && capKey !== ludoPrev.cap) burst(...mid(cap), ["💥", "⭐"]);
  if (s.winner && !ludoPrev.winner && die) burst(...mid(die), ["🎉", "🏆", "✨"], 28);
  ludoPrev = { dice: s.dice, cap: capKey, winner: s.winner };
};

// ---- UNO: played card flies to the pile, action cards announce themselves ----
const unoBase = renderUno; let unoFxSeen = null, unoWon = false;
renderUno = function (s) {
  unoBase(s);
  const lp = s.lastPlay, pile = document.querySelector("#gameContent .uno-center"), n = lp ? lp.n : 0;
  if (pile && lp && unoFxSeen !== null && n > unoFxSeen && !calm()) {
    const [x, y] = mid(pile), from = lp.id === myId ? innerHeight - y : -y;
    const f = fxEl(document.body, unoCard(lp.card), `position:fixed;left:${x}px;top:${y}px;z-index:999;pointer-events:none`);
    f.animate([{ transform: `translate(-50%,-50%) translateY(${from}px) rotate(-200deg) scale(1.3)` }, { transform: "translate(-50%,-50%) rotate(8deg)" }], { duration: 550, easing: "cubic-bezier(.2,.8,.3,1)" }).onfinish = () => f.remove();
    const v = String(lp.card.v).toLowerCase(), word = v.includes("4") && v.length > 1 ? "+4!" : /\+2|draw/.test(v) ? "+2!" : v.includes("skip") ? "Skipped!" : v.includes("rev") ? "Reverse!" : lp.card.c === "wild" ? "Wild!" : "";
    if (word) {
      const w = fxEl(document.body, word, `position:fixed;left:50%;top:38%;z-index:1000;pointer-events:none;font:900 56px system-ui;color:#fff;-webkit-text-stroke:3px #111;paint-order:stroke fill`);
      w.animate([{ transform: "translateX(-50%) scale(.2)", opacity: 0 }, { transform: "translateX(-50%) scale(1.2)", opacity: 1, offset: .25 }, { transform: "translateX(-50%) scale(1)", opacity: 0 }], { duration: 1200 }).onfinish = () => w.remove();
    }
  }
  if (s.winner && !unoWon && pile) burst(...mid(pile), ["🎉", "🏆", "✨"], 28);
  unoFxSeen = n; unoWon = !!s.winner;
};
