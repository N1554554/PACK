import { appleProduct, matchingTransaction } from "./rules.ts";
const uid="c57af9fb-045d-4dc2-9eb9-241024462a37", bundle="com.verrevalox.pack";
const good={bundleId:bundle,appAccountToken:uid,environment:"Sandbox",transactionId:"12345",productId:bundle+".gems100",quantity:1,type:"Consumable",inAppOwnershipType:"PURCHASED"};
Deno.test("verified payload must match PACK account, bundle, SKU, and environment",()=>{
 if(appleProduct(good.productId)!==100||matchingTransaction(good,uid,bundle,"Sandbox")?.id!=="12345")throw Error("match failed");
 for(const override of [{appAccountToken:undefined},{appAccountToken:"other"},{bundleId:"other.app"},{environment:"Production"},
 {productId:bundle+".unknown"},{transactionId:"not-number"},{quantity:2},{inAppOwnershipType:"FAMILY_SHARED"},{revocationDate:1},{type:"Non-Consumable"}]){
  if(matchingTransaction({...good,...override},uid,bundle,"Sandbox"))throw Error("accepted a non-matching transaction");
 }
});
