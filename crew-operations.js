/* PACK — Crew Operations v1: deterministic eight-stat fleet specializations.
   No save migration: stats are derived from existing Charter cards and equipment. */
(function(){
"use strict";
const FIELDS=[
 ["combat","COMBAT","Attack effectiveness in hostile encounters"],
 ["discovery","DISCOVERY","Planets, anomalies and hidden loot"],
 ["survival","SURVIVAL","Defensive resilience in dangerous encounters"],
 ["engineering","ENGINEERING","Battlefield repairs and healing"],
 ["navigation","NAVIGATION","Expedition turnaround speed"],
 ["salvage","SALVAGE","Recovered units and ship supplies"],
 ["research","RESEARCH","Expedition XP and rune discoveries"],
 ["command","COMMAND","Coordination and balanced crew efficiency"]
];
const PROFILES={
 ship:[51,51,58,52,50,48,46,55],
 pilot:[37,79,50,44,92,45,57,81],
 warfighter:[94,33,87,41,44,42,25,62],
 engineer:[36,56,74,93,53,82,88,53],
 part:[46,49,60,66,52,59,55,40],
 gear:[54,46,59,56,49,53,47,41],
 rune:[47,50,55,57,50,51,56,50]
};
const SPECIAL={
 "part:0":[94,35,47,42,40,45,22,36],
 "part:1":[27,36,97,62,35,48,36,42],
 "part:2":[29,91,51,52,81,59,67,45],
 "part:3":[30,95,45,61,67,75,91,45],
 "part:4":[36,67,93,60,75,35,42,42],
 "part:5":[31,40,81,98,40,78,64,50],
 "gear:0":[90,30,47,32,35,49,31,40],
 "gear:1":[32,40,95,57,35,43,35,42],
 "gear:2":[35,51,88,95,40,59,70,48],
 "gear:3":[29,77,49,75,98,47,63,64]
};
const WEIGHT={ship:.80,pilot:1.5,warfighter:1.5,engineer:1.5,part:.5,gear:.16,rune:.045};
const REQUIREMENTS={
 explore:[35,58,49,43,58,54,47,45],
 pirate:[65,30,63,48,44,48,31,55],
 dark:[65,47,65,56,53,52,50,58],
 system:[73,59,72,64,60,64,62,66],
 nebula:[58,72,65,71,66,64,72,67],
 treasure:[40,75,54,55,68,78,56,50],
 kaiju:[80,61,80,73,61,63,76,69]
};
const clamp=(n,a=0,b=99)=>Math.max(a,Math.min(b,Number.isFinite(n)?n:a));
const fmtNumber=n=>String(Math.round(n));
function baseStats(c){
 if(!c)return Array(8).fill(0);
 const base=SPECIAL[c.kind+":"+c.id]||PROFILES[c.kind]||PROFILES.gear;
 const level=clamp(Number(c.lv)||1,1,99),tier=clamp(Number(c.tier)||0,0,12),id=Number(c.id)||0;
 return base.map((v,i)=>clamp(v+(((id*11+i*7)%15)-7)+tier*1.9+(level-1)*.19+(c.pirate?5:0)+(c.treasureHunter&&[1,5].includes(i)?11:0)));
}
function cardStats(card,deep=false){
 if(!card)return Array(8).fill(0);
 const total=Array(8).fill(0),seen=new Set();
 let weightSum=0;
 function add(c,depth){
  if(!c||seen.has(c.uid)||depth>5)return;
  seen.add(c.uid);
  const w=WEIGHT[c.kind]||.1,vals=baseStats(c);
  vals.forEach((v,i)=>total[i]+=v*w);weightSum+=w;
  if(deep)(c.slots||[]).forEach(id=>add(charterFind(id),depth+1));
 }
 add(card,0);
 return total.map(x=>clamp(x/Math.max(.01,weightSum)));
}
function shipStats(ship){
 if(!ship)return Array(8).fill(0);
 const vals=cardStats(ship,true),command=vals[7],coordination=1+command*.00065;
 return vals.map((v,i)=>clamp(i===7?v:v*coordination));
}
function crewMetrics(ship,mission){
 const card=typeof ship==="object"&&ship?.kind==="ship"&&ship.uid!=null?ship:charterFind(ship?.charter);
 const scores=shipStats(card),key=REQUIREMENTS[mission]?mission:mission==="dark"?"dark":"explore";
 const needs=REQUIREMENTS[key],passes=scores.filter((x,i)=>x>=needs[i]).length;
 let level=passes===8?3:passes>=7?2:passes>=5?1:0;
 if(passes===8&&scores.every((x,i)=>x>=needs[i]+12))level=4;
 const bonuses=[0,.05,.10,.20,.30],names=["UNBALANCED","COMPETENT","BALANCED","ELITE","PERFECTLY BALANCED"];
 return {scores,needs,passes,level,bonus:bonuses[level],name:names[level],mission:key};
}
window.packCrewMetrics=crewMetrics;
window.packCrewAttributes=FIELDS;
window.packCrewInterval=function(a){
 const m=crewMetrics(a,a?.mission),base=S.warBannerUntil>Date.now()?4000:8000;
 return Math.max(4000,Math.round(base*(1-.18*m.scores[4]/100-.08*m.bonus)));
};
window.packCrewRewards=function(a){
 const m=crewMetrics(a,a?.mission);
 return {units:1+.24*m.scores[5]/100+.5*m.bonus,
         xp:1+.25*m.scores[6]/100+.5*m.bonus};
};
function infoRows(values,needs){
 return '<div class="pack-crew-stat-grid">'+FIELDS.map((x,i)=>{
  const value=Math.round(values[i]),weak=needs&&value<needs[i];
  return '<div class="pack-crew-stat"><span>'+x[1]+'</span><div class="pack-crew-bar"><i style="width:'+value+'%;background:'+(weak?"#be655f":"#76aec5")+'"></i>'+(needs?'<b style="left:'+needs[i]+'%"></b>':'')+'</div><strong style="color:'+(weak?"#ec9d93":"#d9e9f3")+'">'+value+'</strong></div>';
 }).join("")+'</div>';
}
function shipSummary(ship,mission){
 const m=crewMetrics(ship,mission);
 return '<section class="pack-crew-summary"><div class="pack-crew-summary-top"><strong>STARSHIP READINESS</strong><span>'+m.name+' · +'+Math.round(m.bonus*100)+'% SYNERGY</span></div><small>'+m.passes+'/8 mission requirements met · '+m.mission.toUpperCase()+' · lower bars indicate areas needing specialists</small>'+infoRows(m.scores,m.needs)+'<small>Stats are inherited from the ship, three crew stations, installed parts, equipment and runes. Matching each mission’s needs improves your bonuses.</small></section>';
}
function cardSummary(c){return '<section class="pack-crew-summary"><strong>STARSHIP ATTRIBUTES</strong>'+infoRows(cardStats(c,true))+'<small>Combat · Discovery · Survival · Engineering · Navigation · Salvage · Research · Command</small></section>';}
const previousModifiers=fleetModifiers;
fleetModifiers=function(a){
 const mods=previousModifiers(a),m=crewMetrics(a,a?.mission),v=m.scores;
 mods.atk*=1+.24*v[0]/100+m.bonus;
 mods.def*=1+.22*v[2]/100+m.bonus;
 mods.heal*=1+.20*v[3]/100+m.bonus;
 mods.find=Math.min(.8,mods.find+.07*v[1]/100+.025*v[6]/100+.08*m.bonus);
 return mods;
};
const previousExtra=fleetExtra;
fleetExtra=function(a){
 previousExtra(a);
 const m=crewMetrics(a,a?.mission),v=m.scores;
 if(Math.random()<.008*v[5]/100)S.items.push(newObject(rand(10),threat().tier));
 if(Math.random()<.007*v[6]/100)S.runes.push(newObject(rand(6),threat().tier));
 if(Math.random()<.0015*v[1]/100)discoverColony(false);
};
const previousFleetCard=charterFleetCard;
charterFleetCard=function(a,i){
 const html=previousFleetCard(a,i),extra=shipSummary(a,a?.mission);
 return html.endsWith("</div>")?html.slice(0,-6)+extra+"</div>":html+extra;
};
const previousDeck=legacyCommandDeck;
legacyCommandDeck=function(id){
 previousDeck(id);
 const el=document.querySelector("#modal .cmd-deck"),c=charterFind(id);
 if(el&&c)el.insertAdjacentHTML("beforeend",shipSummary(c,"explore"));
};
const previousInspect=legacyCharterInspect;
legacyCharterInspect=function(id){
 previousInspect(id);
 const root=document.querySelector("#modal"),c=charterFind(id);
 if(root&&c&&c.kind!=="ship")root.insertAdjacentHTML("beforeend",cardSummary(c));
};
const previousPreview=crewPreview;
crewPreview=function(uid){
 previousPreview(uid);
 const c=charterFind(uid),target=document.querySelector("#modal .cmd-preview");
 if(!c||!target)return;
 let impact="";
 if(crewPick){
  const parent=charterFind(crewPick.id);
  if(parent){
   const before=cardStats(parent,true),slots=[...(parent.slots||[])];
   slots[crewPick.i]=uid;
   const after=cardStats({...parent,slots},true);
   const gained=after.map((v,i)=>({name:FIELDS[i][1],value:Math.round(v-before[i])})).filter(v=>v.value>0).sort((a,b)=>b.value-a.value).slice(0,3);
   impact=gained.length?'<p class="pack-crew-impact">Projected station improvements: '+gained.map(x=>x.name+' +'+x.value).join(' · ')+'</p>':'';
  }
 }
 target.insertAdjacentHTML("beforeend",cardSummary(c)+impact);
};
const SORTS=[["power","Strongest"],["rarity","Highest rarity"],["name","Name A–Z"],["balance","Balanced fit"],...FIELDS.map(x=>[x[0],x[1]])];
const options=()=>SORTS.map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join("");
let shipPickerPage=0,crewPickerPage=0,shipSort="power",shipQuery="";
function eligibleGrouped(kind,predicate){
 const groups=new Map();
 for(const c of charterCards()){
  if(c.kind!==kind||charterUsed(c.uid)||predicate&&!predicate(c))continue;
  const key=[c.kind,charterFullName(c),!!c.pirate,!!c.treasureHunter].join("|");
  const found=groups.get(key);
  if(!found)groups.set(key,{card:c,count:1});
  else{found.count++;if(charterPower(c)>charterPower(found.card))found.card=c;}
 }
 return [...groups.values()];
}
function choiceWeight(entry,sort,parent,station){
 const c=entry.card;
 if(sort==="rarity")return charterRank(c)*1e6+charterPower(c);
 if(sort==="power")return charterPower(c);
 if(sort==="balance"){
  if(parent){
   const slots=[...(parent.slots||[])];slots[station]=c.uid;
   const m=cardStats({...parent,slots},true);
   return Math.min(...m)*2+m.reduce((a,b)=>a+b,0)*.12;
  }
  const vals=cardStats(c,true);return Math.min(...vals)*2+vals.reduce((a,b)=>a+b,0)*.12;
 }
 const i=FIELDS.findIndex(x=>x[0]===sort);
 return i<0?0:cardStats(c,true)[i];
}
function sortEntries(rows,sort,parent,station){
 return rows.sort((a,b)=>sort==="name"?charterFullName(a.card).localeCompare(charterFullName(b.card)):
 choiceWeight(b,sort,parent,station)-choiceWeight(a,sort,parent,station)||charterPower(b.card)-charterPower(a.card));
}
function tile(entry,sort,action){
 const c=entry.card,vals=cardStats(c,true),i=FIELDS.findIndex(x=>x[0]===sort),top=i>=0?i:vals.indexOf(Math.max(...vals));
 return '<button class="pack-crew-tile" onclick="'+action+'('+c.uid+')" title="'+esc(charterFullName(c))+'">'
 +'<div class="pack-crew-art">'+crewArt(c)+'</div>'
 +(entry.count>1?'<span class="pack-crew-stack">×'+entry.count+'</span>':'')
 +'<strong>'+esc(charterFullName(c))+'</strong>'
 +'<small>'+esc(RARITIES[c.tier]||"CHARTER")+' · LV '+(c.lv||1)+'</small>'
 +'<span class="pack-crew-primary">'+FIELDS[top][1]+' '+fmtNumber(vals[top])+'</span>'
 +'<small>POWER '+fmt(charterPower(c))+'</small></button>';
}
window.packCrewShipMove=function(n){shipPickerPage=Math.max(0,shipPickerPage+n);drawShips();};
window.packCrewPickerMove=function(n){crewPickerPage=Math.max(0,crewPickerPage+n);crewDraw();};
charterCreate=function(){
 shipPickerPage=0;shipSort="power";shipQuery="";
 modal('<div class="pack-crew-picker"><h2>CREATE CREW · SELECT SHIP</h2><p>Choose an available ship. Each design is displayed once, with its available copy count.</p>'
 +'<input id="packShipSearch" placeholder="Search ships" oninput="packCrewShipSearch()">'
 +'<select id="packShipSort" onchange="packCrewShipSearch()">'+options()+'</select>'
 +'<div id="packShipCount"></div><div id="packShipChoices" class="pack-crew-choice-grid"></div>'
 +'<div id="packShipPages"></div>'+claimButton()+'</div>');
 drawShips();
};
window.packCrewShipSearch=function(){shipPickerPage=0;drawShips();};
function drawShips(){
 const root=document.querySelector("#packShipChoices");
 if(!root)return;
 shipSort=document.querySelector("#packShipSort")?.value||"power";
 shipQuery=(document.querySelector("#packShipSearch")?.value||"").toLowerCase().trim();
 const rows=sortEntries(eligibleGrouped("ship",c=>!shipQuery||charterSearchName(c).toLowerCase().includes(shipQuery)),shipSort);
 const pageSize=60,total=Math.max(1,Math.ceil(rows.length/pageSize));
 shipPickerPage=clamp(shipPickerPage,0,total-1);
 root.innerHTML=rows.slice(shipPickerPage*pageSize,(shipPickerPage+1)*pageSize).map(x=>tile(x,shipSort,"commandDeck")).join("")||"<p>No unassigned ships found.</p>";
 document.querySelector("#packShipCount").textContent=rows.length+" unique ship designs · "+rows.reduce((n,r)=>n+r.count,0)+" available cards";
 document.querySelector("#packShipPages").innerHTML=total>1?'<div class="pack-crew-pages"><button onclick="packCrewShipMove(-1)" '+(!shipPickerPage?"disabled":"")+'>PREVIOUS</button><span>PAGE '+(shipPickerPage+1)+' / '+total+'</span><button onclick="packCrewShipMove(1)" '+(shipPickerPage+1>=total?"disabled":"")+'>NEXT</button></div>':"";
}
charterChoose=function(id,i){
 if(charterLocked(id))return toast("Established crew assignments are permanent");
 const c=charterFind(id),k=c&&charterSlots(c)[i];
 if(!k)return;
 crewPick={id,i,k};crewPickerPage=0;
 modal('<div class="cmd-deck pack-crew-picker"><small>'+charterName(c)+' · STATION '+(i+1)+'</small><h2>SELECT '+k.toUpperCase()+'</h2>'
 +'<p>Only available unique cards appear. Sort by an attribute to recruit the specialist you need.</p>'
 +'<input id="crewSearch" placeholder="Search cards" oninput="packCrewPickerReset()">'
 +'<div class="pack-crew-controls"><select id="crewSort" onchange="packCrewPickerReset()">'+options()+'</select>'
 +'<select id="packCrewSpecialty" onchange="packCrewPickerReset()"><option value="all">ALL SPECIALTIES</option>'+FIELDS.map(x=>'<option value="'+x[0]+'">'+x[1]+' SPECIALISTS</option>').join("")+'</select></div>'
 +'<p id="packCrewCount"></p><div id="crewChoices" class="pack-crew-choice-grid"></div><div id="packCrewPages"></div>'
 +'<button class="full" onclick="charterInspect('+id+')">BACK</button></div>');
 crewDraw();
};
window.packCrewPickerReset=function(){crewPickerPage=0;crewDraw();};
crewDraw=function(){
 const root=document.querySelector("#crewChoices");
 if(!crewPick||!root)return;
 const {id,i,k}=crewPick,c=charterFind(id);
 if(!c)return;
 const q=(document.querySelector("#crewSearch")?.value||"").toLowerCase().trim();
 const sort=document.querySelector("#crewSort")?.value||"power";
 const specialty=document.querySelector("#packCrewSpecialty")?.value||"all";
 let rows=eligibleGrouped(k,v=>v.uid!==c.slots?.[i]&&(!q||charterSearchName(v).toLowerCase().includes(q)));
 const idx=FIELDS.findIndex(x=>x[0]===specialty);
 if(idx>=0)rows=rows.filter(x=>{const arr=cardStats(x.card,true);return arr[idx]>=Math.max(...arr)-12;});
 sortEntries(rows,sort,c,i);
 const pageSize=60,total=Math.max(1,Math.ceil(rows.length/pageSize));
 crewPickerPage=clamp(crewPickerPage,0,total-1);
 root.innerHTML=rows.slice(crewPickerPage*pageSize,(crewPickerPage+1)*pageSize).map(x=>tile(x,sort,"crewPreview")).join("")||'<p>No matching unassigned cards. Open Charter or Pirate Packs for more options.</p>';
 document.querySelector("#packCrewCount").textContent=rows.length+" unique designs · "+rows.reduce((n,x)=>n+x.count,0)+" available cards";
 document.querySelector("#packCrewPages").innerHTML=total>1?'<div class="pack-crew-pages"><button onclick="packCrewPickerMove(-1)" '+(!crewPickerPage?"disabled":"")+'>PREVIOUS</button><span>PAGE '+(crewPickerPage+1)+' / '+total+'</span><button onclick="packCrewPickerMove(1)" '+(crewPickerPage+1>=total?"disabled":"")+'>NEXT</button></div>':"";
};
})();
