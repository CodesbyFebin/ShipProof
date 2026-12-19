import Resolver from '@forge/resolver';
import {assess,graph} from './atlassian';
import {verifyReceipt} from './policy';
const r=new Resolver();
r.define('assess',({payload})=>assess(payload));
r.define('graph',({context})=>graph(context.accountId));
export const handler=r.getDefinitions();
export const assessRelease=(payload:unknown)=>assess(payload);
export const releaseBlockers=async(payload:unknown)=>{
  const rec=await assess(payload);
  return {decision:rec.result.decision,gates:rec.result.gates,active:rec.result.active,blocked:rec.result.blocked,digest:rec.digest};
};
export const verifyEvidence=async(payload:{receipt?:unknown})=>{
  if(typeof payload?.receipt!=='string'||payload.receipt.length>1_000_000)return {valid:false};
  try{return await verifyReceipt(JSON.parse(payload.receipt));}catch{return {valid:false};}
};
