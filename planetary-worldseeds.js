/* PACK Planet Fates / Star Systems — 2026-12-12.
 * Colony ownership requires a permanently bound Planet Fate.
 * The one-time player refund/reset is performed by the matching Supabase migration.
 */
(function(){
"use strict";
const REV="worldseed-20261212-v1", MAX_SYSTEMS=99, SLOTS=8;
let selectedSystem=0;
const olderMoneyCap=window.enforceMoneyCap, olderAshCap=window.enforceAshCap;
const originalSave=window.save;
function ready(){
 if(!S)return false;
 if(!Array.isArray(S.empireAssets))S.empireAssets=[];
 if(S.planetaryResetVersion!==REV){
  if(S.empireAssets.some(a=>a&&a.kind==="planet"))return false;
  // New commanders have no earlier planetary purchases to refund.
  S.planetaryResetVersion=REV;
  S.planetRefundV1=S.planetRefundV1||{units:0,soulAsh:0,method:"new-commander"};
 }
 if(!Array.isArray(S.starSystems))S.starSystems=[];
 if(!S.starSystems.length)S.starSystems.push(newSystem(0,false));
 if(!Array.isArray(S.worldSeeds))S.worldSeeds=[];
 return true;
}
function newSystem(index,dark){
 const roman=["I","II","III","IV","V","VI","VII","VIII"];
 const series=["OBSIDIAN","VESPER","AURORA","NYX","ECLIPSE","SOLSTICE","REQUIEM","NEBULA"];
 const number=String(index+1).padStart(3,"0"),prefix=series[index%series.length];
 return {id:"SYS-"+number,name:prefix+"-"+number,discoveredAt:Date.now(),planets:roman.map((r,i)=>({
  id:"SYS-"+number+"-"+r,name:prefix+" "+r,darkWorld:!!dark,surface:(index*7+i)%5,seedUid:null
 }))};
}
function allSystems(){if(!ready())return [];return S.starSystems;}
function allBound(){return empireAssets().filter(a=>a?.kind==="planet"&&a.worldSeedUid);}
function worldAt(si,pi){return allSystems()[si]?.planets?.[pi];}
function worldAsset(w){return empireAssets().findIndex(a=>a?.kind==="planet"&&a.worldSeedUid&&a.planetId===w.id);}
function surface(w){
 return '<div class="ws-landscape"><img src="./landscape.webp" alt="Alien planetary surface" decoding="async" style="display:block;width:100%;height:auto"><div class="ws-surface-tag">'+(w.darkWorld?'DARK WORLD':'PLANETARY SURFACE')+' · LANDSCAPE SCAN</div></div>';
}
function seedList(){return Array.isArray(S.worldSeeds)?S.worldSeeds:[];}
function saveAndRefresh(){save();if(page==="planets")planetaryChart();else render();}
window.save=function(){
 if(S&&!S.planetaryResetVersion&&!S.empireAssets?.some(a=>a?.kind==="planet"))ready();
 return originalSave();
};
function preserveRefundOverflow(currency,cap,ceilingKey){
 // Existing refund overflow remains spendable; ordinary income cannot raise its ceiling.
 let value=Math.max(0,Number(S[currency])||0),upper=Number(S[ceilingKey]);
 if(!Number.isFinite(upper)||upper<0)upper=Math.max(cap,value);
 if(value<upper)upper=Math.max(cap,value);
 S[currency]=Math.min(value,Math.max(cap,upper));
 S[ceilingKey]=Math.max(cap,upper);
}
window.enforceMoneyCap=function(){
 if(S?.planetaryResetVersion===REV&&S.planetRefundV1){
  S.bankMigration=1;
  preserveRefundOverflow("units",moneyCap(),"planetRefundUnitCeiling");
  enforceAshCap();
  return;
 }
 return olderMoneyCap();
};
window.enforceAshCap=function(){
 if(S?.planetaryResetVersion===REV&&S.planetRefundV1){
  S.ashCapMigration=true;
  preserveRefundOverflow("soulAsh",ashCap(),"planetRefundAshCeiling");
  return;
 }
 return olderAshCap();
};
window.discoverColony=function(dark){
 if(!ready()||S.starSystems.length>=MAX_SYSTEMS)return false;
 S.starSystems.push(newSystem(S.starSystems.length,!!dark));
 S.starAtlasUnlocked=true;
 save();return true;
};
window.colonyQuote=function(){return {count:0,cost:0,currency:"worldSeeds"};};
window.bulkColonize=function(){toast("Colonization requires a Planet Fate. Open a planet in STARMAP.");};
window.colonizePlanet=window.bulkColonize;
window.colonizeDarkWorld=window.bulkColonize;
window.sellPlanet=function(){toast("Bound Planet Fates and their colonies are permanent.");};
window.planetDiscoveryPanel=function(){
 if(!ready())return '<div class="panel">Reconnect to receive the planetary reset.</div>';
 return '<div class="panel"><h3>STAR SYSTEM DISCOVERY</h3>'+
 stat("Star systems",S.starSystems.length+" / 99")+
 stat("Potential colonies",S.starSystems.length*8+" / 792")+
 stat("Planet Fates available",seedList().length)+
 '<p>Exploration can reveal entire star systems. Colonization requires a Planet Fate; Dark discoveries reveal Dark star systems.</p>'+
 '<button class="full" onclick="go(\'planets\')">OPEN STARMAP</button></div>';
};
window.planetCountPanel=function(){
 if(!ready())return '<div class="panel">Reconnect to receive the planetary reset.</div>';
 const n=allBound(),systems=allSystems();
 return '<div class="panel"><h3>PLANETARY COMMAND · PLANET FATES</h3>'+
 stat("Star systems",systems.length+" / 99")+
 stat("Colonies",n.length+" / 792")+
 stat("Dark colonies",n.filter(a=>a.darkWorld).length)+
 stat("Unbound Planet Fates",seedList().length)+
 '<p>One Planet Fate per planet. Binding is permanent. No purchasing colonies with Units or Soul Ash.</p>'+
 '<button class="full" onclick="go(\'planets\')">EXPLORE STAR SYSTEMS</button>'+
 (n.length?'<button class="full" onclick="planetBulkHub()">MANAGE COLONY UPGRADES</button>':'')+'</div>';
};
window.starmapSelectSystem=function(si){selectedSystem=Math.max(0,Math.min(allSystems().length-1,si));planetaryChart();};
window.planetaryChart=function(){
 if(!ready()){
  document.getElementById("app").innerHTML='<div class="panel"><h2>PLANETARY RESET</h2><p>Your cloud save must be updated before the new Starmap can load. Reconnect and reload PACK.</p></div>';
  return;
 }
 S.starAtlasUnlocked=true;
 const systems=allSystems(),n=allBound(),cur=systems[Math.max(0,Math.min(selectedSystem,systems.length-1))];
 const si=systems.indexOf(cur),pageIndex=Math.floor(si/8);
 const picker=systems.slice(pageIndex*8,pageIndex*8+8).map((sys,j)=>
 '<button class="ws-system-tab '+(sys===cur?'active':'')+'" onclick="starmapSelectSystem('+(pageIndex*8+j)+')">'+esc(sys.name)+
 '<small>'+sys.planets.filter(p=>p.seedUid).length+'/8 COLONIES</small></button>').join("");
 const stars=Array.from({length:110},(_,i)=>'<circle cx="'+((i*137.51)%360)+'" cy="'+((i*i*17.13+13)%400)+'" r="'+(i%9===0?.8:.35)+'" fill="#b7d6e8" opacity="'+(.15+(i%5)*.13)+'"/>').join("");
 const rings=cur.planets.map((p,i)=>'<ellipse cx="180" cy="200" rx="'+(25+i*20)+'" ry="'+(31+i*23)+'" fill="none" stroke="'+(p.darkWorld?'#85519d':'#547b98')+'" stroke-width=".65" opacity=".58"/>').join("");
 const planets=cur.planets.map((p,i)=>{
 const angles=[-1.57,.28,2.5,-.85,1.35,3.35,-1.1,.62],a=angles[i],x=180+(25+i*20)*Math.cos(a),y=200+(31+i*23)*Math.sin(a);
 const owned=!!p.seedUid,label=p.name.split(" ").pop();
 return '<button class="ws-orbit-planet '+(p.darkWorld?'dark ':'')+(owned?'owned':'')+'" style="left:'+(x/3.6)+'%;top:'+(y/4)+'%;--orb:'+((p.surface||0)*35+10)+'deg;--planet-size:'+(24+(i%3)*3)+'px" onclick="planetWorldView('+si+','+i+')" aria-label="'+esc(p.name)+' · '+(owned?'Colonized':'Uncolonized')+'"><span class="ws-orb"></span><span class="ws-orbit-label">'+esc(label)+(owned?' ◆':'')+'</span></button>';
 }).join("");
 const orbit='<div class="ws-orbit-map" onclick="wsNearestPlanet(event,'+si+')"><svg viewBox="0 0 360 400" preserveAspectRatio="none" aria-hidden="true">'+stars+rings+'</svg><span class="ws-sun" aria-hidden="true"></span>'+planets+'</div><div class="ws-orbit-legend">○ UNCOLONIZED &nbsp; ◆ COLONIZED · TAP A PLANET</div>';
 document.getElementById("app").innerHTML='<div class="ws-map">'+
 '<h2>STARMAP</h2>'+ '<div class="ws-selected"><h3>✦ '+esc(cur.name)+'</h3><small>8 PLANETARY POSITIONS · '+cur.planets.filter(p=>p.seedUid).length+' COLONIZED</small>'+
 orbit+'</div>'+
 '<p>PLANET FATES · PERMANENT COLONIES</p>'+
 '<div class="ws-metrics">'+stat("Systems",systems.length+"/99")+stat("Colonies",n.length+"/792")+stat("Unbound Planet Fates",seedList().length)+'</div>'+
 '<div class="ws-system-select"><button onclick="starmapSelectSystem('+(Math.max(0,(pageIndex-1)*8))+')" '+(!pageIndex?'disabled':'')+'>◀</button>'+
 '<span>STAR SYSTEMS · PAGE '+(pageIndex+1)+' / '+Math.ceil(systems.length/8)+'</span>'+
 '<button onclick="starmapSelectSystem('+(Math.min(systems.length-1,(pageIndex+1)*8))+')" '+((pageIndex+1)*8>=systems.length?'disabled':'')+'>▶</button></div>'+
 '<div class="ws-system-tabs">'+picker+'</div>'+

 '<div class="panel"><h3>COLONY MANAGEMENT</h3>'+
 '<p>Tap a planet to see its surface, then bind a Planet Fate to colonize it. Worlds cannot be sold, reassigned or colonized without a card.</p>'+
 (n.length?'<button class="full" onclick="planetBulkHub()">BULK COLONY UPGRADES</button>':'')+
 '<button class="full" onclick="planetRoster(false,0)">OWNED COLONIES</button></div></div>';
 save();
};
window.planetWorldView=function(si,pi){
 if(!ready())return;
 const w=worldAt(si,pi);if(!w)return;
 const i=worldAsset(w);if(i>=0)return planetDashboard(i);
 modal('<h2>'+esc(w.name)+'</h2>'+surface(w)+
 stat("System",esc(allSystems()[si].name))+stat("World type",w.darkWorld?"Dark Planet":"Normal Planet")+
 stat("Colonization","Unclaimed")+
 '<p>This world requires one Planet Fate. Once bound, the card cannot be moved or recovered.</p>'+
 '<button class="full ws-colonize" onclick="worldSeedPicker('+si+','+pi+')">COLONIZE</button>'+
 '<button class="full" onclick="closeModal()">BACK TO STARMAP</button>');
};
window.worldSeedPicker=function(si,pi){
 const w=worldAt(si,pi);if(!w||w.seedUid)return;
 const seeds=seedList();
 modal('<h2>CHOOSE A PLANET FATE</h2>'+surface(w)+
 '<p>Select a Planet Fate to permanently bind to '+esc(w.name)+'.</p>'+
 (!seeds.length?'<div class="panel center"><h3>NO PLANET FATES AVAILABLE</h3><p>Planet Fate cards have not been released. This planet will remain uncolonized.</p></div>':
 seeds.map((f,i)=>'<button class="full" onclick="bindWorldSeed('+si+','+pi+','+i+')">'+esc(f.name||"Planet Fate")+
 ' · '+esc(f.rarity||"UNCLASSIFIED")+'</button>').join(""))+
 '<button class="full" onclick="planetWorldView('+si+','+pi+')">BACK</button>');
};
window.bindWorldSeed=function(si,pi,seedIndex){
 if(!ready()||busy||autoMode)return;
 const w=worldAt(si,pi),seed=seedList()[seedIndex];
 if(!w||w.seedUid||!seed||seed.uid==null)return toast("Planet Fate unavailable");
 if(empireAssets().filter(a=>a?.kind==="planet").length>=MAX_SYSTEMS*SLOTS)return toast("Colony capacity reached");
 if(!confirm("Permanently bind "+(seed.name||"Planet Fate")+" to "+w.name+"? This cannot be undone."))return;
 const id=String(seed.uid);
 if(empireAssets().some(a=>a.worldSeedUid===id))return toast("Planet Fate already bound");
 S.worldSeeds.splice(seedIndex,1);
 w.seedUid=id;w.seedName=seed.name||"Planet Fate";w.boundAt=Date.now();
 empireAssets().push({kind:"planet",name:w.name,planetId:w.id,systemId:allSystems()[si].id,
  worldSeedUid:id,worldSeedName:w.seedName,darkWorld:!!w.darkWorld,lv:1,plots:Array(6).fill(null)});
 save();planetDashboard(empireAssets().length-1);
};
window.planetDashboard=function(i){
 const a=empireAssets()[i];if(!a||a.kind!=="planet")return;
 if(!a.worldSeedUid)return toast("Legacy planet not available. Reload your cloud save.");
 const w=allSystems().flatMap(s=>s.planets).find(p=>p.id===a.planetId);
 const displayWorld=w||{name:a.name,darkWorld:a.darkWorld,surface:0};
 const research=a.kaijuResearch||0;
 modal('<h2>'+esc(a.name)+'</h2>'+surface(displayWorld)+
 stat("Planet Fate",esc(a.worldSeedName||"Bound Planet Fate"))+
 stat("Colony level",(a.lv||1)+"/99")+
 stat("Type",a.darkWorld?"DARK":"NORMAL")+
 '<div class="panel">'+planetIndicator(a)+'</div>'+
 (research?stat("Kaiju Research",research+"/99"): '')+
 '<div class="grid">'+
 kcBtn("planetUpgradeMenu("+i+")","UPGRADES",!!research)+
 kcBtn("planetPlots("+i+")","BUILDING PLOTS",!!research)+
 kcBtn("planetSpecialize("+i+")","SPECIALIZE",!!research)+
 '</div>'+
 (a.darkWorld?kcBtn("upgradeAshGenerator("+i+")","ASH GENERATOR",!!research):'')+
 (research?kcBtn("kResearch()","KAIJU RESEARCH"):kcBtn("bulkFinishMenu("+i+")","CONSTRUCTION"))+
 '<div class="panel center"><small>PERMANENT BINDING · THIS COLONY CANNOT BE SOLD</small></div>'+
 '<button class="full" onclick="closeModal()">BACK TO STARMAP</button>');
};
window.planetRoster=function(dark,p){
 const rows=empireAssets().map((a,i)=>({a,i})).filter(x=>x.a?.kind==="planet"&&x.a.worldSeedUid);
 p=Math.max(0,Number(p)||0);
 const pages=Math.max(1,Math.ceil(rows.length/8));p=Math.min(p,pages-1);
 modal('<h2>OWNED COLONIES · '+rows.length+'/792</h2>'+
 '<div class="row"><button '+(!p?'disabled':'')+' onclick="planetRoster(false,'+(p-1)+')">PREV</button>'+
 '<span>PAGE '+(p+1)+' / '+pages+'</span><button '+(p+1>=pages?'disabled':'')+' onclick="planetRoster(false,'+(p+1)+')">NEXT</button></div>'+
 rows.slice(p*8,p*8+8).map(({a,i})=>'<button class="full" onclick="planetDashboard('+i+')">'+
 esc(a.name)+' · LV '+a.lv+(a.darkWorld?' · DARK':'')+'</button>').join("")+
 (!rows.length?'<p>No colonies. You need a Planet Fate to establish one.</p>':'')+
 '<button class="full" onclick="closeModal()">CLOSE</button>');
};
const css=document.createElement("style");
css.textContent='.ws-map>h2{text-align:center;letter-spacing:.22em}.ws-map>p{text-align:center;color:#9ea7bb;letter-spacing:.14em;font-size:10px}.ws-metrics{padding:8px;background:#0a0c15;border:1px solid #455166;border-radius:9px}.ws-system-select{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:10px;letter-spacing:.1em;margin:16px 0 8px}.ws-system-select button{min-width:42px}.ws-system-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}.ws-system-tab{min-width:0;white-space:normal;text-align:left;padding:10px;font-size:11px;background:#0f1520;border:1px solid #3e4c64}.ws-system-tab.active{border-color:#c1cce9;background:#252738}.ws-system-tab small{display:block;margin-top:5px;font-size:9px}.ws-selected{background:radial-gradient(ellipse at 40% 8%,#273b54,#080a10 65%);border:1px solid #485b74;border-radius:10px;padding:13px;margin:14px 0}.ws-selected h3{font-size:15px;color:#e3e8f8}.ws-planets{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:15px}.ws-planet{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-width:0;min-height:134px;padding:12px 5px;background:#0a0f1a;border:1px solid #3b4c65;border-radius:9px;white-space:normal}.ws-planet.dark{background:#180e24;border-color:#684482}.ws-planet strong{font-size:11px;line-height:1.25;overflow-wrap:anywhere}.ws-planet small{font-size:9px;color:#9aabc6}.ws-orb{display:block;width:61px;height:61px;border-radius:50%;background:repeating-linear-gradient(calc(var(--orb)),#4b7d95 0,#84bec8 7px,#1a354c 15px);box-shadow:inset -19px -12px 15px #000e,0 0 17px #8acaff50}.ws-planet.dark .ws-orb{background:repeating-linear-gradient(calc(var(--orb)),#402758 0,#7d409b 7px,#17102b 15px);box-shadow:inset -19px -12px 15px #000e,0 0 17px #e286ff45}.ws-landscape{position:relative;margin:12px 0;border:1px solid #52627a;border-radius:8px;overflow:hidden;background:#080a13}.ws-landscape svg{width:100%;display:block;aspect-ratio:5/2}.ws-surface-tag{position:absolute;bottom:0;left:0;right:0;text-align:center;font-size:9px;letter-spacing:.12em;padding:7px;background:#03050aa8;color:#c9dafa}.ws-colonize{background:linear-gradient(100deg,#423352,#162f42);border-color:#a7b9ef;font-weight:bold;letter-spacing:.14em;min-height:56px}';
css.textContent+='.ws-orbit-map{position:relative;width:100%;aspect-ratio:9/10;overflow:hidden;background:radial-gradient(ellipse at center,#142332 0%,#080f19 48%,#03060b 100%);border:1px solid #344858;border-radius:8px;margin-top:12px}.ws-orbit-map svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}.ws-sun{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:13px;height:13px;border-radius:50%;background:#fff1ba;box-shadow:0 0 8px 4px #ffad45,0 0 28px 9px #e57a2855}.ws-orbit-planet{position:absolute;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;width:44px;height:44px;min-width:0;min-height:0;padding:0;border:0;background:transparent;overflow:visible;z-index:2}.ws-orbit-planet .ws-orb{width:var(--planet-size);height:var(--planet-size);flex:none;box-shadow:inset -5px -3px 5px #000b,0 0 7px #8acaff60}.ws-orbit-planet.dark .ws-orb{background:linear-gradient(135deg,#a363c5,#27113f);box-shadow:inset -5px -3px 5px #000b,0 0 8px #b66cff80}.ws-orbit-planet.owned .ws-orb{outline:1px solid #8df5d5;outline-offset:3px}.ws-orbit-label{position:absolute;top:35px;left:50%;transform:translateX(-50%);font-size:9px;letter-spacing:.08em;color:#c4d7e6;white-space:nowrap;text-shadow:0 1px 4px #000}.ws-orbit-legend{text-align:center;font-size:9px;letter-spacing:.06em;color:#9fb6c8;margin-top:10px}';
css.textContent+='.ws-selected{padding:4px;margin:4px 0 12px}.ws-selected h3{margin:4px 6px}.ws-selected>small{margin-left:6px}.ws-orbit-map{margin-top:5px;overflow:visible;touch-action:manipulation}.ws-orbit-planet{width:56px!important;height:56px!important;min-width:56px!important;min-height:56px!important;margin:0!important;padding:0!important;touch-action:manipulation;cursor:pointer;box-shadow:none!important}.ws-orbit-planet .ws-orb,.ws-orbit-label,.ws-sun{pointer-events:none}.ws-orbit-label{top:42px;font-size:11px;background:#080d16b0;padding:1px 4px;border-radius:4px}.ws-orbit-planet:active .ws-orb{outline:2px solid #fff;outline-offset:3px}'; 
css.textContent+='.ws-orbit-map .ws-orbit-planet{position:absolute!important;display:flex!important;align-items:center!important;justify-content:center!important;width:calc(var(--planet-size)*2)!important;height:calc(var(--planet-size)*2)!important;min-width:0!important;min-height:0!important;max-width:none!important;border:1px solid #a5c9e67a!important;border-radius:50%!important;background:#8bbbd51a!important;transform:translate(-50%,-50%)!important;pointer-events:auto!important;z-index:5;touch-action:manipulation}.ws-orbit-map .ws-orbit-planet .ws-orb{pointer-events:none!important}.ws-orbit-map .ws-orbit-label{top:100%;pointer-events:none!important}.ws-orbit-map .ws-orbit-planet:active{background:#a5c9e655!important;border-color:#fff!important}';
document.head.appendChild(css);
})();

window.wsNearestPlanet=function(e,si){if(e.target.closest(".ws-orbit-planet"))return;const map=e.currentTarget;const buttons=Array.from(map.querySelectorAll(".ws-orbit-planet"));let best=-1,dist=Infinity;buttons.forEach((b,i)=>{const r=b.getBoundingClientRect(),l=b.querySelector(".ws-orbit-label").getBoundingClientRect();const d=Math.min(Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2),Math.hypot(e.clientX-l.left-l.width/2,e.clientY-l.top-l.height/2));if(d<dist){dist=d;best=i;}});if(best>=0&&dist<=Math.max(48,map.clientWidth*.16))planetWorldView(si,best);};
{const style=document.createElement("style");style.textContent=".ws-orbit-map .ws-orbit-planet{width:64px!important;height:64px!important;min-width:64px!important;min-height:64px!important}.ws-orbit-map .ws-orbit-label{pointer-events:auto!important;top:46px;padding:5px 8px!important;cursor:pointer;touch-action:manipulation}";document.head.append(style);}
