// Procedural jointed cricketers and poses. No external assets.
(function(){
function make(THREE,kit,x,z,role,faceY,num){
  const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=faceY;
  const M=(c,r=.8,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
  const shirt=M(kit.shirt,.72),pants=M(kit.pants,.85),skin=M(0xa9714a,.65),white=M(0xf1f1ea,.7),
    dark=M(0x1c2028,.6),helm=M(kit.shirt,.3,.25),steel=M(0xb8c0c8,.35,.7);
  const add=(geo,mt,p,px,py,pz,sx=1,sy=1,sz=1)=>{const m=new THREE.Mesh(geo,mt);m.position.set(px,py,pz);m.scale.set(sx,sy,sz);m.castShadow=true;p.add(m);return m;};
  const grp=(p,px,py,pz)=>{const o=new THREE.Group();o.position.set(px,py,pz);p.add(o);return o;};
  const ball=(r,mt,p,px,py,pz,sx,sy,sz)=>add(new THREE.SphereGeometry(r,12,10),mt,p,px,py,pz,sx,sy,sz);
  const tube=(a,b,len,mt,p,y)=>add(new THREE.CylinderGeometry(a,b,len,10),mt,p,0,y,0);
  const box=(w,h,d,mt,p,px,py,pz)=>add(new THREE.BoxGeometry(w,h,d),mt,p,px,py,pz);
  const body=grp(g,0,0,0),spine=grp(body,0,1,0),padded=role==="batter"||role==="keeper";
  // torso: waist to chest taper, flattened front-to-back
  add(new THREE.CylinderGeometry(.27,.2,.62,14),shirt,spine,0,.38,0,1,1,.66);
  ball(.27,shirt,spine,0,.67,0,1.05,.42,.66);ball(.21,pants,spine,0,.05,0,1,.65,.72);
  box(.4,.05,.28,dark,spine,0,.11,0);
  tube(.065,.08,.14,skin,spine,.8);
  const head=grp(spine,0,.97,0);
  ball(.15,skin,head,0,0,0,.95,1.14,1);ball(.035,skin,head,0,-.01,.15,.8,1,1);
  [-1,1].forEach(s=>{ball(.018,dark,head,s*.05,.025,.138);ball(.035,skin,head,s*.145,0,0,.5,1,.8);});
  if(padded){
    add(new THREE.SphereGeometry(.18,16,10,0,Math.PI*2,0,Math.PI*.56),helm,head,0,.035,0);
    box(.2,.025,.1,helm,head,0,.085,.19);
    [-.06,-.115].forEach(y=>box(.27,.012,.012,steel,head,0,y,.18));
    [-.13,0,.13].forEach(px=>box(.012,.15,.012,steel,head,px,-.07,.175));
  }else{
    const cap=role==="umpire"?white:helm;
    add(new THREE.SphereGeometry(.163,14,8,0,Math.PI*2,0,Math.PI*.46),cap,head,0,.045,0);
    add(new THREE.CylinderGeometry(role==="umpire"?.24:.1,role==="umpire"?.24:.1,.015,16),cap,head,0,.085,role==="umpire"?0:.13);
  }
  const elbows=[],knees=[];
  const arm=s=>{const a=grp(spine,s*.31,.66,0);ball(.095,shirt,a,0,0,0);tube(.082,.062,.33,shirt,a,-.17);
    const e=grp(a,s*.02,-.34,0);ball(.06,skin,e,0,0,0);tube(.057,.042,.3,skin,e,-.15);
    const gl=role==="keeper"?2:role==="batter"?1.35:1;
    ball(.052,padded?white:skin,e,0,-.34,0,gl,1.25*gl,.8*gl);elbows.push(e);return a;};
  const leftArm=arm(-1),rightArm=arm(1);
  const leg=s=>{const l=grp(body,s*.13,1,0);tube(.125,.088,.48,pants,l,-.24);
    const k=grp(l,0,-.48,0);ball(.088,pants,k,0,0,0);tube(.085,.06,.44,pants,k,-.22);
    ball(.09,white,k,0,-.47,.06,1,.72,1.8);box(.17,.035,.33,dark,k,0,-.515,.06);
    if(padded){box(.2,.5,.07,white,k,0,-.18,.1);box(.21,.14,.09,white,k,0,.08,.09);
      [-.055,0,.055].forEach(px=>box(.014,.46,.02,steel,k,px,-.18,.14));}
    knees.push(k);return l;};
  const leftLeg=leg(-1),rightLeg=leg(1);
  if(num){const c=document.createElement("canvas");c.width=c.height=64;const q=c.getContext("2d");
    q.fillStyle=kit.shirt===0xf4c20d?"#10224d":"#fff";q.font="800 44px sans-serif";q.textAlign="center";q.textBaseline="middle";q.fillText(String(num),32,34);
    const p=add(new THREE.PlaneGeometry(.3,.3),new THREE.MeshStandardMaterial({map:new THREE.CanvasTexture(c),transparent:true}),spine,0,.45,-.185);p.rotation.y=Math.PI;}
  let bat=null;
  if(role==="batter"){bat=grp(g,.12,1.08,.36);bat.rotation.order="YXZ";
    tube(.028,.028,.3,dark,bat,.02);box(.13,.66,.05,M(0xe3c088,.5),bat,0,-.46,0);box(.04,.6,.03,M(0xc9a066,.5),bat,0,-.46,-.035);}
  g.userData={leftArm,rightArm,leftLeg,rightLeg,bat,head,role,body,spine,elbows,knees};
  return g;
}
// per shot: backlift, finish, cross-bat amount, lean, stride (+ front foot, - back foot), hip turn
const SHOTS={defend:[.7,-.15,0,.3,.4,0],back:[.7,-.05,0,.12,-.3,0],straight:[1.6,-2.3,0,.25,.45,-.3],
  cover:[1.7,-2.1,.25,.35,.55,.2],loft:[2.1,-2.9,0,-.18,.4,-.6],pull:[1.5,0,1,-.05,-.3,-1],
  hook:[1.7,0,1,-.2,-.35,-1.2],left:[1.6,0,1,.3,-.25,.55],right:[1.4,0,1,.6,.6,-.8]};
const sm=u=>{u=Math.min(1,Math.max(0,u));return u*u*(3-2*u);};
function reset(p){const u=p.userData;if(!u.spine)return false;
  u.spine.rotation.set(0,0,0);u.body.position.y=0;u.leftLeg.rotation.z=u.rightLeg.rotation.z=0;return true;}
function knees(p){const u=p.userData;if(!u.spine)return;
  [u.leftLeg,u.rightLeg].forEach((l,i)=>{u.knees[i].rotation.x=Math.max(0,l.rotation.x*1.5)+Math.max(0,-l.rotation.x*.5);});
  [u.leftArm,u.rightArm].forEach((a,i)=>{const r=Math.abs(a.rotation.x);u.elbows[i].rotation.x=r>2?-.25:-Math.min(1.2,r*1.3+.15);});}
function crouch(p,k){const u=p.userData;u.leftLeg.rotation.x=u.rightLeg.rotation.x=-1.1*k;u.knees[0].rotation.x=u.knees[1].rotation.x=2*k;
  u.body.position.y=-.42*k;u.spine.rotation.x=.6*k;}
function batter(p,o){const u=p.userData;if(!u.spine)return;
  const bat=u.bat;bat.position.set(.12,1.08,.36);
  if(o.running){bat.rotation.set(0,0,-.9);return;}
  let name=o.shot||"straight";if(name==="pull"&&o.high)name="hook";
  const S=SHOTS[name]||SHOTS.straight,[lift,fin,cross,lean,stride,turn]=S;
  const hitting=o.action==="shot",s=hitting?sm((o.t-.08)/.24):0;
  const prep=hitting?1:o.action==="delivery"?sm((o.t-.3)/.4):o.pending?1:0;
  const step=hitting?sm(o.t/.18):0;
  let z=.25+((hitting?lift:1.3)-.25)*prep;
  if(hitting)z+=(fin-lift)*s;
  bat.rotation.set(0,0,z);
  if(cross&&hitting){bat.rotation.set(-1.5*cross*Math.min(1,o.t/.08),(1.7-3.4*s)*cross,z*(1-cross));
    bat.position.y=name==="right"?.72:name==="hook"?1.55:1.22;}
  u.spine.rotation.x=.22+(lean-.22)*step;u.spine.rotation.y=turn*s;
  const front=Math.max(0,stride)*step,rear=Math.max(0,-stride)*step;
  u.leftLeg.rotation.z=-.08-front;u.rightLeg.rotation.z=.08+rear;
  u.knees[0].rotation.x=.2+front;u.knees[1].rotation.x=.2+rear*.5;
  u.body.position.y=-.04-.1*(front+rear);
  if(name==="right"&&hitting){u.leftLeg.rotation.x=-1.1*step;u.knees[0].rotation.x=1.7*step;u.rightLeg.rotation.x=.25*step;u.knees[1].rotation.x=1.9*step;u.body.position.y=-.4*step;}
  const a=-.65-(hitting?s*(cross?.8:1.1):prep*.25);u.leftArm.rotation.x=u.rightArm.rotation.x=a;
  u.elbows[0].rotation.x=u.elbows[1].rotation.x=-.8*(1-s*.6);
  if(o.celebrate){bat.position.set(.4,2.25,0);bat.rotation.set(0,0,Math.PI);u.rightArm.rotation.x=-3;u.elbows[1].rotation.x=0;u.spine.rotation.set(0,0,0);}
}
function bowler(p,o){const u=p.userData;if(!u.spine||o.action!=="delivery")return;
  const spin=/spin/.test(o.style),t=o.t,gather=sm((t-.34)/.1)*(1-sm((t-.5)/.12)),thru=sm((t-.52)/.22);
  u.spine.rotation.y=gather*(spin?1.1:.7);
  u.spine.rotation.x=(t<.42?(spin?.1:.25):-.15*gather)+thru*(spin?.45:.95);
  if(t>=.42){u.elbows[0].rotation.x=-.2;u.elbows[1].rotation.x=0;u.knees[0].rotation.x=.1;}
}
window.CricketRig={make,reset,knees,crouch,batter,bowler};
})();
