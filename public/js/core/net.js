// Connection status: "reconnecting" bar, friendly page when the server is down, offline detection, PWA install.
(function () {
  const bar = document.createElement("div"); bar.id = "netBar"; bar.setAttribute("role", "status"); document.body.appendChild(bar);
  const down = document.createElement("div"); down.id = "netDown"; down.hidden = true;
  down.innerHTML = `<div class="box"><div class="big">📡</div><h2 data-i18n="down_title">We can't reach the game server</h2><p class="muted" data-i18n="down_text">It may be waking up (free hosting sleeps when nobody is playing). Your room is safe and we keep trying.</p><button onclick="location.reload()">Try again now</button></div>`;
  document.body.appendChild(down);
  let timer = null, wasDown = false;
  function lost() {
    bar.className = "show"; bar.innerHTML = "<i></i>" + (navigator.onLine ? "Reconnecting…" : "You are offline. Waiting for internet…");
    wasDown = true; clearTimeout(timer); timer = setTimeout(() => { down.hidden = false; }, 9000);
  }
  function back() {
    clearTimeout(timer); down.hidden = true;
    if (wasDown) { bar.className = "show ok"; bar.textContent = "✓ Back online"; setTimeout(() => { bar.className = ""; }, 1800); wasDown = false; }
  }
  socket.on("disconnect", lost); socket.on("connect_error", lost); socket.on("connect", back);
  addEventListener("offline", lost); addEventListener("online", () => { if (!socket.connected) socket.connect(); });
  // PWA
  if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  let installEvt = null;
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; });
  window.canInstall = () => !!installEvt;
  window.installApp = async () => { if (!installEvt) return; installEvt.prompt(); try { await installEvt.userChoice; } catch (e) {} installEvt = null; };
})();
