const bundles:Record<string,[number,number]>={"price_1UkIW4316AG68Fig32ZGWjNz":[100,99],"price_1UkIW8316AG68FigKnEZCKPi":[550,499],"price_1UkIWA316AG68FigSRQr3xfz":[1200,999],"price_1UkIWE316AG68FigK3AK5y6J":[3500,2499],"price_1UkIWJ316AG68FigEp0nlfd7":[8000,4999],"price_1UkIWL316AG68FigCHtkrNWW":[20000,9999]};
const enc=new TextEncoder();const res=(s:number)=>new Response(null,{status:s});
Deno.serve(async(req)=>{try{
if(req.method!=="POST")return res(405);
const sig=req.headers.get("stripe-signature")||"";const parts=sig.split(",");const t=parts.find(x=>x.startsWith("t="))?.slice(2)||"";if(!/^\d+$/.test(t)||Math.abs(Date.now()/1000-Number(t))>300)return res(400);
const raw=await req.text();let verified=false;
{const secret=Deno.env.get("STRIPE_WEBHOOK_SECRET")?.trim();if(!secret)return res(503);const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);for(const p of parts.filter(x=>/^v1=[0-9a-f]{64}$/.test(x))){const bytes=Uint8Array.from(p.slice(3).match(/../g)!,x=>parseInt(x,16));if(await crypto.subtle.verify("HMAC",key,bytes,enc.encode(t+"."+raw)))verified=true;}}
if(!verified)return res(400);const e=JSON.parse(raw);if(e.livemode!==false)return res(400);if(!["checkout.session.completed","checkout.session.async_payment_succeeded"].includes(e.type))return res(200);
const id=e.data?.object?.id;if(typeof id!=="string"||!/^cs_test_[a-zA-Z0-9_]+$/.test(id))return res(400);
const sk=Deno.env.get("STRIPE_SECRET_KEY")?.trim();if(!sk||!/^(sk|rk)_test_/.test(sk))return res(503);
const r=await fetch("https://api.stripe.com/v1/checkout/sessions/"+encodeURIComponent(id)+"?expand%5B%5D=line_items",{headers:{Authorization:"Bearer "+sk}});if(!r.ok)return res(502);const s=await r.json();if(s.payment_status!=="paid")return res(200);
if(s.metadata?.integration!=="pack_gems_v1")return res(200);
const items=s.line_items?.data;const b=bundles[items?.[0]?.price?.id];if(!b||items.length!==1||s.line_items.has_more||items[0].quantity!==1||s.livemode!==false||s.mode!=="payment"||s.currency!=="usd"||s.amount_total!==b[1]||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(s.client_reference_id||""))return res(400);
const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!service)return res(503);
const db=await fetch(Deno.env.get("SUPABASE_URL")+"/rest/v1/pack_payment_receipts?on_conflict=session_id",{method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json",Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify({session_id:id,user_id:s.client_reference_id,gems:b[0],amount_cents:b[1],livemode:false})});return res(db.ok?200:503);
}catch{return res(500);}});