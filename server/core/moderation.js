// Abuse protection: profanity filter and simple rate limits.
const WORDS = ["fuck", "shit", "bitch", "asshole", "bastard", "dick", "cunt", "slut", "whore", "nigger", "madarchod", "bhenchod", "behenchod", "chutiya", "gandu", "randi", "harami", "pussy", "motherfucker", "wanker", "twat", "bollocks", "bhosdike", "bhosdi", "lauda", "bsdk"];
const LEET = { a: "@4", e: "3", i: "1!", o: "0", s: "$5", t: "7" };   // f*ck, sh1t, b!tch ...
const PATTERNS = WORDS.map(w => new RegExp(w.split("").map(ch => LEET[ch] ? "[" + ch + LEET[ch].replace(/[\\\]\^-]/g, "\\$&") + "]" : ch).join("[\\W_]*"), "gi"));

function censor(text) {
  let out = String(text ?? "");
  for (const re of PATTERNS) out = out.replace(re, m => "*".repeat(m.length));
  return out;
}

// Per-socket limiter: allows `limit` events per `windowMs` for each key.
function rateOk(socket, key, limit, windowMs) {
  const now = Date.now(), bucket = (socket.rl ||= {});
  const arr = (bucket[key] || []).filter(t => now - t < windowMs);
  if (arr.length >= limit) { bucket[key] = arr; return false; }
  arr.push(now); bucket[key] = arr;
  return true;
}

// Per-IP limiter (survives reconnects), cleaned up lazily.
const ipBuckets = new Map();
function ipRateOk(socket, key, limit, windowMs) {
  const ip = (socket.handshake && (socket.handshake.headers["x-forwarded-for"] || socket.handshake.address)) || "local";
  const k = key + "|" + String(ip).split(",")[0].trim(), now = Date.now();
  const arr = (ipBuckets.get(k) || []).filter(t => now - t < windowMs);
  if (arr.length >= limit) { ipBuckets.set(k, arr); return false; }
  arr.push(now); ipBuckets.set(k, arr);
  if (ipBuckets.size > 5000) for (const [kk, v] of ipBuckets) if (!v.length || now - v[v.length - 1] > windowMs) ipBuckets.delete(kk);
  return true;
}

module.exports = { censor, rateOk, ipRateOk };
