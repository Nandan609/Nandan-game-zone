// TFI / Tollywood quiz screen.
(() => {
  const CATS = [["","All categories"],["movie","Movie Mania"],["actor","Actors & Stars"],["director","Directors"],["music","Music & Songs"],["scene","Dialogues & Scenes"],["classic","Classic Tollywood"],["modern","Modern Tollywood"],["bts","Behind the Scenes"]];
  const MODES = [["classic","Classic","10 questions, 15 seconds each"],["speed","Speed","90 seconds, bonus under 5 seconds"],["endless","Endless","3 mistakes and you're out"],["daily","Daily","Same 10 for everyone, one try"]];
  const pick = { mode: "classic", cat: "", level: 0 };
  let box, timer, busy;
  const get = () => { try { return JSON.parse(localStorage.getItem("gameZoneTfi")) || {}; } catch (e) { return {}; } };
  const show = html => { box.innerHTML = `<div class="tfi-card"><button class="tfi-x" aria-label="Back to Quick Quiz">✕</button>${html}</div>`; box.querySelector(".tfi-x").onclick = close; };
  const close = () => { clearTimeout(timer); box.remove(); box = null; };
  const btn = (key, val, label, sub) => `<button data-k="${key}" data-v="${val}" class="${String(pick[key]) === String(val) ? "on" : ""}" aria-pressed="${String(pick[key]) === String(val)}">${label}${sub ? `<small>${sub}</small>` : ""}</button>`;
  function home(msg) {
    show(`<h2>TFI Fan Quiz</h2><p>How well do you know Telugu cinema? Best endless score: ${get().best || 0}</p>${msg ? `<p role="alert"><b>${escapeHtml(msg)}</b></p>` : ""}
      <div class="tfi-grid">${MODES.map(m => btn("mode", ...m)).join("")}</div>
      ${pick.mode === "daily" ? "" : `<h4>Category</h4><div class="tfi-grid">${CATS.map(c => btn("cat", ...c)).join("")}</div>`}
      ${pick.mode === "classic" || pick.mode === "speed" ? `<h4>Difficulty</h4><div class="tfi-grid">${["Mixed","Easy","Medium","Hard"].map((n, i) => btn("level", i, n)).join("")}</div>` : ""}
      <button class="tfi-go">Start quiz</button>`);
    box.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { pick[b.dataset.k] = b.dataset.v; home(); });
    box.querySelector(".tfi-go").onclick = e => { const b = e.currentTarget; b.disabled = true; b.textContent = "Starting…"; socket.timeout(8000).emit("tfi:start", pick, (err, r) => { if (box) err ? home("The quiz server did not reply. Refresh the page and try again.") : r.error ? home(r.error) : ask(r.question); }); };
  }
  function ask(q) {
    busy = false;
    show(`<p>${q.of ? `Question ${q.n} of ${q.of}` : `Question ${q.n}`} · ${q.cat} · Score ${q.score}${q.lives != null ? ` · Lives ${q.lives}` : ""}</p>
      <div class="tfi-bar"><i style="animation-duration:${q.limit}ms"></i></div><h3>${escapeHtml(q.text)}</h3>
      <div class="tfi-opts">${q.options.map((o, i) => `<button data-i="${i}"><span>${"ABCD"[i]}</span>${escapeHtml(o)}</button>`).join("")}</div><p class="tfi-msg" aria-live="polite"></p>`);
    box.querySelectorAll("[data-i]").forEach(b => b.onclick = () => answer(+b.dataset.i));
    clearTimeout(timer); timer = setTimeout(() => answer(-1), q.limit);
  }
  function answer(i) {
    if (busy || !box) return; busy = true; clearTimeout(timer);
    socket.emit("tfi:answer", { i }, r => {
      if (r.result) save(r.result);
      if (!box) return;
      const all = box.querySelectorAll("[data-i]");
      all.forEach(b => b.disabled = true);
      all[r.correct].classList.add("right"); if (!r.ok && all[i]) all[i].classList.add("wrong");
      box.querySelector(".tfi-msg").textContent = r.ok ? `Correct! +${r.gain}` : i < 0 ? "Time's up" : "Wrong answer";
      box.querySelector(".tfi-bar").style.visibility = "hidden";
      timer = setTimeout(() => r.result ? results(r.result) : ask(r.question), r.result || pick.mode !== "speed" ? 1400 : 500);
    });
  }
  function save(x) {
    const s = get(); s.right = (s.right || 0) + x.right;
    if (x.mode === "endless") s.best = Math.max(s.best || 0, x.score);
    try { localStorage.setItem("gameZoneTfi", JSON.stringify(s)); } catch (e) {}
    recordResult("quiz", x.accuracy >= 60, 1, 1, Math.round(x.score / 20));
  }
  function results(x) {
    show(`<h2>${x.score} points</h2><p>${x.right} correct, ${x.wrong} wrong of ${x.total} · ${x.accuracy}% accuracy · ${x.seconds}s</p>
      ${Object.entries(x.by).map(([n, [r, t]]) => `<div class="tfi-row"><span>${n}</span><b>${r}/${t}</b></div>`).join("")}
      <button class="tfi-go">Play again</button><button class="tfi-back">Return to Quick Quiz</button>`);
    box.querySelector(".tfi-go").onclick = () => home(); box.querySelector(".tfi-back").onclick = close;
  }
  window.openTfi = () => { box = document.createElement("div"); box.className = "tfi"; document.body.appendChild(box); home(); };
  [["tfi1","🎬","TFI Beginner",5],["tfi2","🍿","Movie Buff",25],["tfi3","🎞️","Tollywood Expert",100],["tfi4","👑","TFI Legend",300]]
    .forEach(([id, e, n, need]) => BADGES.push([id, e, n, `${need} correct TFI answers`, () => (get().right || 0) >= need]));
})();
