import { Buffer } from "node:buffer";
import { Environment, SignedDataVerifier } from "npm:@apple/app-store-server-library@3.1.0";
import { appleProduct, matchingTransaction, type AppleEnvironment } from "./rules.ts";

const bundle = "com.verrevalox.pack";
// Apple Root CA G3, pinned from apple.com/certificateauthority/AppleRootCA-G3.cer.
const root = Buffer.from("MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwSQXBwbGUgUm9vdCBDQSAtIEczMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcNMTQwNDMwMTgxOTA2WhcNMzkwNDMwMTgxOTA2WjBnMRswGQYDVQQDDBJBcHBsZSBSb290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmljYXRpb24gQXV0aG9yaXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqGSM49AgEGBSuBBAAiA2IABJjpLz1AcqTtkyJygRMc3RCV8cWjTnHcFBbZDuWmBSp3ZHtfTjjTuxxEtX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqXl5dvMVztK517IDvYuVTZXpmkOlEKMaNCMEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySrMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0PAQH/BAQDAgEGMAoGCCqGSM49BAMDA2gAMGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZLuN+yRhHFD/3meoyhpmvOwgPUnPWTxnS4at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+YhidDkLF1vLUagM6BgD56KyKA==", "base64");
const base = Deno.env.get("SUPABASE_URL") || "";
const publicKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const numericId = Number(Deno.env.get("PACK_APPLE_APP_ID"));
const productionEnabled = Deno.env.get("PACK_APPLE_PRODUCTION") === "true" && Number.isSafeInteger(numericId) && numericId > 0;
const testers = new Set((Deno.env.get("PACK_APPLE_SANDBOX_USERS") || "").toLowerCase().split(",").map(v => v.trim()).filter(Boolean));
const verifiers = new Map<AppleEnvironment, SignedDataVerifier>();
const origins = new Set(["capacitor://localhost", "https://localhost", "http://localhost"]);
function verifyFor(env: AppleEnvironment){
  let v = verifiers.get(env);
  if (!v) {
    v = new SignedDataVerifier([root], true, env === "Production" ? Environment.PRODUCTION : Environment.SANDBOX,
      bundle, env === "Production" ? numericId : undefined);
    verifiers.set(env,v);
  }
  return v;
}
Deno.serve(async req => {
  const origin = req.headers.get("Origin");
  const h = {"Vary":"Origin","Cache-Control":"no-store","Content-Type":"application/json",
    "Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods":"POST, OPTIONS",
    ...(origin && origins.has(origin) ? {"Access-Control-Allow-Origin":origin} : {})};
  const reply=(status:number, payload:unknown)=>new Response(JSON.stringify(payload),{status,headers:h});
  if(origin&&!origins.has(origin))return reply(403,{error:"Unsupported origin"});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});
  if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
  if(!base||!publicKey||!service)return reply(503,{error:"Apple purchases are not ready"});
  const token=req.headers.get("Authorization");
  if(!token?.match(/^Bearer [^\s]+$/i))return reply(401,{error:"Sign in to PACK"});
  try{
    const auth=await fetch(base+"/auth/v1/user",{headers:{apikey:publicKey,Authorization:token},signal:AbortSignal.timeout(10000)});
    if(!auth.ok)return reply(auth.status===401||auth.status===403?401:503,{error:"Could not verify PACK account"});
    const user=await auth.json();
    if(!user.id||user.is_anonymous)return reply(401,{error:"Registered PACK account required"});
    const sandbox=testers.has(user.id.toLowerCase());
    const body=await req.json().catch(()=>null);
    if(body?.action==="status")return reply(200,{enabled:sandbox||productionEnabled});
    if(body?.action!=="redeem"||typeof body.receipt!=="string"||body.receipt.length>24000||!/^[-_a-z0-9]+\.[-_a-z0-9]+\.[-_a-z0-9]+$/i.test(body.receipt))return reply(400,{error:"Invalid purchase request"});
    const modes:AppleEnvironment[]=sandbox?["Sandbox"]:productionEnabled?["Production"]:[];
    if(!modes.length)return reply(503,{error:"Apple purchases are not enabled for this account"});
    // The configured account chooses the verifier, never receipt text or a client-supplied environment.
    let tx;
    try{tx=await verifyFor(modes[0]).verifyAndDecodeTransaction(body.receipt);}
    catch(e){console.warn("PACK Apple verification not completed",e instanceof Error?e.name:"UnknownError");return reply(422,{error:"Apple could not verify this purchase. Try Recover Purchases later."});}
    const match=matchingTransaction(tx, user.id, bundle, modes[0]);
    if(!match || !appleProduct(match.product))return reply(422,{error:"This Apple purchase does not match this PACK account"});
    const grant=await fetch(base+"/rest/v1/rpc/pack_grant_apple_purchase",{
      method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},
      body:JSON.stringify({p_environment:modes[0],p_transaction:match.id,p_user:user.id,p_product:match.product}),
      signal:AbortSignal.timeout(15000),
    });
    if(!grant.ok){console.warn("PACK Apple purchase grant pending",grant.status);return reply(409,{error:"Purchase not yet delivered. Sign in and try Recover Purchases."});}
    const data=await grant.json();
    if(data?.delivered!==true)return reply(409,{error:"Purchase not yet delivered. Try Recover Purchases."});
    return reply(200,data);
  }catch(e){console.warn("PACK Apple purchases temporarily unavailable",e instanceof Error?e.name:"UnknownError");return reply(503,{error:"Purchase service temporarily unavailable"});}
});
