// Candy Crush extras: lives that refill over time, boosters (hammer / +5 moves / shuffle), end-of-level sweet bonus.
(function () {
  const MAX = 5, REFILL = 10 * 60000;
  const read = (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k) || "{}")); } catch (e) { return d; } };
  let lives = read("gameZoneCandyLives", { n: MAX, t: 0 }), boost = read("gameZoneCandyBoost", { hammer: 3, moves: 3, shuffle: 3 });
  const save = () => { localStorage.setItem("gameZoneCandyLives", JSON.stringify(lives)); localStorage.setItem("gameZoneCandyBoost", JSON.stringify(boost)); };
  function tickLives() {
    if (lives.n >= MAX) { lives.t = 0; return; }
    const now = Date.now(); if (!lives.t) lives.t = now;
    const gained = Math.floor((now - lives.t) / REFILL);
    if (gained > 0) { lives.n = Math.min(MAX, lives.n + gained); lives.t = lives.n >= MAX ? 0 : lives.t + gained * REFILL; save(); }
  }
  const nextIn = () => { const ms = Math.max(0, REFILL - (Date.now() - lives.t)); return Math.floor(ms / 60000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0"); };
  function hearts() { tickLives(); return "❤️".repeat(lives.n) + "🖤".repeat(MAX - lives.n) + (lives.n < MAX ? " (+1 in " + nextIn() + ")" : ""); }
  function paint() { const h = $("candyHint"); if (h && candy.open) h.textContent = (candy.cfg && !$("candyPlay").classList.contains("hidden") ? "Level " + candy.cfg.n + " · " : "") + hearts(); renderBoosters(); }
  function renderBoosters() {
    let bar = $("boostBar"); const foot = document.querySelector("#candyPlay .candy-foot"); if (!foot) return;
    if (!bar) { bar = document.createElement("div"); bar.id = "boostBar"; bar.className = "row"; bar.style.cssText = "justify-content:center;margin-bottom:8px"; foot.parentNode.insertBefore(bar, foot); }
    bar.innerHTML = [["hammer", "🔨 Hammer"], ["moves", "➕ 5 Moves"], ["shuffle", "🔀 Shuffle"]].map(([k, l]) => `<button class="secondary${candy.hammer && k === "hammer" ? " on" : ""}" ${boost[k] > 0 ? "" : "disabled"} onclick="candyBoost('${k}')" style="margin:2px;min-height:40px;padding:6px 12px;font-size:13px">${l} · ${boost[k]}</button>`).join("");
  }
  window.candyBoost = async function (kind) {
    if (!candy.game || candy.over || candy.busy || boost[kind] <= 0) return;
    const G = candy.game;
    if (kind === "moves") { G.moves += 5; boost.moves--; sfx.play("coin"); }
    else if (kind === "shuffle") { G.shuffle(); boost.shuffle--; sfx.play("flip"); }
    else if (kind === "hammer") { candy.hammer = !candy.hammer; if (candy.hammer) toast("Tap any candy to smash it."); candyRender(); renderBoosters(); return; }
    save(); candyRender(); renderBoosters();
  };
  async function useHammer(r, c) {
    const G = candy.game; if (!G.cell(r, c)) return;
    candy.hammer = false; candy.busy = true; boost.hammer--; save(); sfx.play("crash");
    let res = { clear: new Set([r + "," + c]), spawn: new Map() }, combo = 0;
    while (res && combo < 40) { combo++; candyRender(res.clear); await candySleep(260); G.commit(res, combo); candyRender(); await candySleep(330); res = G.matchStep(null); }
    G.endMove(); if (!G.hasMoves() && !G.isWin() && G.moves > 0) G.shuffle();
    candyRender(); renderBoosters(); candyFinish(); candy.busy = false;
  }
  document.addEventListener("pointerup", e => {
    if (!candy.hammer || !candy.open || candy.busy) return;
    const t = e.target.closest && e.target.closest("#candyBoard .ct"); if (!t) return;
    e.stopImmediatePropagation(); e.preventDefault(); useHammer(Number(t.dataset.r), Number(t.dataset.c));
  }, true);
  // wrap existing functions
  const _start = candyStart; candyStart = function (n) {
    tickLives();
    if (lives.n <= 0) { toast("No lives left! Next life in " + nextIn() + "."); paint(); return; }
    candy.hammer = false; _start(n); paint();
  };
  const _result = candyResult; candyResult = function (win, stars) {
    if (typeof fsLeave === "function") fsLeave();
    if (!win) { tickLives(); if (lives.n === MAX) lives.t = Date.now(); lives.n = Math.max(0, lives.n - 1); save(); toast("You lost a life ❤️"); }
    else if (stars === 3) { const k = ["hammer", "moves", "shuffle"][Math.floor(Math.random() * 3)]; boost[k]++; save(); setTimeout(() => toast("3 stars! You earned a free booster 🎁"), 600); }
    _result(win, stars); paint();
  };
  const _finish = candyFinish; candyFinish = function () {
    const G = candy.game;
    if (G && G.isWin() && !candy.over && G.moves > 0) { const bonus = G.moves * 50; G.score += bonus; candyBanner("Sweet bonus +" + bonus + "! 🍭"); vfx.confetti(60); }
    _finish();
  };
  const _map = candyShowMap; candyShowMap = function () { _map.apply(this, arguments); paint(); };
  const _open = openCandy; openCandy = function () { _open.apply(this, arguments); paint(); };
  setInterval(() => { if (candy.open) paint(); }, 15000);
})();
