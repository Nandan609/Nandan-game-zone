// Visual effects: confetti, floating background sparkles, button ripple, card tilt, floating emoji.
const vfx = (() => {
  const calm = () => document.body.classList.contains("calm") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  let cc = null, parts = [], raf = 0;
  function confetti(count = 150) {
    if (calm()) return;
    if (!cc) { cc = document.createElement("canvas"); cc.id = "confetti"; document.body.appendChild(cc); }
    cc.width = innerWidth; cc.height = innerHeight;
    const colors = ["#ffc53d", "#ff2e93", "#22d3ee", "#b6ff3b", "#a855f7", "#ffffff"];
    for (let i = 0; i < count; i++) parts.push({ x: cc.width / 2 + (Math.random() - .5) * 200, y: cc.height * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4, r: 4 + Math.random() * 5, c: colors[i % 6], rot: Math.random() * 6, vr: (Math.random() - .5) * .4, life: 140 + Math.random() * 60 });
    if (!raf) raf = requestAnimationFrame(step);
  }
  function step() {
    const x = cc.getContext("2d"); x.clearRect(0, 0, cc.width, cc.height);
    parts = parts.filter(p => p.life > 0 && p.y < cc.height + 20);
    for (const p of parts) { p.vy += .32; p.x += p.vx; p.y += p.vy; p.vx *= .99; p.rot += p.vr; p.life--; x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.fillStyle = p.c; x.globalAlpha = Math.min(1, p.life / 40); x.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); x.restore(); }
    raf = parts.length ? requestAnimationFrame(step) : 0;
    if (!raf) x.clearRect(0, 0, cc.width, cc.height);
  }
  function sparkles() {
    const c = document.createElement("canvas"); c.id = "fxCanvas"; document.body.prepend(c);
    const x = c.getContext("2d"), n = (navigator.hardwareConcurrency || 4) <= 2 ? 10 : 22; let dots = [];
    const size = () => { c.width = innerWidth; c.height = innerHeight; dots = Array.from({ length: n }, () => ({ x: Math.random() * c.width, y: Math.random() * c.height, r: .6 + Math.random() * 1.8, s: .1 + Math.random() * .35, p: Math.random() * 6 })); };
    size(); addEventListener("resize", size);
    let t = 0;
    (function loop() {
      const paused = document.hidden || calm() || document.body.dataset.screen === "game";   // no background sparkles while you play
      if (paused) { if (c.dataset.on === "1") { x.clearRect(0, 0, c.width, c.height); c.dataset.on = "0"; } }
      else {
        c.dataset.on = "1"; t += .016; x.clearRect(0, 0, c.width, c.height);
        const light = document.documentElement.dataset.theme === "light";
        for (const d of dots) { d.y -= d.s; if (d.y < -5) { d.y = c.height + 5; d.x = Math.random() * c.width; } x.globalAlpha = .25 + .5 * Math.abs(Math.sin(t + d.p)); x.fillStyle = light ? "#7c4dff" : "#9fe9ff"; x.beginPath(); x.arc(d.x, d.y, d.r, 0, 7); x.fill(); }
      }
      paused ? setTimeout(loop, 300) : requestAnimationFrame(loop);
    })();
  }
  document.addEventListener("pointerdown", e => {
    const b = e.target.closest && e.target.closest("button"); if (!b || b.disabled || calm()) return;
    const r = b.getBoundingClientRect(), s = document.createElement("span"), d = Math.max(r.width, r.height);
    s.className = "ripple"; s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    b.appendChild(s); setTimeout(() => s.remove(), 650);
  });
  document.addEventListener("pointermove", e => {
    if (e.pointerType === "touch" || calm()) return;
    const t = e.target.closest && e.target.closest(".game-card,.qm,.gal-item,.lib-card"); if (!t) return;
    const r = t.getBoundingClientRect();
    t.style.setProperty("--ry", ((e.clientX - r.left) / r.width - .5) * 8 + "deg"); t.style.setProperty("--rx", -((e.clientY - r.top) / r.height - .5) * 8 + "deg");
  });
  document.addEventListener("pointerout", e => { const t = e.target.closest && e.target.closest(".game-card,.qm,.gal-item,.lib-card"); if (t) { t.style.setProperty("--rx", "0deg"); t.style.setProperty("--ry", "0deg"); } });
  function floatEmoji(emoji, label) {
    const el = document.createElement("div"); el.className = "react-float";
    el.style.left = (10 + Math.random() * 70) + "vw"; el.innerHTML = emoji + (label ? `<small>${label}</small>` : "");
    document.body.appendChild(el); setTimeout(() => el.remove(), 2500);
  }
  if (localStorage.getItem("gameZoneCalm") === "1") document.body.classList.add("calm");
  sparkles();
  return { confetti, floatEmoji };
})();
