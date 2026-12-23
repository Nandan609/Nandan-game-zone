// Seating, instanced crowd, floodlights, scoreboards, pitch wear and distance detail. All procedural.
(function(){
function build(THREE,scene,lite,s){
  const calm=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const pts=[],ROWS=12;for(let i=0;i<=ROWS;i++){const r=39+i*1.4,y=.8+i;pts.push(new THREE.Vector2(r,y),new THREE.Vector2(r+1.4,y));}
  const bowl=new THREE.Mesh(new THREE.LatheGeometry(pts,96),new THREE.MeshStandardMaterial({color:0x2d4a6b,roughness:.9,side:THREE.DoubleSide}));
  bowl.receiveShadow=false;scene.add(bowl);
  const cols=[0xe9e4d8,0x1f6fd1,0xf4c20d,0xd8453a,0x2f9e63,0xf08a3c,0x222831],per=lite?350:1100,dummy=new THREE.Object3D(),col=new THREE.Color(),crowd=[];
  const person=new THREE.CylinderGeometry(.18,.28,.75,5);
  for(let g=0;g<3;g++){const m=new THREE.InstancedMesh(person,new THREE.MeshLambertMaterial(),per);
    for(let i=0;i<per;i++){const row=(Math.random()*ROWS)|0,a=Math.random()*Math.PI*2,r=39.8+row*1.4;
      dummy.position.set(Math.sin(a)*r,1.2+row,Math.cos(a)*r);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);
      m.setColorAt(i,col.setHex(cols[(Math.random()*cols.length)|0]));}
    scene.add(m);crowd.push(m);}
  const roof=new THREE.Mesh(new THREE.RingGeometry(55,62,96),new THREE.MeshStandardMaterial({color:0xdfe6ee,side:THREE.DoubleSide}));
  roof.rotation.x=-Math.PI/2;roof.position.y=15.6;scene.add(roof);
  const lamp=new THREE.SphereGeometry(.32,6,5),glow=new THREE.MeshBasicMaterial({color:0xffffff});
  for(const [x,z] of [[-42,-42],[42,-42],[-42,42],[42,42]]){
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.25,.5,26,8),new THREE.MeshStandardMaterial({color:0x8a97a6}));pole.position.set(x,13,z);scene.add(pole);
    const head=new THREE.Group();head.position.set(x,27,z);head.lookAt(0,0,0);
    for(let i=0;i<15;i++){const b=new THREE.Mesh(lamp,glow);b.position.set((i%5-2)*.9,(Math.floor(i/5)-1)*.8,0);head.add(b);}
    scene.add(head);}
  const fill=new THREE.DirectionalLight(0xcfe0ff,.35);fill.position.set(30,25,-30);scene.add(fill);
  // scoreboards
  const c=document.createElement("canvas");c.width=512;c.height=208;const q=c.getContext("2d"),b=s.battingTeam;
  q.fillStyle="#07101f";q.fillRect(0,0,512,208);q.textAlign="center";q.fillStyle="#fff";q.font="700 34px sans-serif";
  q.fillText(String(s.teamNames?.[b]||"Batting").slice(0,22),256,46);
  q.fillStyle="#facc15";q.font="800 80px sans-serif";q.fillText(s.runs[b]+"-"+s.wickets[b],256,128);
  q.fillStyle="#9fd3ff";q.font="600 28px sans-serif";
  q.fillText("Overs "+Math.floor(s.balls/6)+"."+s.balls%6+(s.innings===2?"  Target "+s.target:""),256,182);
  const tex=new THREE.CanvasTexture(c),bm=new THREE.MeshBasicMaterial({map:tex});
  for(const z of [-45,45]){const p=new THREE.Mesh(new THREE.PlaneGeometry(14,5.7),bm);p.position.set(0,12,z);p.rotation.y=z<0?0:Math.PI;scene.add(p);}
  // worn areas on the pitch
  const wear=new THREE.MeshBasicMaterial({color:0x6e5130,transparent:true,opacity:.22,depthWrite:false});
  for(const z of [-7.6,-3,3.4,7.6]){const w=new THREE.Mesh(new THREE.CircleGeometry(.75,20),wear);w.rotation.x=-Math.PI/2;w.scale.set(1,1.7,1);w.position.set((z%2)*.2,.056,z);scene.add(w);}
  return{tick(now,cheer){if(calm)return;crowd.forEach((m,i)=>{m.position.y=Math.abs(Math.sin(now*(.002+cheer*.008)+i*2.1))*(.05+.35*cheer);});}};
}
// hide small parts on far players
function lod(players,camera){players.forEach(p=>{let f=p.userData.fine;
  if(!f){f=p.userData.fine=[];p.traverse(o=>{const g=o.geometry&&o.geometry.parameters;if(g&&((g.radius&&g.radius<=.04)||(g.width&&g.width<=.02)))f.push(o);});}
  const near=camera.position.distanceTo(p.position)<22;f.forEach(o=>{o.visible=near;});});}
window.CricketStadium={build,lod};
})();
