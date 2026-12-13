// Car Racing track: one deterministic road per level, used by BOTH the server (grip rule) and the browser (drawing).
// A track is a list of 6 m segments. Each segment has a curve (-12 .. +12) and a hill height.
//   |curve| 1-3  gentle bend    4-6  medium bend    7-9  hard corner    10-12  hairpin / U-turn
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CarTrack = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const SEG = 6;                       // metres per segment
  const BEND = [0.55, 0.7, 0.85, 1.0, 1.2, 1.0, 1.15, 1.3, 1.6, 1.9];   // how twisty each level is
  const cache = {};

  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const ease = (a, b, p) => a + (b - a) * (0.5 - Math.cos(p * Math.PI) / 2);

  function build(level, finish) {
    const total = Math.ceil(finish / SEG) + 200;
    const curves = new Float32Array(total), hills = new Float32Array(total), kinds = new Uint8Array(total);
    const r = rng(7919 + level * 1031);
    const B = BEND[level] || 1;
    let i = 0, last = 0, hadHair = false;

    // one corner: ease in, hold, ease out
    const corner = (c, enter, hold, leave, kind) => {
      for (let k = 0; k < enter && i < total; k++) { curves[i] = ease(last, c, k / enter); kinds[i++] = kind; }
      for (let k = 0; k < hold && i < total; k++) { curves[i] = c; kinds[i++] = kind; }
      for (let k = 0; k < leave && i < total; k++) { curves[i] = ease(c, 0, k / leave); kinds[i++] = kind; }
      last = 0;
    };
    const straight = n => { for (let k = 0; k < n && i < total; k++) { curves[i] = 0; kinds[i++] = 0; } last = 0; };
    const dir = () => (r() < 0.5 ? -1 : 1);

    straight(38);                                           // start grid
    while (i < total) {
      if (i > finish / SEG - 30) { straight(total - i); break; }   // calm run-in to the finish line
      const w = [9, 20, 22 * (0.6 + B * 0.4), 13 * B, 5 + 9 * B, 9 * B];
      if (!hadHair && i > 48) w[4] = 1000;                  // every level has at least one real U-turn early on
      let roll = r() * w.reduce((a, b) => a + b, 0), kind = 0;
      while (roll > w[kind] && kind < w.length - 1) { roll -= w[kind]; kind++; }
      const d = dir();
      if (kind === 0) straight(10 + Math.floor(r() * 22));
      else if (kind === 1) corner(d * (1.4 + r() * 1.8), 12, 14 + Math.floor(r() * 18), 12, 1);
      else if (kind === 2) corner(d * (3.8 + r() * 2.2), 10, 14 + Math.floor(r() * 14), 10, 2);
      else if (kind === 3) corner(d * (6.8 + r() * 2.4), 8, 14 + Math.floor(r() * 12), 8, 3);
      else if (kind === 4) { hadHair = true; corner(d * (10.4 + r() * 1.6), 7, 26 + Math.floor(r() * 10), 7, 4); straight(8); }
      else { corner(d * (4.2 + r() * 2.8), 9, 10, 4, 2); i = Math.max(0, i - 3); last = d * (4.2); corner(-d * (4.2 + r() * 2.8), 5, 10, 9, 2); }  // S-bend
      if (r() < 0.3) straight(5 + Math.floor(r() * 8));
    }
    // hills (flat at the start and at the finish)
    const amp = 520 + level * 90, p1 = r() * 6, p2 = r() * 6;
    for (let k = 0; k < total; k++) {
      const edge = Math.min(1, Math.max(0, (k - 30) / 40)) * Math.min(1, Math.max(0, (finish / SEG - k) / 30 + 0.2));
      hills[k] = (Math.sin(k / 43 + p1) + 0.55 * Math.sin(k / 19 + p2)) * amp * edge;
    }
    return { curves, hills, kinds, total };
  }

  function get(level, finish) {
    const key = level + ":" + finish;
    return cache[key] || (cache[key] = build(level, finish));
  }
  const clampI = (t, i) => (i < 0 ? 0 : i >= t.total ? t.total - 1 : i);
  const curveAt = (level, seg, finish) => { const t = get(level, finish); return t.curves[clampI(t, seg)]; };
  const hillAt = (level, seg, finish) => { const t = get(level, finish); return t.hills[clampI(t, seg)]; };
  const kindAt = (level, seg, finish) => { const t = get(level, finish); return t.kinds[clampI(t, seg)]; };
  // Safe speed (km/h) for a curve. Faster than this and the tyres lose grip.
  const safeSpeed = c => Math.max(70, 252 - 16 * Math.abs(c));

  // Top-down outline of the whole track for the mini map (heading turns with the curve).
  function outline(level, finish) {
    const t = get(level, finish), n = Math.ceil(finish / SEG), pts = [];
    let x = 0, y = 0, h = -Math.PI / 2;
    for (let k = 0; k <= n; k += 2) {
      for (let q = 0; q < 2; q++) { h += t.curves[clampI(t, k + q)] * 0.0085; x += Math.cos(h); y += Math.sin(h); }
      pts.push([x, y]);
    }
    return pts;
  }

  return { SEG, BEND, get, curveAt, hillAt, kindAt, safeSpeed, outline };
});
