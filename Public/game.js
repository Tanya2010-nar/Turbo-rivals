import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
const socket = io();
const $ = id => document.getElementById(id);
let roomCode="", slot=0, myId="", started=false, finished=false, distance=0, speed=0, steer=0;
let scene,camera,renderer,clock, cars=new Map(), roadGroup, myCar;
const keys={left:false,right:false,gas:false};
const FINISH=900;
function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2300)}
socket.on("connect",()=>{$("connection").textContent="● ONLINE";$("connection").style.color="#22d3ee";myId=socket.id});
socket.on("disconnect",()=>{$("connection").textContent="● RECONNECTING";$("connection").style.color="#fb7185"});
$("createBtn").onclick=()=>socket.emit("createRoom",{name:$("playerName").value.trim()||"Racer"});
$("joinBtn").onclick=()=>socket.emit("joinRoom",{code:$("roomCode").value,name:$("playerName").value.trim()||"Racer"});
socket.on("notice",msg=>{$("lobbyMessage").textContent=msg;toast(msg)});
socket.on("joined",data=>{roomCode=data.code;slot=data.slot;document.body.classList.add("playing");if(screen.orientation?.lock)screen.orientation.lock("landscape").catch(()=>{});$("lobby").classList.add("hidden");$("game").classList.remove("hidden");$("roomLabel").textContent=roomCode;$("myLabel").textContent=$("playerName").value||"YOU";$("myDot").style.background=slot===0?"#22d3ee":"#fb7185";$("hint").textContent=data.waiting?"Share the room code with a friend":"Race ready!";init3D();syncPlayers(data.players);});
socket.on("players",data=>{syncPlayers(data.players);if(data.count<2){started=false;$("raceStatus").textContent="WAITING FOR PLAYER 2…";$("hint").textContent="Your rival disconnected."}});
socket.on("raceStart",()=>{started=true;finished=false;distance=0;$("raceStatus").textContent="GO! GO! GO!";$("hint").textContent="W / ↑ to accelerate · A/D to steer";toast("Your race has started!")});
socket.on("opponentLeft",()=>toast("Your rival left the room."));
socket.on("raceOver",data=>{started=false;$("raceStatus").textContent="RACE FINISHED";$("rematchBtn").classList.remove("hidden");toast("Race complete! Hit rematch to race again.")});
socket.on("rematchStart",data=>{finished=false;started=true;distance=0;speed=0;$("rematchBtn").classList.add("hidden");$("raceStatus").textContent="GO! GO! GO!";syncPlayers(data.players)});
$("rematchBtn").onclick=()=>socket.emit("rematch");
$("leaveBtn").onclick=()=>location.reload();
function makeCar(color){
 const group=new THREE.Group();const paint=new THREE.MeshStandardMaterial({color,metalness:.55,roughness:.28});
 const body=new THREE.Mesh(new THREE.BoxGeometry(1.25,.42,2.3),paint);body.position.y=.55;group.add(body);
 const cabin=new THREE.Mesh(new THREE.BoxGeometry(.88,.42,1.05),new THREE.MeshStandardMaterial({color:0x172c43,metalness:.25,roughness:.18}));cabin.position.set(0,.94,-.12);group.add(cabin);
 const bumper=new THREE.Mesh(new THREE.BoxGeometry(1.3,.16,.18),new THREE.MeshStandardMaterial({color:0x111827}));bumper.position.set(0,.38,1.12);group.add(bumper);
 const wheelMat=new THREE.MeshStandardMaterial({color:0x090d14,roughness:.9});
 for(const x of [-.67,.67])for(const z of [-.72,.72]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.24,.24,.16,16),wheelMat);w.rotation.z=Math.PI/2;w.position.set(x,.3,z);group.add(w)}
 const lightMat=new THREE.MeshBasicMaterial({color:0xe0f2fe});
 for(const x of [-.42,.42]){const l=new THREE.Mesh(new THREE.BoxGeometry(.25,.12,.04),lightMat);l.position.set(x,.62,1.17);group.add(l)}
 return group;
}
function init3D(){
 const root=$("scene");scene=new THREE.Scene();scene.background=new THREE.Color(0x91b7d0);scene.fog=new THREE.Fog(0x91b7d0,35,150);
 camera=new THREE.PerspectiveCamera(62,root.clientWidth/root.clientHeight,.1,400);
 camera.position.set(0,8,13);camera.lookAt(0,0,-8);
 renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(root.clientWidth,root.clientHeight);renderer.shadowMap.enabled=true;root.innerHTML="";root.appendChild(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0xdceeff,0x536348,2));
 const sun=new THREE.DirectionalLight(0xffffff,2.2);sun.position.set(-10,20,12);sun.castShadow=true;scene.add(sun);
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(180,500),new THREE.MeshStandardMaterial({color:0x3f714d}));ground.rotation.x=-Math.PI/2;ground.position.set(0,-.12,-180);scene.add(ground);
 roadGroup=new THREE.Group();scene.add(roadGroup);
 const road=new THREE.Mesh(new THREE.PlaneGeometry(20,500),new THREE.MeshStandardMaterial({color:0x303944,roughness:.95}));road.rotation.x=-Math.PI/2;road.position.set(0,0,-180);roadGroup.add(road);
 for(let x of [-10,10]){const edge=new THREE.Mesh(new THREE.BoxGeometry(.25,.08,500),new THREE.MeshStandardMaterial({color:0xf8fafc}));edge.position.set(x,.05,-180);roadGroup.add(edge)}
 for(let z=20;z>-430;z-=18){const dash=new THREE.Mesh(new THREE.BoxGeometry(.22,.04,7),new THREE.MeshBasicMaterial({color:0xe5e7eb}));dash.position.set(0,.04,z);roadGroup.add(dash)}
 for(let z=25;z>-440;z-=28)for(let x of [-15,15]){const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.25,.4,2.8,7),new THREE.MeshStandardMaterial({color:0x65452d}));trunk.position.set(x,1.3,z);scene.add(trunk);const top=new THREE.Mesh(new THREE.ConeGeometry(2,5,8),new THREE.MeshStandardMaterial({color:0x1c6b4a}));top.position.set(x,4.5,z);scene.add(top)}
 const finish=new THREE.Group();for(let i=0;i<10;i++){const tile=new THREE.Mesh(new THREE.BoxGeometry(2,.08,1),new THREE.MeshBasicMaterial({color:i%2?0xffffff:0x111827}));tile.position.set(-9+i*2,.08,-395);finish.add(tile)}scene.add(finish);
 clock=new THREE.Clock();window.addEventListener("resize",resize);requestAnimationFrame(animate);
}
function resize(){if(!renderer)return;const r=$("scene");camera.aspect=r.clientWidth/r.clientHeight;camera.updateProjectionMatrix();renderer.setSize(r.clientWidth,r.clientHeight)}
function syncPlayers(players){
 for(const p of players){let car=cars.get(p.id);if(!car){car=makeCar(p.color);scene?.add(car);cars.set(p.id,car)}}
 for(const [id,car] of cars){if(!players.some(p=>p.id===id)){scene.remove(car);cars.delete(id)}}
 const opponent=players.find(p=>p.id!==myId);if(opponent)$("opponentLabel").textContent=opponent.name.toUpperCase();
 for(const p of players){const car=cars.get(p.id);if(!car)continue;if(p.id!==myId){car.position.set(p.x,.05,-p.z);car.rotation.y=p.heading}}
}
function animate(){
 requestAnimationFrame(animate);if(!renderer)return;const dt=Math.min(clock.getDelta(),.04);
 if(started&&!finished){
  const accel=keys.gas||keys.up;const left=keys.left||keys.a;const right=keys.right||keys.d;
  speed=THREE.MathUtils.clamp(speed+(accel?.48:-.12)*dt,0,1);
  steer=(right?1:0)-(left?1:0);
  const lateral=steer*(2.5+speed*3)*dt;
  const me=cars.get(myId);
  if(me){me.position.x=THREE.MathUtils.clamp(me.position.x+lateral,-8.8,8.8);me.position.z=-distance;me.rotation.y=-steer*.22}
  distance+=speed*42*dt;
  $("progress").textContent=Math.floor(distance)+" m";
  if(distance>=FINISH&&!finished){finished=true;speed=0;socket.emit("drive",{x:me?.position.x||0,z:distance,heading:me?.rotation.y||0,speed,finished:true});$("hint").textContent="Finish line crossed!"}
  if(me&&Math.random()<.22)socket.emit("drive",{x:me.position.x,z:distance,heading:me.rotation.y,speed,finished});
  if(me){camera.position.x+=(me.position.x*.35-camera.position.x)*.04;camera.position.z=-distance+13;camera.lookAt(me.position.x*.3,0,-distance-9)}
  roadGroup.position.z=-distance%18;
 }
 renderer.render(scene,camera);
}
function key(e,on){const k=e.key.toLowerCase();if(["arrowup","arrowleft","arrowright"," "].includes(k))e.preventDefault();if(k==="arrowup"||k==="w")keys.up=on;if(k==="arrowleft"||k==="a")keys.left=on;if(k==="arrowright"||k==="d")keys.right=on}
window.addEventListener("keydown",e=>key(e,true));window.addEventListener("keyup",e=>key(e,false));
function hold(id,keyName){const el=$(id);const down=e=>{e.preventDefault();keys[keyName]=true},up=e=>{e.preventDefault();keys[keyName]=false};el.addEventListener("pointerdown",down);["pointerup","pointerleave","pointercancel"].forEach(ev=>el.addEventListener(ev,up))}
hold("leftBtn","left");hold("rightBtn","right");hold("gasBtn","gas");
