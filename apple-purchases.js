(() => {
  "use strict";
  if (!packNativeIOS()) return;
  const products = new Map([
    ["com.verrevalox.pack.gems100","100 Gems"],["com.verrevalox.pack.gems600","600 Gems"],
    ["com.verrevalox.pack.gems1300","1,300 Gems"],["com.verrevalox.pack.gems3750","3,750 Gems"],
    ["com.verrevalox.pack.gems8500","8,500 Gems"],["com.verrevalox.pack.gems20000","20,000 Gems"],
    ["com.verrevalox.pack.eonablessing","Eona’s Blessing"],
  ]);
  const blessing="com.verrevalox.pack.eonablessing";
  const store=()=>window.Capacitor?.Plugins?.PackAppleStore;
  let running=false, pending=false;
  const call=async(body)=>{
    const {data,error}=await window.packDB.functions.invoke("pack-apple-purchase",{body});
    if(error){let message;try{message=(await error.context?.json())?.error;}catch{}throw Error(message||"Apple purchases are temporarily unavailable.");}
    return data;
  };
  const checkOwner=(owner)=>{
    if(!window.packCloudReady?.()||window.packCloudOwner?.()!==owner||window.packSessionEnding?.())throw Error("Sign in to the PACK account that made the purchase.");
  };
  window.packMountAppleStore=(root,owner)=>{
    if(!root||!owner||!store()||root.querySelector("[data-pack-apple-store]"))return;
    const panel=document.createElement("details");
    panel.className="panel";panel.dataset.packAppleStore="";
    panel.innerHTML='<summary>Apple in-app purchases</summary><p>Gems are used only in PACK. First-purchase bonuses are shared with the web version. Buying Gems does not open a pack.</p><div role="status" aria-live="polite"></div><div data-items></div>';
    root.append(panel);
    const msg=panel.querySelector("[role=status]"),items=panel.querySelector("[data-items]");
    const button=(title,action)=>{const btn=document.createElement("button");btn.type="button";btn.className="full";btn.textContent=title;btn.onclick=action;return btn;};
    let loaded=false;
    async function load(){
      if(loaded||!panel.open)return;
      loaded=true;
      try{
        checkOwner(owner);
        msg.textContent="Checking Apple purchases…";
        const status=await call({action:"status"});
        if(!status?.enabled){msg.textContent="Apple purchases are not available on this account.";return;}
        const catalog=await store().products();
        checkOwner(owner);
        msg.textContent=pending?"Apple has a purchase ready. Tap Recover Purchases.":"Apple confirms the price before charging.";
        items.append(button("Recover Purchases",()=>run(null)));
        if(!catalog?.canPay){msg.textContent="Purchases are disabled on this device.";return;}
        const rows=new Map((catalog.products||[]).map(p=>[p.id,p]));
        for(const [id,name] of products){
          const p=rows.get(id);
          if(!p?.price)continue;
          const entry=document.createElement("div");entry.className="panel";
          if(id===blessing){const info=document.createElement("p");info.textContent="2,500 Gems and 30 days of instant construction. One purchase per 30 days; does not renew automatically.";entry.append(info);}
          entry.append(button(name+" · "+p.price,()=>run(id)));items.append(entry);
        }
        if(!rows.size)msg.textContent="No purchase products are available from Apple yet. You can still recover approved purchases.";
      }catch(e){loaded=false;msg.textContent=e.message;}
    }
    async function run(id){
      if(running||busy||autoMode||sequentialJob){msg.textContent="Finish your current game task before using the purchase screen.";return;}
      let frozen=false,refresh=false,applied=0;
      running=true;busy=true;
      const b=[...items.querySelectorAll("button")];b.forEach(x=>x.disabled=true);
      msg.textContent=id?"Checking your PACK save…":"Checking for unfinished purchases…";
      try{
        checkOwner(owner);
        const status=await call({action:"status"});
        if(!status?.enabled)throw Error("Apple purchases are not yet available on this account.");
        if(id===blessing){const prior=await window.packDB.rpc("pack_my_eona_blessing");if(prior.error||prior.data?.can_buy!==true)throw Error("Eona’s Blessing is not available to renew yet.");}
        await window.packCheckoutSave();
        checkOwner(owner);
        // Do not write an old local Gem balance while the server is applying a purchase.
        window.packCachedPreview=true;frozen=true;
        let transactions;
        if(id){
          const p=await store().purchase({productId:id,accountId:owner});
          if(p.status==="cancelled"){msg.textContent="Purchase cancelled.";return;}
          if(p.status==="pending"){msg.textContent="Waiting for Apple approval. Use Recover Purchases after approval.";return;}
          transactions=p.status==="verified"?[p]:[];
        }else{({transactions}=await store().unfinished({accountId:owner}));}
        checkOwner(owner);
        if(!transactions?.length){msg.textContent="No unfinished Apple purchases for this PACK account.";return;}
        for(const tx of transactions){
          checkOwner(owner);
          refresh=true;
          const d=await call({action:"redeem",receipt:tx.receipt});
          if(d?.delivered!==true)throw Error("Purchase not delivered. Try Recover Purchases later.");
          applied++;
          await store().finish({id:tx.id,accountId:owner});
        }
        pending=false;
        msg.textContent=applied===1?"Purchase delivered. Reloading your PACK save…":"Purchases delivered. Reloading your PACK save…";
        try{sessionStorage.setItem("PACK_APPLE_NOTICE",JSON.stringify({owner,text:applied===1?"Apple purchase delivered.":"Apple purchases delivered."}));}catch{}
      }catch(e){
        msg.textContent=e.message||"Purchase not completed. Use Recover Purchases.";
        if(refresh){
          try{sessionStorage.setItem("PACK_APPLE_NOTICE",JSON.stringify({owner,text:msg.textContent}));}catch{}
        }
      }finally{
        if(refresh){location.reload();return;}
        if(frozen)window.packCachedPreview=false;
        running=false;busy=false;b.forEach(x=>x.disabled=false);
      }
    }
    panel.addEventListener("toggle",load);
    try {
      const notice=JSON.parse(sessionStorage.getItem("PACK_APPLE_NOTICE")||"null");
      if(notice?.owner===owner){sessionStorage.removeItem("PACK_APPLE_NOTICE");msg.textContent=notice.text;toast(notice.text);}
    }catch{}
  };
  window.addEventListener("DOMContentLoaded",()=>{
    store()?.addListener?.("purchaseReady",()=>{pending=true;if(!running&&window.packCloudReady?.())toast("Apple purchase ready · Network → Recover Purchases");})?.catch?.(()=>{});
  },{once:true});
})();
