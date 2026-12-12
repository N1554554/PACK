export type AppleEnvironment = "Production" | "Sandbox";
const products = new Map([
  ["com.verrevalox.pack.gems100",100],["com.verrevalox.pack.gems600",600],
  ["com.verrevalox.pack.gems1300",1300],["com.verrevalox.pack.gems3750",3750],
  ["com.verrevalox.pack.gems8500",8500],["com.verrevalox.pack.gems20000",20000],
  ["com.verrevalox.pack.eonablessing",2500],
]);
export const appleProduct=(id:string)=>products.get(id);
export function matchingTransaction(
  tx:{bundleId?:string;appAccountToken?:string;environment?:string;transactionId?:string;
  productId?:string;quantity?:number;type?:string;revocationDate?:number;inAppOwnershipType?:string},
  user:string,bundle:string,env:AppleEnvironment,
){
  if(tx.bundleId!==bundle||tx.appAccountToken?.toLowerCase()!==user.toLowerCase()||tx.environment!==env||
    tx.revocationDate!=null||tx.type!=="Consumable"||tx.quantity!==1||tx.inAppOwnershipType!=="PURCHASED"||
    !tx.transactionId||!/^\d{1,32}$/.test(tx.transactionId)||!tx.productId||!appleProduct(tx.productId))return null;
  return {id:tx.transactionId,product:tx.productId};
}
