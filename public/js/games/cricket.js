// Cricket 3D (Three.js, 2 to 6 players)
// Client code for this game only. Shared helpers ($, socket, room, myId, toast, escapeHtml) come from js/core.

let cricketView = "bowling";
let cricketStyleSel = "fast", cricketAdvOpen = false;
const cricketKit = [{shirt:0x1d5fd6,pants:0x16398a,css:"#1d5fd6"},{shirt:0xf4c20d,pants:0xe0ad00,css:"#f4c20d"}];
function cricketPick(st){cricketStyleSel=st;document.querySelectorAll(".bowl-chip").forEach(b=>b.classList.toggle("active",b.dataset.st===st));}
function cricketGo(){cricketBowl(cricketStyleSel);}
function cricketFullscreen(){
  const el=$("game");
  try{
    if(document.fullscreenElement||document.webkitFullscreenElement){(document.exitFullscreen||document.webkitExitFullscreen).call(document);return;}
    const r=(el.requestFullscreen||el.webkitRequestFullscreen).call(el);
    Promise.resolve(r).then(()=>{if(screen.orientation&&screen.orientation.lock)screen.orientation.lock("landscape").catch(()=>{});}).catch(()=>{});
  }catch(e){toast("Full screen is not supported on this browser.");}
}
let cricket3DLastState = null;
let cricket3DFrame = null;
let cricketHeld = { forward:false, back:false, left:false, right:false };
function setCricketView(view){ cricketView=view; if(room?.state) renderCricket(room.state); }
function cricketSetTeam(team){
  const v=$("cricketMyTeam")?.value;
  socket.emit("cricket:team-name",{team,name:v});
}
function cricketSetTeams(){
  if(!room || room.hostId!==myId) return toast("Only the host can set team names.");
  socket.emit("cricket:team-names",[$("cricketTeamA")?.value,$("cricketTeamB")?.value]);
}
function cricketBowl(style){
  const pace=Number($("cricketPace")?.value||70);
  const line=$("cricketLine")?.value||"middle";
  const length=$("cricketLength")?.value||(style==="yorker"?"yorker":style==="bouncer"?"bouncer":"good");
  socket.emit("cricket:bowl",{style,pace,line,length});
}
function cricketShot(direction){
  const power=Number($("cricketShotPower")?.value||65);
  let timing=Number($("cricketTiming")?.value||72);
  const mt=window.__cricketMeter;
  if(mt){const x=((performance.now()-mt.start)/(2*mt.dur))%2,p=x>1?2-x:x;timing=Math.round(Math.max(0,Math.min(100,100-Math.abs(p-.5)*150)));}
  socket.emit("cricket:shot",{direction,power,timing,footwork:Object.keys(cricketHeld).filter(k=>cricketHeld[k])});window.__cricketMeter=null;
}
function cricketMove(key,down){
  if(!(key in cricketHeld)) return;
  cricketHeld[key]=down;
  const indicator=$("cricketFootwork");
  if(indicator) indicator.textContent=Object.keys(cricketHeld).filter(k=>cricketHeld[k]).join(" + ").toUpperCase()||"READY";
}
function cricketKeyboard(e,down){
  if(!room?.game||room.game!=="cricket")return;
  if(["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName))return;
  const k=e.key.toLowerCase();
  const map={arrowleft:"left",a:"left",arrowright:"right",d:"right",arrowup:"forward",w:"forward",arrowdown:"back",s:"back"};
  if(map[k]){e.preventDefault();cricketMove(map[k],down);}
  if(down&&!e.repeat){
    const shots={j:"cover",k:"straight",l:"pull",i:"loft", " ":"defend"};
    if(shots[k] && room.state?.pendingDelivery) cricketShot(shots[k]);
  }
}
window.addEventListener("keydown",e=>cricketKeyboard(e,true));
window.addEventListener("keyup",e=>cricketKeyboard(e,false));

function cricketSfx(kind){
  try{
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    const ac=window.__cricketAC||(window.__cricketAC=new AC());if(ac.state==="suspended")ac.resume();
    const t=ac.currentTime,out=ac.destination;
    if(kind==="hit"||kind==="stump"){
      const o=ac.createOscillator(),g=ac.createGain(),h=kind==="hit";o.type=h?"square":"triangle";
      o.frequency.setValueAtTime(h?950:300,t);o.frequency.exponentialRampToValueAtTime(h?110:60,t+.1);
      g.gain.setValueAtTime(.22,t);g.gain.exponentialRampToValueAtTime(.001,t+.14);o.connect(g);g.connect(out);o.start(t);o.stop(t+.15);
    }else{
      const len=Math.floor(ac.sampleRate*1.8),buf=ac.createBuffer(1,len,ac.sampleRate),d=buf.getChannelData(0);
      for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
      const src=ac.createBufferSource();src.buffer=buf;const f=ac.createBiquadFilter();f.type="bandpass";f.frequency.value=kind==="six"?900:650;f.Q.value=.5;
      const g=ac.createGain();g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(kind==="six"?.3:.2,t+.35);g.gain.exponentialRampToValueAtTime(.001,t+1.8);
      src.connect(f);f.connect(g);g.connect(out);src.start(t);
    }
  }catch(e){}
}
function cricketTextures(THREE,enc){
  if(window.__cricketTex)return window.__cricketTex;
  const mk=(w,h,draw)=>{const c=document.createElement("canvas");c.width=w;c.height=h;draw(c.getContext("2d"),w,h);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;if(enc)t.encoding=THREE.sRGBEncoding;return t;};
  const T={};
  T.grass=mk(256,256,(x,w,h)=>{x.fillStyle="#24934a";x.fillRect(0,0,w,h);x.fillStyle="#3bb862";x.fillRect(0,0,w,h/2);for(let i=0;i<2600;i++){x.fillStyle=Math.random()<.5?"#1a7a3a33":"#3ab86533";x.fillRect(Math.random()*w,Math.random()*h,2,3);}});
  T.pitch=mk(128,512,(x,w,h)=>{x.fillStyle="#d6c394";x.fillRect(0,0,w,h);[.07,.93].forEach(f=>{const gr=x.createRadialGradient(w/2,h*f,4,w/2,h*f,70);gr.addColorStop(0,"#8a6f45cc");gr.addColorStop(1,"#8a6f4500");x.fillStyle=gr;x.fillRect(0,h*f-80,w,160);});for(let i=0;i<900;i++){x.fillStyle=Math.random()<.5?"#b9996a44":"#e3d0a544";x.fillRect(Math.random()*w,Math.random()*h,3,2);}x.strokeStyle="#9a7e5244";for(let i=0;i<14;i++){x.beginPath();x.moveTo(Math.random()*w,Math.random()*h);x.lineTo(Math.random()*w,Math.random()*h);x.stroke();}});
  T.crowd=mk(256,128,(x,w,h)=>{x.fillStyle="#2a3a52";x.fillRect(0,0,w,h);const cs=["#e4bd72","#3e8fc4","#d95b55","#eeeeee","#54a66a","#8b5cf6","#f59e0b"];for(let r=0;r<16;r++)for(let c=0;c<64;c++){x.fillStyle="#1c2a3d";x.fillRect(c*4,r*8+5,4,3);x.fillStyle=cs[(Math.random()*cs.length)|0];x.beginPath();x.arc(c*4+2,r*8+3,1.9,0,7);x.fill();}});
  T.sky=mk(4,256,(x,w,h)=>{const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,"#2f78c8");g.addColorStop(.6,"#8ec3ea");g.addColorStop(1,"#d9ecf7");x.fillStyle=g;x.fillRect(0,0,w,h);});
  T.ads=mk(512,64,(x,w,h)=>{x.fillStyle="#0b2a4a";x.fillRect(0,0,w,h);x.fillStyle="#facc15";x.font="900 34px sans-serif";x.textBaseline="middle";x.fillText("NANDAN GAME ZONE",18,34);x.fillStyle="#fff";x.fillRect(w-12,0,12,h);});
  return window.__cricketTex=T;
}
function cricketMakePlayer(THREE,kit,x,z,role="fielder",faceY=0,num=0){
  const shirtColor=kit.shirt;
  const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=faceY;
  const M=(c,r=.8)=>new THREE.MeshStandardMaterial({color:c,roughness:r});
  const shirt=M(shirtColor,.7),skin=M(0xa9714a,.9),white=M(0xf4f4f0,.7);
  const pants=M(kit.pants,.85);
  const add=(geo,mt,px,py,pz,parent=g)=>{const m=new THREE.Mesh(geo,mt);m.position.set(px,py,pz);m.castShadow=true;parent.add(m);return m;};
  const limb=(parent,b,r,mt)=>{const d=new THREE.Vector3(...b),m=new THREE.Mesh(new THREE.CylinderGeometry(r*.8,r,d.length(),8),mt);m.position.copy(d).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.clone().normalize());m.castShadow=true;parent.add(m);};
  add(new THREE.CylinderGeometry(.33,.38,.9,12),shirt,0,1.4,0);
  if(num){const k=shirtColor+"_"+num,C=window.__cricketNums||(window.__cricketNums={});
    if(!C[k]){const c=document.createElement("canvas");c.width=c.height=64;const q=c.getContext("2d");q.fillStyle="#"+shirtColor.toString(16).padStart(6,"0");q.fillRect(0,0,64,64);q.fillStyle=shirtColor===0xf4c20d?"#10224d":"#ffffff";q.font="800 40px sans-serif";q.textAlign="center";q.textBaseline="middle";q.fillText(String(num),32,34);const tx=new THREE.CanvasTexture(c);if(window.__cricketRenderer&&"outputEncoding" in window.__cricketRenderer)tx.encoding=THREE.sRGBEncoding;C[k]=tx;}
    const pl=new THREE.Mesh(new THREE.PlaneGeometry(.36,.36),new THREE.MeshStandardMaterial({map:C[k],roughness:.7}));pl.position.set(0,1.5,-.375);pl.rotation.y=Math.PI;g.add(pl);}
  const head=new THREE.Group();head.position.set(0,1.97,0);g.add(head);
  add(new THREE.SphereGeometry(.22,14,12),skin,0,0,0,head);
  if(role==="batter"){
    add(new THREE.SphereGeometry(.27,14,10,0,Math.PI*2,0,Math.PI*.62),M(0x16324f,.5),0,.04,0,head);
    add(new THREE.BoxGeometry(.32,.16,.04),M(0x20262e,.6),0,-.06,.24,head);
  }else add(new THREE.SphereGeometry(.245,14,8,0,Math.PI*2,0,Math.PI/2),M(role==="umpire"?0x111827:role==="keeper"?0xf5f5f5:shirtColor,.7),0,.08,0,head);
  const hands=role==="batter"||role==="keeper"?M(0xf0f0ea,.6):skin,hr=role==="keeper"?.13:.075;
  const arm=s=>{const a=new THREE.Group();a.position.set(s*.34,1.72,0);g.add(a);limb(a,[s*.08,-.62,.02],.1,shirt);add(new THREE.SphereGeometry(hr,8,8),hands,s*.08,-.64,.02,a);return a;};
  const leftArm=arm(-1),rightArm=arm(1);
  const leg=s=>{const l=new THREE.Group();l.position.set(s*.16,1.0,0);g.add(l);limb(l,[s*.03,-.9,0],.13,pants);add(new THREE.BoxGeometry(.2,.13,.34),white,s*.03,-.94,.08,l);
    if(role==="batter"||role==="keeper")add(new THREE.BoxGeometry(.24,.52,.22),white,s*.03,-.55,.05,l);return l;};
  const leftLeg=leg(-1),rightLeg=leg(1);
  let bat=null;
  if(role==="batter"){
    bat=new THREE.Group();bat.position.set(.3,1.1,.36);g.add(bat);
    add(new THREE.CylinderGeometry(.04,.04,.4,8),M(0x222831),0,.12,0,bat);
    add(new THREE.BoxGeometry(.19,.85,.07),M(0xe7c58c,.55),0,-.5,0,bat);
  }
  g.userData={leftArm,rightArm,leftLeg,rightLeg,bat,head,role};
  return g;
}

function initCricket3D(state,cameraView,action){
  const LITE=localStorage.getItem("gameZoneLite")==="1"||(localStorage.getItem("gameZoneLite")===null&&(navigator.hardwareConcurrency||4)<=2);
  const host=document.getElementById("cricket3D");if(!host)return;
  if(window.__cricket3DDispose){window.__cricket3DDispose();window.__cricket3DDispose=null;}
  if(!window.THREE){host.innerHTML='<div class="cricket-load">3D engine could not load. Check your internet connection and refresh.</div>';return;}
  const THREE=window.THREE,small=Math.min(host.clientWidth||360,innerWidth)<720;
  if(!document.getElementById("cricketFx")){const st=document.createElement("style");st.id="cricketFx";st.textContent='.cricket-callout{position:absolute;left:50%;top:32%;z-index:5;font:900 clamp(34px,9vw,68px)/1 system-ui,sans-serif;color:#fff;text-shadow:0 4px 0 #0007,0 0 26px var(--c,#facc15);pointer-events:none;white-space:nowrap;animation:cricketPop 1.9s ease-out forwards}@keyframes cricketPop{0%{transform:translate(-50%,-50%) scale(.3);opacity:0}12%{transform:translate(-50%,-50%) scale(1.18);opacity:1}25%{transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{transform:translate(-50%,-75%) scale(1);opacity:0}}.cricket-swipe{position:absolute;left:10px;bottom:72px;z-index:3;background:#071827e0;color:#fde68a;font:800 11px system-ui,sans-serif;padding:7px 12px;border-radius:999px;pointer-events:none;animation:cricketPulse 1.4s ease-in-out infinite;white-space:nowrap}@keyframes cricketPulse{50%{opacity:.45}}';document.head.appendChild(st);}
  let renderer=window.__cricketRenderer;
  if(!renderer){
    try{renderer=new THREE.WebGLRenderer({antialias:!small,powerPreference:"high-performance"});}
    catch(e){host.innerHTML='<div class="cricket-load">WebGL is unavailable in this browser. Enable hardware acceleration to play 3D Cricket.</div>';return;}
    renderer.shadowMap.enabled=!LITE;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    if("outputEncoding" in renderer)renderer.outputEncoding=THREE.sRGBEncoding;
    renderer.domElement.addEventListener("webglcontextlost",()=>{window.__cricketRenderer=null;window.__cricketTex=null;window.__cricketNums=null;});
    window.__cricketRenderer=renderer;
  }
  renderer.setPixelRatio(LITE?1:Math.min(devicePixelRatio||1,small?1.5:2));renderer.setSize(host.clientWidth,host.clientHeight);
  host.appendChild(renderer.domElement);
  const TX=cricketTextures(THREE,"outputEncoding" in renderer);
  const isBat=!!(state.teams&&state.teams[state.battingTeam]&&state.teams[state.battingTeam].includes(myId));
  renderer.domElement.style.touchAction=(isBat&&state.pendingDelivery)?"none":"pan-y";
  const scene=new THREE.Scene();scene.background=TX.sky;scene.fog=new THREE.Fog(0xcfe6f5,95,200);
  const camera=new THREE.PerspectiveCamera(46,host.clientWidth/host.clientHeight,.1,320);
  scene.add(new THREE.HemisphereLight(0xeaf5ff,0x3a5530,1.15));
  const sun=new THREE.DirectionalLight(0xfff0d2,1.45);sun.position.set(-30,50,28);sun.castShadow=!LITE;const sm=small?1024:2048;sun.shadow.mapSize.set(sm,sm);
  Object.assign(sun.shadow.camera,{left:-42,right:42,top:42,bottom:-42,far:140});scene.add(sun);
  const mat=(c,r=.85)=>new THREE.MeshStandardMaterial({color:c,roughness:r});
  const rep=(t,x,y)=>{const c=t.clone();c.needsUpdate=true;c.repeat.set(x,y);return c;};
  const SZ=9.4;
  // Ground, pitch, markings
  const ground=new THREE.Mesh(new THREE.CircleGeometry(42,96),new THREE.MeshStandardMaterial({map:rep(TX.grass,14,14),roughness:1}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  const ring=new THREE.Mesh(new THREE.RingGeometry(15.9,16.08,96),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.45,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.03;scene.add(ring);
  const pitch=new THREE.Mesh(new THREE.BoxGeometry(3.4,.05,22.6),new THREE.MeshStandardMaterial({map:TX.pitch,roughness:1}));pitch.position.y=.025;pitch.receiveShadow=true;scene.add(pitch);
  for(const z of [-8.2,8.2,-SZ,SZ]){const c=new THREE.Mesh(new THREE.BoxGeometry(Math.abs(z)>9?2.6:3.6,.012,.07),mat(0xffffff));c.position.set(0,.056,z);scene.add(c);}
  const rope=new THREE.Mesh(new THREE.TorusGeometry(36.2,.13,6,128),mat(0xffffff));rope.rotation.x=Math.PI/2;rope.position.y=.14;scene.add(rope);
  const ads=new THREE.Mesh(new THREE.CylinderGeometry(37.6,37.6,1.1,96,1,true),new THREE.MeshBasicMaterial({map:rep(TX.ads,8,1),side:THREE.DoubleSide}));ads.position.y=.55;scene.add(ads);
  // Stands with crowd texture, roof and floodlights
  const crowdTex=rep(TX.crowd,26,1);
  const stand=new THREE.Mesh(new THREE.CylinderGeometry(60,39.5,15,96,1,true),new THREE.MeshBasicMaterial({map:crowdTex,side:THREE.DoubleSide,color:0xc9c9c9}));stand.position.y=7.8;scene.add(stand);
  const roof=new THREE.Mesh(new THREE.TorusGeometry(60,.9,6,96),mat(0x8ea3b8));roof.rotation.x=Math.PI/2;roof.position.y=15.4;scene.add(roof);
  for(let i=0;i<4;i++){const a=i*Math.PI/2+.35,x=Math.cos(a)*61,z=Math.sin(a)*61;
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.2,.35,30,8),mat(0x536779));pole.position.set(x,15,z);scene.add(pole);
    const rig=new THREE.Mesh(new THREE.BoxGeometry(6,1.6,1),new THREE.MeshBasicMaterial({color:0xfff5c5}));rig.position.set(x,30.5,z);rig.lookAt(0,10,0);scene.add(rig);}
  // Stumps
  const mkStumps=z=>{const grp=new THREE.Group();grp.position.set(0,0,z);const st=[],bl=[];
    [-.2,0,.2].forEach(x=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.9,8),mat(0xf7efd8,.5));m.position.set(x,.47,0);m.castShadow=true;grp.add(m);st.push(m);});
    [-.1,.1].forEach(x=>{const b=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.2,6),mat(0xd9382c,.5));b.rotation.z=Math.PI/2;b.position.set(x,.95,0);grp.add(b);bl.push(b);});
    scene.add(grp);return{st,bl};};
  const bowlEnd=mkStumps(-SZ),batEnd=mkStumps(SZ);
  // People
  const KB=cricketKit[state.battingTeam],KW=cricketKit[1-state.battingTeam];
  const bowler=cricketMakePlayer(THREE,KW,-1.6,-14,"bowler",0,95);
  const batter=cricketMakePlayer(THREE,KB,0,7.9,"batter",Math.PI*1.5,16);batter.userData.head.rotation.y=-Math.PI/2;
  const keeper=cricketMakePlayer(THREE,KW,.3,12.8,"keeper",Math.PI,1);keeper.scale.setScalar(.9);
  const ump=cricketMakePlayer(THREE,{shirt:0xd93a2f,pants:0x1b1f2a},1.8,-11,"umpire",0,0);ump.scale.setScalar(.9);
  const runner=cricketMakePlayer(THREE,KB,1.3,-7.9,"batter",0,18);scene.add(runner);
  [bowler,batter,keeper,ump].forEach(p=>scene.add(p));
  const fpos=[[-4,15],[-6.2,13.8],[-17,6],[-21,-6],[-8,-17],[8,-18],[20,-4],[19,8],[7,22]],fielders=[];
  fpos.forEach(([x,z])=>{const f=cricketMakePlayer(THREE,KW,x,z,"fielder",Math.atan2(-x,-z),[7,18,45,10,33,8,77,3,24][fpos.findIndex(q=>q[0]===x&&q[1]===z)]);f.scale.setScalar(.88);f.userData.goal=null;scene.add(f);fielders.push(f);});
  const cheer=[];[0xf472b6,0x8b5cf6,0xf59e0b].forEach((c,i)=>{const p=cricketMakePlayer(THREE,{shirt:c,pants:0xffffff},-10+i*10,33,"cheerleader",Math.PI,0);p.scale.setScalar(.85);scene.add(p);cheer.push(p);});
  // Ball, trail, shadow
  const ball=new THREE.Group();ball.add(new THREE.Mesh(new THREE.SphereGeometry(.17,18,14),mat(0xc92532,.35)));
  const seam=new THREE.Mesh(new THREE.TorusGeometry(.172,.012,6,24),mat(0xffffff));ball.add(seam);ball.children[0].castShadow=true;scene.add(ball);
  const trail=[];for(let i=0;i<10;i++){const m=new THREE.Mesh(new THREE.SphereGeometry(.1,6,6),new THREE.MeshBasicMaterial({color:0xffd0d0,transparent:true,opacity:0}));scene.add(m);trail.push(m);}
  const ringM=new THREE.Mesh(new THREE.RingGeometry(.25,.36,28),new THREE.MeshBasicMaterial({color:0xffd23f,side:THREE.DoubleSide,transparent:true,opacity:.9}));ringM.rotation.x=-Math.PI/2;ringM.visible=false;scene.add(ringM);
  const hist=[],bshadow=new THREE.Mesh(new THREE.CircleGeometry(.3,16),new THREE.MeshBasicMaterial({color:0x102010,transparent:true,opacity:.3}));bshadow.rotation.x=-Math.PI/2;scene.add(bshadow);
  // Delivery and shot data from server state
  const outcome=state.lastOutcome||{},anim=outcome.animation||{},ld=state.lastDelivery||{};
  const runs=Number(outcome.runs)||0,dis=outcome.wicket?(outcome.dismissal||anim.dismissal||"out"):null;
  const style=ld.style||"fast",pace=Number(ld.pace||state.pace)||70,len=ld.length||"good";
  const dxEnd=ld.line==="leg"?-.5:ld.line==="off"?.5:0;
  const zb=len==="yorker"||style==="yorker"?6.3:len==="full"?5.1:(len==="bouncer"||len==="short"||style==="bouncer")?1.0:3.3;
  const bh=zb>6?.1:zb>5?.5:zb<2?1.2:.85;
  const sdir=style==="leg-spin"?-1:1;
  const fw=Array.isArray(anim.footwork)?anim.footwork:[];
  const from=[dxEnd+(fw.includes("left")?-.3:fw.includes("right")?.3:0),1.05,7.35];
  const hitStumps=action==="shot"&&dis==="bowled",isCatch=action==="shot"&&dis==="caught",pad=action==="shot"&&dis==="lbw";
  let ang=Number(anim.angle)||0,dist=Number(anim.distance)||12,hgt=Number(anim.height)||2;
  if(pad){dist=2;ang=-.2;hgt=1.2;}
  if(isCatch&&hgt<4.5)hgt=4.5;
  if(runs>=4){hgt=runs===6?Math.max(hgt,9):Math.min(hgt,2.5);}
  const need=runs===6?41:37.5;
  const tp=()=>[Math.sin(ang)*dist,7.35-Math.cos(ang)*dist];
  if(runs>=4&&!dis){let n=0;while(Math.hypot(...tp())<need&&n++<40)dist+=2;}
  let [tx,tz]=tp();
  const gnd=hgt<3.5,endY=isCatch?1.6:gnd?.17:.35;
  const nRun=action==="shot"&&!isCatch&&!hitStumps&&!pad&&runs<4?(Number(anim.running)||(dis==="run-out"?1:0)):0;
  const outEnd=nRun%2?-1:1;   // end the striker is running to
  let chaser=null,second=null;
  if(action==="shot"&&!hitStumps){
    const fr=isCatch||nRun?1:Math.min(.92,34/Math.max(1,Math.hypot(tx,tz))),tgt=isCatch?[tx,tz]:[from[0]+(tx-from[0])*fr,from[2]+(tz-from[2])*fr];
    let bd=1e9;fielders.forEach(f=>{const d=Math.hypot(f.position.x-tgt[0],f.position.z-tgt[1]);if(d<bd){bd=d;chaser=f;}});
    fielders.forEach(f=>{f.userData.goal=f===chaser?tgt:[f.position.x+(tgt[0]-f.position.x)*.12,f.position.z+(tgt[1]-f.position.z)*.12];f.userData.speed=f===chaser?Math.max(9,bd/1.2):2.4;});
    if(runs>=4||nRun>1){let sd=1e9;fielders.forEach(f=>{const d=Math.hypot(f.position.x-tgt[0],f.position.z-tgt[1]);if(f!==chaser&&d<sd){sd=d;second=f;}});
      if(second){second.userData.goal=[tgt[0]+1.5,tgt[1]+1];second.userData.speed=8;}}
    if(isCatch){tx=chaser.userData.goal[0];tz=chaser.userData.goal[1];}
  }
  const dur=action==="delivery"?3200-pace*9:action==="shot"?(hitStumps?1900:nRun?2900+nRun*700:3000):0,start=performance.now();
  if(action==="delivery")window.__cricketMeter={start,dur};else if(state.pendingDelivery&&!window.__cricketMeter)window.__cricketMeter={start,dur:2000};else if(action==="shot"||!state.pendingDelivery)window.__cricketMeter=null;
  // Cameras
  const VIEWS={bowling:{p:[0,7.2,-22],l:[0,.8,5],f:38},batting:{p:[0,4.3,17.5],l:[0,1,-6],f:46},stadium:{p:[0,30,50],l:[0,0,2],f:50}};
  const V=VIEWS[cameraView]||VIEWS.bowling;
  const camPos=new THREE.Vector3(...V.p),look=new THREE.Vector3(...V.l),dPos=new THREE.Vector3(),dLook=new THREE.Vector3();
  let alive=true,last=performance.now(),cheerAmt=0,knock=-1,called=false,swung=false,shake=0;
  const callout=(txt,col)=>{const d=document.createElement("div");d.className="cricket-callout";d.textContent=txt;d.style.setProperty("--c",col||"#facc15");host.appendChild(d);setTimeout(()=>d.remove(),2000);};
  if(isBat&&state.pendingDelivery&&action!=="delivery"){const h=document.createElement("div");h.className="cricket-swipe";h.textContent="SWIPE ON THE FIELD TO HIT: ↑ straight  → cover  ← pull";host.appendChild(h);}
  function resize(){if(!alive)return;const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.fov=V.f*(w/h<1?1.45:1);camera.updateProjectionMatrix();renderer.setSize(w,h);}
  resize();window.addEventListener("resize",resize);const observer=window.ResizeObserver?new ResizeObserver(resize):null;if(observer)observer.observe(host);
  // Swipe-to-bat for touch and mouse
  let sw0=null;const cv=renderer.domElement;
  const down=e=>{sw0={x:e.clientX,y:e.clientY,t:performance.now()};};
  const up=e=>{
    if(!sw0)return;const dx=e.clientX-sw0.x,dy=e.clientY-sw0.y,len=Math.hypot(dx,dy),dt=Math.max(60,performance.now()-sw0.t);sw0=null;
    if(len<28||!isBat||!room?.state?.pendingDelivery)return;
    const a=Math.atan2(-dy,dx)*180/Math.PI,speed=len/dt;
    const shot=a>60&&a<=120?(len>140&&speed>1.2?"loft":"straight"):a>-15&&a<=60?"cover":(a>120||a<=-165)?"pull":(a>-105&&a<=-75)?"defend":"back";
    const power=Math.round(Math.min(100,30+len*.35+speed*18)),pw=document.getElementById("cricketShotPower"),pv=document.getElementById("cricketPowerValue");
    if(pw){pw.value=power;if(pv)pv.textContent=power+"%";}
    cricketShot(shot);
  };
  cv.addEventListener("pointerdown",down);cv.addEventListener("pointerup",up);cv.addEventListener("pointercancel",()=>{sw0=null;});
  const ease=u=>u*u*(3-2*u),clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  function animate(now){
    if(!alive)return;
    const dt=Math.min(.05,(now-last)/1000);last=now;
    {const mt=window.__cricketMeter,nd=document.getElementById("cricketMeterNeedle");if(nd){if(mt){nd.style.left=((1-Math.abs(1-(Math.max(0,now-mt.start)/(2*mt.dur))%2))*100)+"%";nd.style.display="";}else nd.style.display="none";}}
    const t=dur?Math.min(1,(now-start)/dur):0,bu=bowler.userData,btu=batter.userData;
    const idle=Math.sin(now*.002);
    // Bowler
    if(action==="delivery"){
      const run=clamp(t/.42,0,1),e=ease(run),cyc=Math.sin(now*.02);
      bowler.position.set(-1.6+1.0*e+(t>.52?Math.min(.6,(t-.52)*2):0),Math.sin(clamp((t-.36)/.22,0,1)*Math.PI)*.3,t<.42?-22+13.6*e:Math.min(-7.4,-8.4+Math.max(0,t-.52)*3.4));
      const au=clamp((t-.42)/.2,0,1);
      bu.leftLeg.rotation.x=t<.42?cyc*.9:.3;bu.rightLeg.rotation.x=t<.42?-cyc*.9:-.3;
      bu.rightArm.rotation.x=t<.42?-cyc*.7:-au*Math.PI*2;bu.leftArm.rotation.x=t<.42?cyc*.7:-1.2+au;
    }else{
      const after=action==="shot"||state.pendingDelivery;
      bowler.position.set(after?-.6:-1.6,0,after?-7.9:-22);
      bu.leftArm.rotation.x=idle*.05;bu.rightArm.rotation.x=-idle*.05;bu.leftLeg.rotation.x=bu.rightLeg.rotation.x=0;
    }
    // Batter
    let ph=.2;
    if(action==="delivery")ph=.2+.7*ease(clamp((t-.3)/.4,0,1));
    else if(action==="shot")ph=t<.18?.9-1.1*(t/.18):-.2-1.5*clamp((t-.18)/.22,0,1);
    else if(state.pendingDelivery)ph=.9;
    btu.bat.rotation.z=ph;
    btu.leftArm.rotation.x=btu.rightArm.rotation.x=-.65;
    batter.rotation.y=Math.PI*1.5-(action==="shot"?ang*clamp(t/.2,0,1):0);
    batter.position.set(from[0],0,7.9+(fw.includes("forward")?-.5:fw.includes("back")?.5:0));
    btu.leftLeg.rotation.x=idle*.03;btu.rightLeg.rotation.x=-idle*.03;
    keeper.userData.leftArm.rotation.x=keeper.userData.rightArm.rotation.x=-.9+idle*.05;
    // Ball
    let bx=-1.3,by=1.25,bz=-21.8,moving=false;
    if(action==="delivery"){
      const tr=.52;
      if(t<tr){bx=bowler.position.x+.3;by=1.2+clamp((t-.42)/.1,0,1)*1.1;bz=bowler.position.z+.3;}
      else{
        const x0=-.6+.3,y0=2.3,z0=-8.0,s=clamp((t-tr)/(1-tr),0,1),tb=(zb-z0)/(7.35-z0);moving=true;
        bz=z0+(7.35-z0)*s;bx=x0+(dxEnd-x0)*s+(style==="swing"?Math.sin(s*Math.PI)*.7:0);
        if(s<tb){by=.2+(y0-.2)*(1-(s/tb)*(s/tb));}
        else{const u=(s-tb)/(1-tb);by=.2+(1.05-.2)*u+bh*4*u*(1-u);if(style.includes("spin"))bx+=sdir*.7*u;}
      }
      const k=clamp((now-start-dur)/350,0,1);   // missed so far: carry through to the keeper
      if(k>0){bx+=(keeper.position.x-bx)*k;by+=(.9-by)*k;bz+=(keeper.position.z-.5-bz)*k;}
    }else if(action==="shot"){
      if(t<.18){bx=from[0];by=from[1];bz=from[2];}
      else{
        const b=clamp((t-.18)/(hitStumps?.22:nRun?1400/dur:.78),0,1),bb=hitStumps?b:gnd?1-Math.pow(1-b,1.7):b;moving=b<1;
        if(!swung){swung=true;cricketSfx("hit");if(navigator.vibrate)navigator.vibrate(runs>=4||dis?[60,40,90]:30);}
        if(hitStumps){bx=from[0]*(1-b);by=1.05-.55*b;bz=from[2]+(SZ-from[2])*b;}
        else{
          bx=from[0]+(tx-from[0])*bb;bz=from[2]+(tz-from[2])*bb;
          by=gnd?.17+Math.abs(Math.sin(b*Math.PI*(1.5+dist/10)))*Math.max(.5,hgt)*.5*(1-b)+(isCatch?(endY-.17)*b*b:0):Math.max(.18,1.05+(endY-1.05)*b+Math.max(hgt,5)*4*b*(1-b));
        }
        if(b>=1&&hitStumps&&knock<0){knock=now;cricketSfx("stump");cricketSfx("four");shake=.5;cheerAmt=1;callout("BOWLED!","#ef4444");called=true;}
        if(!called&&!hitStumps&&(nRun&&dis?knock>=0:b>.55)){called=true;
          const txt=dis?(dis==="run-out"?"RUN OUT!":dis.toUpperCase()+"!"):runs===6?"SIX!":runs===4?"FOUR!":runs?runs+(runs>1?" RUNS":" RUN"):"DOT BALL";
          callout(txt,dis?"#ef4444":runs>=4?"#facc15":"#7dd3fc");
          if(dis||runs>=4){cheerAmt=1;shake=runs===6?.45:.3;cricketSfx(runs===6?"six":"four");}
        }
      }
    }else if(state.pendingDelivery){bx=keeper.position.x;by=.9;bz=keeper.position.z-.5;}
    // Running between the wickets, then the throw back
    let sz=batter.position.z,rz=-7.9,legs=0;
    if(nRun){
      const el=now-start,hit=.18*dur,arrive=hit+Math.max(2000,nRun*900+200);
      const u=clamp((el-hit)/(arrive-hit+(dis?350:-150)),0,1)*nRun,i=Math.min(nRun-1,Math.floor(u)),q=u-i,z=i%2?-7.9+15.8*q:7.9-15.8*q;
      if(el>hit){sz=z;rz=-z;legs=u<nRun&&!(dis&&el>arrive)?Math.sin(now*.022)*.9:0;
        batter.position.set(-.8,0,sz);batter.rotation.y=(i%2?0:Math.PI);}
      const k=clamp((el-(arrive-550))/550,0,1);
      if(k>0){bx=tx+(0-tx)*k;bz=tz+(outEnd*SZ-tz)*k;by=.5+Math.sin(k*Math.PI)*3;moving=k<1;
        if(k>=1&&dis&&knock<0){knock=now;cricketSfx("stump");shake=.4;cheerAmt=1;}}
    }
    runner.position.set(1.3,0,rz);runner.userData.leftLeg.rotation.x=legs;runner.userData.rightLeg.rotation.x=-legs;
    if(legs){btu.leftLeg.rotation.x=-legs;btu.rightLeg.rotation.x=legs;}
    ball.position.set(bx,by,bz);ball.rotation.x+=moving?.5:0;ball.rotation.z+=moving?.3:0;bshadow.position.set(bx,.06,bz);bshadow.scale.setScalar(clamp(1.4-by*.12,.5,1.3));
    if(action==="delivery"){ringM.visible=t<.85;ringM.position.set(dxEnd*.7,.07,zb);ringM.material.opacity=.9*(1-t);}
    if(moving){hist.unshift([bx,by,bz]);if(hist.length>10)hist.pop();}else hist.length=0;
    trail.forEach((m,i)=>{const h=hist[i+1];if(h){m.position.set(h[0],h[1],h[2]);m.material.opacity=.45*(1-i/10);m.scale.setScalar(1-i*.07);}else m.material.opacity=0;});
    // Wicket break
    if(knock>=0){const kt=(now-knock)/1000,wk=nRun&&outEnd<0?bowlEnd:batEnd;
      wk.st.forEach((m,i)=>{const k=Math.min(1,kt*3);m.rotation.z=[-1.1,.35,1.2][i]*k;m.position.y=.47-.12*k;});
      wk.bl.forEach((m,i)=>{m.position.set((i?.1:-.1)+(i?1:-1)*.9*kt,Math.max(.06,.95+2.4*kt-5*kt*kt),-.7*kt);m.rotation.x=kt*9;});}
    // Fielders
    fielders.forEach((f,i)=>{const u=f.userData;let moveSpeed=0;
      if(action==="shot"&&t>.22&&u.goal){const dx=u.goal[0]-f.position.x,dz=u.goal[1]-f.position.z,d=Math.hypot(dx,dz);
        if(d>.25){const st=Math.min(d,u.speed*dt);f.position.x+=dx/d*st;f.position.z+=dz/d*st;f.rotation.y=Math.atan2(dx,dz);moveSpeed=st/Math.max(dt,.001);}}
      const sw=moveSpeed>.5?Math.sin(now*.018+i)*.8:0;u.leftLeg.rotation.x=sw;u.rightLeg.rotation.x=-sw;
      const up2=f===chaser&&isCatch&&t>.7;u.leftArm.rotation.x=up2?-2.8:moveSpeed>.5?-sw:0;u.rightArm.rotation.x=up2?-2.8:moveSpeed>.5?sw:0;});
    // Crowd and cheer squad
    cheerAmt=Math.max(0,cheerAmt-dt*.5);crowdTex.offset.y=Math.sin(now*.02)*.012*cheerAmt;
    cheer.forEach((c,i)=>{const p=now*.006+i*1.8,k=.4+cheerAmt*1.1;c.userData.leftArm.rotation.z=Math.sin(p)*1.45*k;c.userData.rightArm.rotation.z=-Math.sin(p)*1.45*k;c.position.y=Math.abs(Math.sin(p))*(.12+.5*cheerAmt);});
    // Camera
    dPos.set(...V.p);dLook.set(...V.l);
    const follow=(action==="shot"&&t>.2)||(action==="delivery"&&t>.52);
    if(action==="shot"&&t>.2){
      if(cameraView==="stadium")dPos.set(ball.position.x*.3,26+Math.min(10,by),46+ball.position.z*.15);
      else if(cameraView==="bowling")dPos.set(0,18,38);
      dLook.copy(ball.position);
    }else if(follow)dLook.set(ball.position.x*.6,1.2,ball.position.z*.8+1);
    camPos.lerp(dPos,.06);look.lerp(dLook,.1);
    shake=Math.max(0,shake-dt*1.2);
    camera.position.copy(camPos);if(shake)camera.position.add(new THREE.Vector3((Math.random()-.5)*shake,(Math.random()-.5)*shake,0));
    camera.lookAt(look);renderer.render(scene,camera);cricket3DFrame=requestAnimationFrame(animate);
  }
  cricket3DFrame=requestAnimationFrame(animate);
  window.__cricket3DDispose=()=>{alive=false;cancelAnimationFrame(cricket3DFrame);window.removeEventListener("resize",resize);if(observer)observer.disconnect();
    cv.removeEventListener("pointerdown",down);cv.removeEventListener("pointerup",up);
    scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());}});};
}

function renderCricket(s){
  const teamA=s.teamNames?.[0]||"Thunder Strikers",teamB=s.teamNames?.[1]||"Royal Challengers";
  const batting=s.battingTeam,bowling=1-batting;
  const isBat=s.teams[batting].includes(myId),isBowl=s.teams[bowling].includes(myId);
  const overs=`${Math.floor(s.balls/6)}.${s.balls%6}`;
  const roster=id=>escapeHtml(room.players.find(p=>p.id===id)?.name||"Player");
  const teamMarkup=(team,i)=>`<div class="cricket-team"><b>${escapeHtml(s.teamNames[i])}</b><div class="cricket-roster">${team.map(roster).join(" & ")}</div><small>${i===0?"BLUE":"RED"} KIT · ${i===batting?"BATTING":"FIELDING"}</small></div>`;
  const myTeam=s.teams[0].includes(myId)?0:s.teams[1].includes(myId)?1:-1,oppTeam=myTeam<0?-1:1-myTeam;
  const setup=(myTeam>=0&&s.balls===0&&s.innings===1&&!s.result)?`<div class="cricket-control-panel cricket-setup" style="margin-bottom:12px"><h3 style="margin:0 0 6px">Name your team</h3><p class="muted small" style="margin:0 0 10px">You play for <b>${myTeam===0?"Team 1 (blue)":"Team 2 (yellow)"}</b> with ${s.teams[myTeam].map(roster).join(" &amp; ")}. You name your own team; the opposite team names theirs.</p><div class="row"><input class="cricket-team-input" id="cricketMyTeam" maxlength="22" value="${escapeHtml(s.teamNames[myTeam])}" placeholder="Type your team name"><button class="green" style="margin:0" onclick="cricketSetTeam(${myTeam})">Save</button></div><p class="muted small" style="margin:10px 0 0">Opposite team: <b>${escapeHtml(s.teamNames[oppTeam])}</b> (${s.teams[oppTeam].map(roster).join(" &amp; ")})</p></div>`:"";
  const prev=cricket3DLastState;let action="idle";
  if(prev&&s.pendingDelivery&&!prev.pendingDelivery)action="delivery";
  else if(prev&&s.lastOutcome&&s.lastOutcome!==prev.lastOutcome)action="shot";
  cricket3DLastState={balls:s.balls,pendingDelivery:s.pendingDelivery,lastOutcome:s.lastOutcome};
  const bowlingControls=`<div class="cricket-control-panel"><div class="cricket-panel-title"><span>01 / BOWLING</span><b>${isBowl?"YOUR TURN":"FIELDING TEAM"}</b></div>
    <div class="cricket-delivery">
      ${["fast","off-spin","leg-spin","swing","yorker","bouncer","good-length"].map(st=>`<button class="delivery-btn" ${!isBowl||s.pendingDelivery?"disabled":""} onclick="cricketBowl('${st}')">${st.toUpperCase().replace("-"," ")}</button>`).join("")}
    </div>
    <label>PACE <b id="cricketPaceValue">70%</b></label><input id="cricketPace" type="range" min="35" max="100" value="${s.pace||70}" oninput="$('cricketPaceValue').textContent=this.value+'%'">
    <div class="cricket-select-row"><label>LINE<select id="cricketLine"><option value="leg">Leg</option><option value="middle" selected>Middle</option><option value="off">Off</option></select></label>
    <label>LENGTH<select id="cricketLength"><option value="yorker">Yorker</option><option value="full">Full</option><option value="good" selected>Good</option><option value="short">Short</option><option value="bouncer">Bouncer</option></select></label></div>
    <small>${isBowl?"Choose delivery, line and length, then release the ball.":"Bowling controls are locked until your team fields."}</small></div>`;
  const battingControls=`<div class="cricket-control-panel"><div class="cricket-panel-title"><span>02 / BATTING</span><b>${isBat?"YOUR TURN":"BATTING TEAM"}</b></div>
    <label>SHOT POWER <b id="cricketPowerValue">68%</b></label><input id="cricketShotPower" type="range" min="10" max="100" value="68" oninput="$('cricketPowerValue').textContent=this.value+'%'">
    <label>CONTACT TIMING <b id="cricketTimingValue">72%</b></label><input id="cricketTiming" type="range" min="0" max="100" value="72" oninput="$('cricketTimingValue').textContent=this.value+'%'">
    <div class="cricket-timing-track"><div class="cricket-timing-poor"></div><div class="cricket-timing-good"></div><div class="cricket-timing-perfect"></div><span>POOR</span><span>GOOD</span><span>PERFECT</span></div>
    <div class="cricket-shot-grid">${[["defend","DEFEND"],["straight","STRAIGHT"],["cover","COVER DRIVE"],["pull","PULL"],["loft","LOFT"],["back","BACK FOOT"]].map(([k,v])=>`<button ${!isBat||!s.pendingDelivery?"disabled":""} onclick="cricketShot('${k}')">${v}</button>`).join("")}</div>
    <div class="cricket-footwork"><span>FOOTWORK</span><b id="cricketFootwork">READY</b></div>
    <div class="cricket-movement">${[["left","◀"],["forward","▲"],["back","▼"],["right","▶"]].map(([k,v])=>`<button onpointerdown="cricketMove('${k}',true)" onpointerup="cricketMove('${k}',false)" onpointerleave="cricketMove('${k}',false)" onpointercancel="cricketMove('${k}',false)">${v}</button>`).join("")}</div>
    <small>${isBat?"Move with WASD / arrow keys. J cover · K straight · L pull · I loft · Space defend.":"Batting controls are locked until your team bats."}</small></div>`;
  const strikerId=s.teams[batting][s.strikerIndex||0]||s.teams[batting][0];
  const hist=(s.overHistory&&s.overHistory[batting])||[];
  const dots=hist.slice(-6).map(v=>`<i class="${v==="W"?"w":v==="4"?"f":v==="6"?"s":v==="0"?"":"r"}">${escapeHtml(String(v))}</i>`).join("")||'<i>·</i>';
  const rr=s.balls?(s.runs[batting]/(s.balls/6)).toFixed(2):"0.00";
  const tvbar=`<div class="tvbar">
      <div class="tv-score${batting===0?" on":""}" style="--c:${cricketKit[0].css}"><span class="tv-name">${escapeHtml(s.teamNames[0])}</span><strong>${s.runs[0]}-${s.wickets[0]}</strong></div>
      <div class="tv-over"><small>OVERS</small><b>${overs}</b></div>
      <div class="tv-mid"><div><span>${roster(strikerId)}</span><em>BAT · RR ${rr}</em></div><div><span>${roster(s.teams[bowling][0])}</span><em>${s.innings===2?"NEED "+Math.max(0,s.target-s.runs[batting]):"BOWL"}</em></div><div class="dots">${dots}</div></div>
      <div class="tv-score r${batting===1?" on":""}" style="--c:${cricketKit[1].css}"><span class="tv-name">${escapeHtml(s.teamNames[1])}</span><strong>${s.runs[1]}-${s.wickets[1]}</strong></div>
    </div>`;
  const showShots=isBat&&s.pendingDelivery&&!s.result,showBowl=isBowl&&!s.pendingDelivery&&!s.result;
  const shotPad=showShots?`<div class="shotpad">${[["loft","LOFT",1],["straight","STRAIGHT",1],["cover","COVER",1],["pull","PULL",0],["defend","PUSH",0],["back","BACK",0]].map(([k,v,pr])=>`<button class="${pr?"pri":""}" onclick="cricketShot('${k}')">${v}</button>`).join("")}</div>`:"";
  const bowlPad=showBowl?`<div class="bowlpad"><div class="chips">${["fast","off-spin","leg-spin","swing","yorker","bouncer","good-length"].map(st=>`<button class="bowl-chip${cricketStyleSel===st?" active":""}" data-st="${st}" onclick="cricketPick('${st}')">${st.toUpperCase().replace("-"," ")}</button>`).join("")}</div><button class="bowl-go" onclick="cricketGo()">BOWL</button></div>`:"";
  const meter=showShots?`<div class="meter"><div class="meter-bar"><i id="cricketMeterNeedle" style="display:none"></i></div><span>HIT WHEN THE BALL REACHES YOU</span></div>`:"";
  $("gameContent").innerHTML=`
    ${s.balls===0&&s.innings===1?setup:""}
    <div class="cricket-3d-wrap" id="cricket3D">
      <div class="stage-top">
        <div class="seg">${[["bowling","TV"],["batting","BATTER"],["stadium","STADIUM"]].map(([k,v])=>`<button class="${cricketView===k?"active":""}" onclick="setCricketView('${k}')">${v}</button>`).join("")}</div>
        <div style="display:flex;gap:8px;align-items:center"><span class="live-dot">LIVE</span><button class="icon-btn" onclick="cricketFullscreen()" aria-label="Full screen">⛶</button></div>
      </div>
      ${meter}${shotPad}${bowlPad}${tvbar}
    </div>
    <div class="cricket-event">${escapeHtml(s.lastEvent||"Ready for the next ball")}</div>
    ${s.result?`<div class="cricket-result">🏆 ${escapeHtml(s.result)}</div>`:""}
    <details class="cricket-adv" ${cricketAdvOpen?"open":""} ontoggle="cricketAdvOpen=this.open"><summary>More controls: pace, line, length, power, footwork</summary><div class="cricket-controls">${bowlingControls}${battingControls}</div></details>`;
  initCricket3D(s,cricketView,action);
}

