// Quick Quiz: 10 questions, 15 seconds each. Client code for this game only.
const QUIZ_CATS = [["mix", "🎲", "Mixed"], ["gk", "🌍", "General"], ["india", "🇮🇳", "India"], ["sports", "🏅", "Sports"], ["tech", "💻", "Tech"], ["science", "🔬", "Science"]];
let quizPicked = -1, quizLastQ = -1;
const quizNow = () => Date.now() + (typeof clockSkew === "number" ? clockSkew : 0);

function renderQuiz(s) {
  const host = room.hostId === myId, box = $("gameContent");
  const board = () => { const list = room.players.map(p => ({ p, v: s.scores[p.id] || 0 })).sort((a, b) => b.v - a.v); return `<div class="qz-board">${list.map((x, i) => `<div class="${x.p.id === myId ? "me" : ""}"><span>${["🥇", "🥈", "🥉"][i] || i + 1}</span><b>${escapeHtml(x.p.name)}${s.reveal && s.reveal.gains[x.p.id] ? ` <em>+${s.reveal.gains[x.p.id]}</em>` : ""}</b><i>${x.v}</i></div>`).join("")}</div>`; };
  if (s.phase === "ready") {
    quizPicked = -1;
    box.innerHTML = `<div class="qz-ready"><div class="qz-hero">🧠</div><h3>Quick Quiz</h3><p class="muted">${s.total} questions · 15 seconds each · faster answers and streaks earn more points.</p>
      <button class="block" onclick="openTfi()">🎬 TFI / Tollywood Fan Quiz (solo)</button><div class="m-label">${tt("quiz_topic")}</div><div class="qz-cats">${QUIZ_CATS.map(([k, e, n]) => `<button class="${k === s.cat ? "on" : ""}" ${host ? "" : "disabled"} onclick="socket.emit('quiz:cat',{cat:'${k}'})"><span>${e}</span>${n}</button>`).join("")}</div>
      <div class="qz-players">${room.players.map(p => `<span class="chip">${escapeHtml(p.name)}</span>`).join("")}</div>
      ${host ? `<button class="green block" onclick="socket.emit('quiz:start',{cat:'${s.cat}'})">▶ ${tt("start_quiz")}${room.players.length < 2 ? " (solo)" : ""}</button>` : `<p class="muted">Waiting for the host to start…</p>`}</div>`;
    return;
  }
  if (s.phase === "over") {
    const list = room.players.map(p => ({ p, v: s.scores[p.id] || 0 })).sort((a, b) => b.v - a.v);
    box.innerHTML = `<div class="qz-ready"><div class="qz-hero">🏆</div><h3>${room.players.length > 1 ? escapeHtml(list[0].p.name) + " wins!" : "Quiz complete!"}</h3>${board()}${host ? `<button class="green block" onclick="socket.emit('quiz:again')">🔁 ${tt("play_again")}</button>` : `<p class="muted">Waiting for the host…</p>`}</div>`;
    return;
  }
  // question or reveal
  if (s.q !== quizLastQ) { quizLastQ = s.q; quizPicked = -1; }
  const q = s.question, rv = s.reveal, left = Math.max(0, s.deadline - quizNow()), total = s.limit || 15000;
  const mine = rv ? rv.picks[myId] : (quizPicked >= 0 ? quizPicked : undefined);
  const answeredN = s.answered.length;
  box.innerHTML = `<div class="qz-top"><b>Question ${s.q + 1}/${s.total}</b><span>${answeredN}/${room.players.filter(p => p.connected !== false).length} answered</span></div>
    <div class="qz-timer${rv ? " off" : ""}"><i style="animation-duration:${total}ms;animation-delay:-${Math.max(0, total - left)}ms"></i></div>
    <h3 class="qz-q">${escapeHtml(q.text)}</h3>
    <div class="qz-opts">${q.options.map((o, i) => { let cls = "qz-opt"; if (rv) { if (i === rv.correct) cls += " right"; else if (i === mine) cls += " wrong"; else cls += " dim"; } else if (i === mine) cls += " picked"; return `<button class="${cls}" ${rv || mine !== undefined ? "disabled" : ""} onclick="quizAnswer(${i})"><span>${"ABCD"[i]}</span>${escapeHtml(o)}</button>`; }).join("")}</div>
    ${rv ? `<p class="qz-msg">${mine === rv.correct ? "✅ Correct! +" + (rv.gains[myId] || 0) + (rv.streaks[myId] > 1 ? " · 🔥 " + rv.streaks[myId] + " in a row" : "") : mine === undefined ? "⏰ Time's up!" : "❌ Not this time"}</p>` : (mine !== undefined ? `<p class="qz-msg">Answer locked in. Waiting for others…</p>` : "")}
    ${board()}`;
}
function quizAnswer(i) { quizPicked = i; socket.emit("quiz:answer", { i }); const s = room.state; if (s && s.phase === "question") renderQuiz(s); }
