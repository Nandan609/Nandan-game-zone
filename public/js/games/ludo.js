// Ludo
// Client code for this game only. Shared helpers ($, socket, room, myId, toast, escapeHtml) come from js/core.

const ludoOffsets = { red: 0, blue: 13, green: 26, yellow: 39 };

const ludoPath = [
  [7,2],[7,3],[7,4],[7,5],[7,6],
  [6,7],[5,7],[4,7],[3,7],[2,7],[1,7],
  [1,8],[1,9],[2,9],[3,9],[4,9],[5,9],[6,9],
  [7,10],[7,11],[7,12],[7,13],[7,14],[7,15],
  [8,15],[9,15],[9,14],[9,13],[9,12],[9,11],[9,10],
  [10,9],[11,9],[12,9],[13,9],[14,9],[15,9],
  [15,8],[15,7],[14,7],[13,7],[12,7],[11,7],[10,7],
  [9,6],[9,5],[9,4],[9,3],[9,2],[9,1],
  [8,1],[7,1]
];
const ludoHomeLanes = {
  red:[[8,2],[8,3],[8,4],[8,5],[8,6],[8,7]],
  blue:[[2,8],[3,8],[4,8],[5,8],[6,8],[7,8]],
  green:[[8,14],[8,13],[8,12],[8,11],[8,10],[8,9]],
  yellow:[[14,8],[13,8],[12,8],[11,8],[10,8],[9,8]]
};
const ludoYards = {
  red:[[3,3],[3,5],[5,3],[5,5]],
  blue:[[3,11],[3,13],[5,11],[5,13]],
  green:[[11,11],[11,13],[13,11],[13,13]],
  yellow:[[11,3],[11,5],[13,3],[13,5]]
};
const ludoSafe = new Set([0,8,13,21,26,34,39,47]);
function renderLudo(s) {
  const currentId=s.turnOrder[s.turn];
  const current=s.players[currentId];
  const isMine=currentId===myId;
  const cells=[];
  const tokensAt={};
  const yardTokens={};
  for(const [id,p] of Object.entries(s.players)) p.tokens.forEach((pos,i)=>{
    let rc;
    if(pos===-1) rc=ludoYards[p.color][i];
    else if(pos<52) rc=ludoPath[(ludoOffsets[p.color]+pos)%52];
    else rc=ludoHomeLanes[p.color][Math.min(5,pos-52)];
    const key=rc.join(',');
    (pos===-1 ? (yardTokens[key] ||= []) : (tokensAt[key] ||= [])).push({id,i,color:p.color});
  });
  const piece=(t, yard=false)=>{
    const canUseYard = yard && s.dice === 6;
    const movable=t.id===myId && isMine && s.rolled && (yard ? canUseYard : true) && !s.moving;
    const cls=(yard?'ludo-yard-token':'ludo-piece') + (s.captureEffect?.playerId===t.id && s.captureEffect?.tokenIndex===t.i ? ' ludo-being-kicked' : '');
    const label=`${escapeHtml(s.players[t.id].name)} token ${t.i+1}`;
    return `<button type="button" class="${cls} ${t.color} ${movable?'movable':''}" ${movable?'':'disabled'} onclick="ludoMove(${t.i})" title="${label}" aria-label="${label}"><svg class="ludo-token-art" viewBox="0 0 100 110" aria-hidden="true"><path d="M50 5 C30 5 17 20 17 39 C17 55 28 66 40 70 L25 91 Q19 99 30 102 L70 102 Q81 99 75 91 L60 70 C72 66 83 55 83 39 C83 20 70 5 50 5Z" fill="currentColor"/><path d="M31 28 C34 17 42 13 50 13" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round"/></svg><span class="ludo-token-number">${t.i+1}</span></button>`;
  };
  const baseColor=(r,c)=>{
    if(r<=6&&c<=6)return 'red';
    if(r<=6&&c>=10)return 'blue';
    if(r>=10&&c>=10)return 'green';
    if(r>=10&&c<=6)return 'yellow';
    return '';
  };
  for(let r=1;r<=15;r++) for(let c=1;c<=15;c++){
    let cls='ludo-cell';
    const base=baseColor(r,c);
    if(base) cls+=' '+base;
    const pathIndex=ludoPath.findIndex(([rr,cc])=>rr===r&&cc===c);
    const sc=({0:'red',13:'blue',26:'green',39:'yellow'})[pathIndex];
    if(pathIndex>=0) cls='ludo-cell track'+(ludoSafe.has(pathIndex)?' safe':'')+(sc?' start-'+sc:'');
    if(r>=7&&r<=9&&c>=7&&c<=9) cls='ludo-cell';
    for(const color of Object.keys(ludoHomeLanes)){
      const li=ludoHomeLanes[color].findIndex(([rr,cc])=>rr===r&&cc===c);
      if(li>=0) cls = li<5 ? 'ludo-cell lane-'+color : 'ludo-cell goal-slot';
    }
    const key=r+','+c;
    const pieces=tokensAt[key]||[];
    let inner='';
    if(pieces.length) inner=pieces.map(t=>piece(t,false)).join('');
    cells.push(`<div class="${cls}" style="grid-row:${r};grid-column:${c}">${inner}</div>`);
  }
  const ludoHomeSlots = {
    red:{row:1,col:1}, blue:{row:1,col:10},
    green:{row:10,col:10}, yellow:{row:10,col:1}
  };
  const playersByColor = Object.entries(s.players).reduce((map,[id,p])=>{
    map[p.color]={id,player:p};
    return map;
  },{});
  // Always render four balanced corner panels. Empty corners are styled as
  // quiet waiting areas instead of exposing a large field of blank grid cells.
  const homes = Object.entries(ludoHomeSlots).map(([color,slot])=>{
    const entry=playersByColor[color];
    if(!entry){
      return `<div class="ludo-empty-home" style="grid-row:${slot.row}/span 6;grid-column:${slot.col}/span 6"><span class="ludo-empty-mark">＋</span><span class="ludo-empty-label">Open home</span><span class="ludo-empty-sub">Waiting for player</span></div>`;
    }
    const {id,player}=entry;
    const homeTokens=player.tokens.map((pos,i)=>pos===-1?piece({id,i,color:player.color},true):'').join('');
    return `<div class="ludo-home ${color}" style="grid-row:${slot.row}/span 6;grid-column:${slot.col}/span 6"><div class="ludo-home-inner">${homeTokens}</div></div>`;
  }).join('');
  const canRoll=isMine&&!s.rolled&&!s.winner&&!s.moving;
  $("gameContent").innerHTML=`
    <div class="ludo-controls">
      <h3>${current?escapeHtml(current.name):'Player'}'s turn</h3>
      ${s.winner?'':turnTimer(s.moving?0:s.deadline,s.timerMs)}
      ${s.winner?'':'<p class="muted" style="margin:0">'+(s.phase==='move'?'Pick a token':'Roll the dice')+(s.timerMs?' within '+Math.round(s.timerMs/1000)+'s':'')+' — or the game plays for you.</p>'}
      ${s.winner?'':hostPower(currentId,current?current.name:'')}
      <div class="ludo-dice">${s.dice||'🎲'}</div>
      <button type="button" id="ludoRollButton" class="green" onclick="ludoRoll()" ${canRoll?'':'disabled'}>ROLL DICE</button>
      <p>${escapeHtml(s.lastAction||'Roll the dice to start.')}</p>
      <p class="muted">${s.moving?'Moving token…':isMine?(s.rolled?'Select a highlighted token on the board (or a home token when you rolled 6).':'Your turn — roll the dice.'):'Waiting for '+escapeHtml(current?.name||'player')+'.'}</p>
    </div>
    <div class="ludo-board">${cells.join('')}<div class="ludo-center" style="grid-row:7/span 3;grid-column:7/span 3"></div>${homes}${s.captureEffect?`<div class="ludo-kick-hand" style="grid-row:8;grid-column:8">✋</div>`:''}</div>
    <div class="ludo-players">${Object.entries(s.players).map(([id,p])=>`<div class="ludo-player-card"><b style="color:${({red:'#e53935',blue:'#2563eb',green:'#16a34a',yellow:'#ca8a04'})[p.color]}">${p.color.toUpperCase()}</b><br>${escapeHtml(p.name)}<br>${p.tokens.filter(x=>x===57).length}/4 home</div>`).join('')}</div>
    ${s.captureEffect?`<div class="ludo-capture-pop">✋ <b>${escapeHtml(s.captureEffect.attackerName)}</b> kicked ${escapeHtml(s.captureEffect.victimName)}'s token back home!</div>`:''}
    ${s.winner?`<h2>🏆 ${escapeHtml(s.players[s.winner].name)} wins Ludo!</h2>`:''}`;
}
function ludoRoll(){
  if (!socket.connected) {
    toast("Not connected to the game server. Please wait and try again.");
    return;
  }
  if (!room || room.game !== "ludo") {
    toast("Ludo game is not active. Please rejoin the room.");
    return;
  }
  const state = room.state;
  const activePlayerId = state?.turnOrder?.[state.turn];
  if (activePlayerId !== myId) {
    toast("It is not your turn yet. Wait for your turn to roll.");
    return;
  }
  if (state.rolled) {
    toast("You already rolled. Select one of your tokens.");
    return;
  }
  const button = $("ludoRollButton");
  if (button) button.disabled = true;
  socket.emit("ludo:roll", result => {
    if (!result?.ok) {
      toast(result?.message || "The dice roll was not accepted. Please try again.");
      if (button && room?.state && room.state.turnOrder[room.state.turn] === myId && !room.state.rolled) button.disabled = false;
    }
  });
}
function ludoMove(i){socket.emit('ludo:move',i);}
