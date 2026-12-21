// Sound effects (synthesised, no files to download) + haptics. The mute switch is remembered.
const sfx = (() => {
  let ctx = null, muted = localStorage.getItem("gameZoneMuted") === "1", master = null, musicOn = localStorage.getItem("gameZoneMusic") === "1", musicTimer = null, musicGain = null, musicStep = 0;
  let volume = Math.max(0, Math.min(1, parseFloat(localStorage.getItem("gameZoneVol") || "0.8")));
  let haptics = localStorage.getItem("gameZoneHaptics") !== "0";
  const out = c => { if (!master) { master = c.createGain(); master.gain.value = volume; master.connect(c.destination); } return master; };
  const ac = () => {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };
  function tone(f, d, type = "sine", g = 0.13, at = 0, to) {
    const c = ac(); if (!c) return;
    const o = c.createOscillator(), v = c.createGain(), t = c.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(v); v.connect(out(c)); o.start(t); o.stop(t + d + 0.02);
  }
  function noise(d, g = 0.1, freq = 2000, at = 0) {
    const c = ac(); if (!c) return;
    const n = Math.floor(c.sampleRate * d), buf = c.createBuffer(1, n, c.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain(), t = c.currentTime + at;
    s.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; v.gain.value = g;
    s.connect(f); f.connect(v); v.connect(out(c)); s.start(t);
  }
  const lib = {
    click() { tone(540, 0.05, "triangle", 0.06); },
    pop() { tone(320, 0.09, "sine", 0.12, 0, 720); },
    dice() { for (let i = 0; i < 6; i++) noise(0.05, 0.12, 1500 + Math.random() * 1500, i * 0.06); tone(660, 0.12, "triangle", 0.1, 0.4); },
    card() { noise(0.1, 0.12, 3000); tone(240, 0.07, "triangle", 0.07, 0.03); },
    flip() { noise(0.14, 0.1, 2400); tone(500, 0.1, "triangle", 0.07, 0.05, 900); },
    turn() { tone(880, 0.1, "sine", 0.11); tone(1320, 0.14, "sine", 0.1, 0.1); },
    uno() { [700, 900, 1200].forEach((f, i) => tone(f, 0.12, "square", 0.07, i * 0.09)); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, "triangle", 0.13, i * 0.12)); tone(1319, 0.5, "sine", 0.1, 0.5); },
    lose() { [440, 370, 311, 247].forEach((f, i) => tone(f, 0.25, "sawtooth", 0.07, i * 0.14)); },
    coin() { tone(988, 0.08, "square", 0.07); tone(1319, 0.2, "square", 0.07, 0.08); },
    crash() { noise(0.35, 0.28, 400); tone(120, 0.3, "sawtooth", 0.1, 0, 40); },
    count() { tone(660, 0.18, "sine", 0.14); },
    go() { tone(990, 0.45, "triangle", 0.16); },
    error() { tone(200, 0.15, "sawtooth", 0.07); },
    cheer() { noise(0.8, 0.1, 900); },
    laser() { tone(1100, 0.09, "square", 0.035, 0, 260); },
    boom() { noise(0.4, 0.2, 320); tone(95, 0.35, "sawtooth", 0.09, 0, 34); },
    nova() { tone(160, 0.9, "sawtooth", 0.1, 0, 1400); noise(0.9, 0.18, 700); },
    warn() { tone(520, 0.18, "square", 0.07); tone(520, 0.18, "square", 0.07, 0.28); tone(520, 0.18, "square", 0.07, 0.56); }
  };
  // gentle background music: a slow pentatonic arpeggio over a four-chord loop (no files, made in the browser)
  const CHORDS = [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [164.8, 207.7, 246.9]];
  function musicTick() {
    const c = ac(); if (!c || muted || document.hidden) return;
    if (!musicGain) { musicGain = c.createGain(); musicGain.gain.value = 0.55; musicGain.connect(out(c)); }
    const ch = CHORDS[Math.floor(musicStep / 8) % 4], n = musicStep % 8, f = ch[[0, 1, 2, 1, 2, 1, 2, 1][n]] * (n % 4 === 3 ? 2 : 1);
    const t = c.currentTime, o = c.createOscillator(), v = c.createGain();
    o.type = "triangle"; o.frequency.value = f; v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(0.05, t + 0.05); v.gain.exponentialRampToValueAtTime(0.0008, t + 0.9);
    o.connect(v); v.connect(musicGain); o.start(t); o.stop(t + 1);
    if (n === 0) { const b = c.createOscillator(), bv = c.createGain(); b.type = "sine"; b.frequency.value = ch[0] / 2; bv.gain.setValueAtTime(0.0001, t); bv.gain.linearRampToValueAtTime(0.07, t + 0.1); bv.gain.exponentialRampToValueAtTime(0.0008, t + 3.2); b.connect(bv); bv.connect(musicGain); b.start(t); b.stop(t + 3.3); }
    musicStep++;
  }
  function musicApply() { clearInterval(musicTimer); musicTimer = null; if (musicOn && !muted) { musicTimer = setInterval(musicTick, 520); } }
  const BUZZ = { crash: [70], win: [60, 40, 120], lose: [180], boom: [45], coin: [18], turn: [22], error: [35], uno: [30, 30, 30], go: [50] };
  document.addEventListener("pointerdown", () => { ac(); musicApply(); }, { once: true });
  return {
    play(n) { if (muted || !lib[n]) return; try { lib[n](); if (BUZZ[n]) this.haptic(BUZZ[n]); } catch (e) {} },
    haptic(p) { if (haptics && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } },
    get volume() { return volume; }, get music() { return musicOn; }, get haptics() { return haptics; },
    setVolume(v) { volume = Math.max(0, Math.min(1, v)); localStorage.setItem("gameZoneVol", String(volume)); if (master) master.gain.value = volume; },
    setMusic(on) { musicOn = !!on; localStorage.setItem("gameZoneMusic", on ? "1" : "0"); if (on) ac(); musicApply(); },
    setHaptics(on) { haptics = !!on; localStorage.setItem("gameZoneHaptics", on ? "1" : "0"); if (on && navigator.vibrate) navigator.vibrate(30); },
    get muted() { return muted; },
    toggle() { muted = !muted; localStorage.setItem("gameZoneMuted", muted ? "1" : "0"); document.querySelectorAll(".sound-btn").forEach(b => b.classList.toggle("off", muted)); musicApply(); if (!muted) lib.pop(); return muted; }
  };
})();
document.addEventListener("click", e => { if (e.target.closest && e.target.closest("button:not(.sound-btn)")) sfx.play("click"); }, true);
