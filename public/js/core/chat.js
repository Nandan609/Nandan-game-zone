// Room chat (client)
const chat = { msgs: [], seen: new Set(), unread: 0, open: false, code: null };
const CHAT_EMOJIS = ["😀","😂","🤣","😍","😎","🥳","😮","😭","😡","🤝","👍","👏","🔥","🎉","🏆","🏏","🎲","🏎️","🚀","💪","🙏","❤️","😅","🤔"];
function chatUI(){
  const fab = $("chatFab"); if (!fab) return;
  if (!room) {
    chat.code = null; chat.msgs = []; chat.seen = new Set(); chat.unread = 0; chat.open = false;
    fab.hidden = true; $("chatPanel").hidden = true; document.body.classList.remove("chat-open");
    chatBadge(); return;
  }
  fab.hidden = false;
  if (chat.code !== room.code) { chat.code = room.code; chat.msgs = []; chat.seen = new Set(); chat.unread = 0; chatSync(); }
  $("chatSub").textContent = "Room " + room.code + " · " + room.players.length + " player" + (room.players.length === 1 ? "" : "s") + (room.chatMuted ? " · muted" : "");
  const mute = $("chatMuteBtn"); if (mute) { mute.hidden = room.hostId !== myId; mute.textContent = room.chatMuted ? "🔊" : "🔇"; mute.title = room.chatMuted ? "Unmute chat" : "Mute chat"; }
}
function chatSync(){
  socket.emit("chat:sync", list => {
    if (!Array.isArray(list)) return;
    list.forEach(m => { if (!chat.seen.has(m.id)) { chat.seen.add(m.id); chat.msgs.push(m); } });
    chat.msgs.sort((a, b) => a.t - b.t);
    chatRender();
  });
}
socket.on("chat:msg", m => {
  if (!room || chat.seen.has(m.id)) return;
  chat.seen.add(m.id); chat.msgs.push(m); if (chat.msgs.length > 100) chat.msgs.shift();
  if (!chat.open && m.pid !== myId) { chat.unread++; chatBadge(); }
  chatRender();
});
function chatBadge(){
  const b = $("chatBadge"), f = $("chatFab"); if (!b) return;
  b.textContent = chat.unread ? (chat.unread > 9 ? "9+" : String(chat.unread)) : "";
  f.classList.toggle("has-new", chat.unread > 0);
  f.setAttribute("aria-label", chat.unread ? chat.unread + " new messages. Open room chat" : "Open room chat");
}
function chatRender(){
  const list = $("chatList"); if (!list) return;
  const near = list.scrollHeight - list.scrollTop - list.clientHeight < 90;
  list.innerHTML = chat.msgs.length ? chat.msgs.map(m => `<div class="cm${m.pid === myId ? " me" : ""}">${m.pid === myId ? "" : "<b>" + escapeHtml(m.name) + "</b>"}<p>${escapeHtml(m.text)}</p><time>${new Date(m.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time></div>`).join("") : '<div class="chat-empty">No messages yet.<br>Say hi to your team! 👋</div>';
  if (near || chat.open) list.scrollTop = list.scrollHeight;
}
function toggleChat(){
  chat.open = !chat.open;
  $("chatPanel").hidden = !chat.open;
  document.body.classList.toggle("chat-open", chat.open);
  if (chat.open) { chat.unread = 0; chatBadge(); chatRender(); $("chatList").scrollTop = $("chatList").scrollHeight; setTimeout(() => $("chatInput").focus(), 60); }
}
function toggleChatMute(){ if (!room || room.hostId !== myId) return; socket.emit("chat:mute", !room.chatMuted); }
socket.on("chat:moderation", d => { if (room) room.chatMuted = !!d.muted; chatUI(); toast(d.muted ? "Host muted room chat." : "Room chat is open."); });
function chatSend(e){
  e.preventDefault();
  const inp = $("chatInput"), text = inp.value.trim();
  if (!text || !room) return false;
  socket.emit("chat:send", text);
  inp.value = ""; $("chatEmojis").hidden = true; inp.focus();
  return false;
}
function chatEmojiToggle(){
  const tray = $("chatEmojis");
  if (!tray.innerHTML) tray.innerHTML = CHAT_EMOJIS.map(e => `<button type="button" onclick="chatEmoji('${e}')">${e}</button>`).join("");
  tray.hidden = !tray.hidden;
}
function chatEmoji(e){
  const i = $("chatInput"), p = i.selectionStart ?? i.value.length;
  i.value = i.value.slice(0, p) + e + i.value.slice(i.selectionEnd ?? p); i.focus();
  i.setSelectionRange(p + e.length, p + e.length);
}
window.addEventListener("keydown", e => { if (e.key === "Escape" && chat.open) toggleChat(); });

