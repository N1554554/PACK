/* PACK — Guild profiles and membership requests */
(function(){
"use strict";
const db=()=>window.packDB;
const uid=()=>window.packCloudOwner?.();
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const valid=id=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id));
const read=async promise=>{const r=await promise;if(r.error)throw new Error(r.error.message);return r.data;};
const fail=e=>{console.warn("PACK Guild:",e);toast(e?.message||"Guild action failed");};
const returnButton=()=>window.currentDossierId?.()?'<button class="full" onclick="packDossierView()">← PLAYER PROFILE</button>':'<button class="full" onclick="closeModal()">CLOSE</button>';
let guildLoad=0;
window.packGuildView=async function(guildId,page=0,requestPage=0){
 if(!valid(guildId))return toast("Invalid guild");
 if(!db())return toast("Cloud connection required");
 const ticket=++guildLoad;
 modal('<div class="panel center" id="packGuildLoading"><h3>LOADING GUILD</h3><p>Retrieving live guild information…</p><progress style="width:100%"></progress></div>');
 const still=()=>ticket===guildLoad&&!!document.getElementById("packGuildLoading");
 try{
  const g=await read(db().from("pack_guilds").select("id,name,owner,level").eq("id",guildId).single());
  const members=await read(db().from("pack_guild_members").select("player,guild").eq("guild",guildId));
  const me=uid();
  const leader=me===g.owner;
  const [pending,mine]=await Promise.all([
   leader?read(db().from("pack_guild_applications").select("applicant,created_at").eq("guild",guildId).eq("status","pending").order("created_at",{ascending:true})):Promise.resolve([]),
   me?read(db().from("pack_guild_applications").select("status").eq("guild",guildId).eq("applicant",me).maybeSingle()):Promise.resolve(null)
  ]);
  const allIds=[...new Set([g.owner,...members.map(m=>m.player),...pending.map(a=>a.applicant)])];
  const people=await read(db().from("pack_profiles").select("id,username,level,elo").in("id",allIds));
  if(!still())return;
  const names=new Map(people.map(p=>[p.id,p]));
  const member=members.some(m=>m.player===me);
  const otherGuild=me&&!member?(await read(db().from("pack_guild_members").select("guild").eq("player",me).maybeSingle())):null;
  if(!still())return;
  const listing=members.slice(Math.max(0,page)*12,(Math.max(0,page)+1)*12);
  const requests=pending.slice(Math.max(0,requestPage)*10,(Math.max(0,requestPage)+1)*10);
  const level=typeof S!=="undefined"?Number(S.level)||1:1;
  let action="";
  if(member)action='<div class="notice">✓ YOU ARE A MEMBER OF THIS GUILD</div>';
  else if(otherGuild)action='<p>You must leave your current guild before requesting membership.</p>';
  else if(!me)action='<p>Sign in to request membership.</p>';
  else if(level<1000)action='<button class="full" disabled>GUILD MEMBERSHIP UNLOCKS AT LV 1000</button>';
  else if(mine?.status==="pending")action='<button class="full" disabled>REQUEST PENDING</button><button class="full" onclick="packGuildCancel(\''+g.id+'\')">WITHDRAW REQUEST</button>';
  else action='<button class="full" onclick="packGuildApply(\''+g.id+'\')">'+(mine?.status==="declined"?"REQUEST TO JOIN AGAIN":"REQUEST TO JOIN")+'</button>';
  const listed=listing.map(m=>{const p=names.get(m.player);return '<button class="full" onclick="packPlayer(\''+m.player+'\')" style="text-align:left">'+esc(p?.username||"Commander")+(m.player===g.owner?' · ★ LEADER':'')+' · LV '+esc(p?.level||"—")+'</button>';}).join("");
  const pages='<div class="row">'+(page>0?'<button onclick="packGuildView(\''+g.id+'\','+(page-1)+','+requestPage+')">← PREVIOUS</button>':'')+(members.length>(page+1)*12?'<button onclick="packGuildView(\''+g.id+'\','+(page+1)+','+requestPage+')">NEXT →</button>':'')+'</div>';
  const approvals=leader?'<details class="panel" '+(pending.length?'open':'')+'><summary>JOIN REQUESTS ('+pending.length+')</summary>'+(requests.map(a=>{const p=names.get(a.applicant);return '<div class="panel"><button class="full" onclick="packPlayer(\''+a.applicant+'\')">'+esc(p?.username||"Commander")+' · LV '+esc(p?.level||"—")+'</button><div class="row"><button onclick="packGuildDecide(\''+g.id+'\',\''+a.applicant+'\',true)">ACCEPT</button><button onclick="packGuildDecide(\''+g.id+'\',\''+a.applicant+'\',false)">DECLINE</button></div></div>';}).join("")||'<p>No pending applications.</p>')+'<div class="row">'+(requestPage>0?'<button onclick="packGuildView(\''+g.id+'\','+page+','+(requestPage-1)+')">← REQUESTS</button>':'')+(pending.length>(requestPage+1)*10?'<button onclick="packGuildView(\''+g.id+'\','+page+','+(requestPage+1)+')">MORE REQUESTS →</button>':'')+'</div></details>':"";
  const leaderName=names.get(g.owner)?.username||"Commander";
  modal('<div class="panel pack-guild-heading"><small>PACK / GALACTIC GUILD</small><h2>'+esc(g.name)+'</h2><p>Guild LV '+esc(g.level)+' / 99 · '+members.length+' MEMBER'+(members.length===1?'':'S')+'</p><button class="full" onclick="packPlayer(\''+g.owner+'\')">★ LEADER · '+esc(leaderName)+'</button>'+action+'</div><details class="panel" open><summary>GUILD MEMBERS ('+members.length+')</summary>'+listed+pages+'</details>'+approvals+returnButton());
 }catch(e){if(still())modal('<div class="panel center"><h3>GUILD UNAVAILABLE</h3><p>'+esc(e.message)+'</p><button class="full" onclick="packGuildView(\''+guildId+'\')">RETRY</button>'+returnButton()+'</div>');fail(e);}
};
window.packGuildApply=async function(guildId){
 try{
  await read(db().rpc("pack_guild_apply",{p_guild:guildId}));
  toast("Guild request sent");
  await window.packGuildView(guildId);
 }catch(e){fail(e);}
};
window.packGuildCancel=async function(guildId){
 try{
  await read(db().rpc("pack_guild_cancel",{p_guild:guildId}));
  toast("Request withdrawn");
  await window.packGuildView(guildId);
 }catch(e){fail(e);}
};
window.packGuildDecide=async function(guildId,applicant,accept){
 try{
  await read(db().rpc("pack_guild_decide",{p_guild:guildId,p_applicant:applicant,p_accept:!!accept}));
  toast(accept?"Commander accepted":"Request declined");
  await window.packGuildView(guildId);
 }catch(e){fail(e);await window.packGuildView(guildId);}
};
const original=window.packDossierView;
if(typeof original==="function"){
 window.packDossierView=function(){
  original();
  const playerId=window.currentDossierId?.();
  const root=document.getElementById("modal");
  if(!root?.firstElementChild||!valid(playerId))return;
  const section=document.createElement("div");
  section.className="panel";
  section.id="packDossierGuild";
  section.innerHTML='<small>GUILD AFFILIATION</small><p>Checking guild…</p>';
  root.firstElementChild.insertAdjacentElement("afterend",section);
  (async function(){
   try{
    const member=await read(db().from("pack_guild_members").select("guild").eq("player",playerId).maybeSingle());
    if(!section.isConnected||window.currentDossierId?.()!==playerId)return;
    if(!member){section.innerHTML='<small>GUILD AFFILIATION</small><p>NO GUILD</p>';return;}
    const guild=await read(db().from("pack_guilds").select("id,name,level").eq("id",member.guild).single());
    if(!section.isConnected||window.currentDossierId?.()!==playerId)return;
    section.innerHTML='<small>GUILD AFFILIATION</small><button class="full" onclick="packGuildView(\''+guild.id+'\')">'+esc(guild.name)+' · LV '+esc(guild.level)+' · VIEW GUILD</button>';
   }catch(e){if(section.isConnected)section.innerHTML='<small>GUILD AFFILIATION</small><button class="full" onclick="packDossierView()">RETRY GUILD LOOKUP</button>';}
  })();
 };
}
// Old name-entry surfaces may create new guilds, but must never bypass the application flow.
async function openExisting(name){
 if(!db()||!name?.trim())return false;
 const guilds=await read(db().from("pack_guilds").select("id,name").limit(1000));
 const found=guilds.find(g=>g.name.toLocaleLowerCase()===name.trim().toLocaleLowerCase());
 if(!found)return false;
 await window.packGuildView(found.id);
 return true;
}
const previousCreate=window.empireGuildCreate;
if(typeof previousCreate==="function")window.empireGuildCreate=async function(){
 try{if(await openExisting(document.getElementById("empireGuildName")?.value||""))return;}
 catch(e){return fail(e);}
 return previousCreate.apply(this,arguments);
};
const previousConquest=window.conquestJoin;
if(typeof previousConquest==="function")window.conquestJoin=async function(){
 try{if(await openExisting(document.getElementById("conquestGuildName")?.value||""))return;}
 catch(e){return fail(e);}
 return previousConquest.apply(this,arguments);
};
})();