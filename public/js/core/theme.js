// Light / dark theme switch
function toggleTheme(){
  const t = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("gameZoneTheme", t); } catch (e) {}
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.content = t === "light" ? "#f2efff" : "#06040f";
}
