#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { z } from 'zod';
import { AgentGit, Vault, checkedReceipt } from './integrations.ts';
import { verifyContextReceipt } from '../src/contextodian.ts';
const commit=z.string().regex(/^[a-f0-9]{40}$/);
const receiptId=z.string().regex(/^[A-Za-z0-9_-]{1,128}$/).optional();
const bundleId=z.string().regex(/^sha256:[a-f0-9]{64}$/);
const provenanceArgs=z.object({commitSha:commit,receiptId}).strict();
const linkArgs=provenanceArgs.extend({receipt:z.unknown(),confirm:z.literal(true)}).strict();
const storeArgs=z.object({receipt:z.unknown(),confirm:z.literal(true)}).strict();
const getArgs=z.object({bundleId}).strict();
const empty=z.object({}).strict();
const verifyArgs=z.object({receipt:z.unknown()}).strict();
const defs={
  agentgit_record_provenance:{schema:provenanceArgs,description:'Retrieve and verify an existing signed AgentGit push record. Does not create a provenance claim.'},
  agentgit_get_provenance:{schema:provenanceArgs,description:'Verify an existing AgentGit push by exact full commit SHA and optional receipt ID.'},
  agentgit_link_decision:{schema:linkArgs,description:'With confirmation, link a valid v2 receipt to existing verified commit provenance in an encrypted GitDrive bundle. Association is operator-supplied, not proof of causality.'},
  gitdrive_store_bundle:{schema:storeArgs,description:'With confirmation, encrypt a verified v2 ShipProof receipt and store it in GitDrive; no provenance association.'},
  gitdrive_get_bundle:{schema:getArgs,description:'Retrieve, authenticate and decrypt a bundle. Returns digest and verdict, not underlying customer content.'},
  gitdrive_list_bundles:{schema:empty,description:'List up to 100 digest identifiers in the configured registry namespace; may be truncated.'},
  shipproof_verify_receipt:{schema:verifyArgs,description:'Independently recompute canonical receipt SHA-256 and policy using the original ShipProof verifier.'},
  contextodian_bundle_status:{schema:getArgs,description:'Retrieve receipt and recheck recorded provenance against live AgentGit.'},
};
type Name=keyof typeof defs;
const writes=new Set<Name>(['agentgit_link_decision','gitdrive_store_bundle']);
function checkWrite(){if(process.env.SPMAX_ENABLE_WRITES!=='1')throw Error('Writes disabled by operator');}
export async function callTool(name:Name,raw:unknown){
  if(!Object.hasOwn(defs,name))throw Error('Unknown tool');
  if(writes.has(name))checkWrite();
  if(name==='agentgit_record_provenance'||name==='agentgit_get_provenance'){
    const a=provenanceArgs.parse(raw);return new AgentGit().read(a.commitSha,a.receiptId);
  }
  if(name==='shipproof_verify_receipt'){const a=verifyArgs.parse(raw);return verifyContextReceipt(a.receipt);}
  if(name==='gitdrive_store_bundle'){const a=storeArgs.parse(raw);return new Vault().store({schema:'shipproof.max.bundle/v1',receipt:a.receipt,provenance:null,association:'none'});}
  if(name==='agentgit_link_decision'){
    const a=linkArgs.parse(raw);await checkedReceipt(a.receipt);
    const provenance=await new AgentGit().read(a.commitSha,a.receiptId);
    return new Vault().store({schema:'shipproof.max.bundle/v1',receipt:a.receipt,provenance,association:'operator-supplied'});
  }
  if(name==='gitdrive_list_bundles'){empty.parse(raw);return new Vault().list();}
  const a=getArgs.parse(raw),b=await new Vault().get(a.bundleId),receipt=await checkedReceipt(b.receipt);
  const base={bundleId:a.bundleId,receiptDigest:receipt.digest,verdict:receipt.result.decision,receiptVerified:true,association:b.association};
  if(name==='gitdrive_get_bundle')return {...base,provenance:b.provenance};
  if(!b.provenance)return {...base,provenanceVerified:false,chainComplete:false};
  const actual=await new AgentGit().read(b.provenance.commit,b.provenance.id);
  const matches=actual.repository===b.provenance.repository&&actual.receiptSha256===b.provenance.receiptSha256&&actual.commitSha256===b.provenance.commitSha256&&actual.publicKeySha256===b.provenance.publicKeySha256;
  return {...base,provenanceVerified:matches,chainComplete:matches,note:'Completeness means verified receipt and verified push record only; association was supplied by operator.'};
}
const list=()=>Object.entries(defs).filter(([name])=>!writes.has(name as Name)||process.env.SPMAX_ENABLE_WRITES==='1').map(([name,d])=>({name,description:d.description,inputSchema:z.toJSONSchema(d.schema,{unrepresentable:'any'}),annotations:{readOnlyHint:!writes.has(name as Name),destructiveHint:writes.has(name as Name),idempotentHint:!writes.has(name as Name),openWorldHint:true}}));
function safeError(e:unknown){if(e instanceof z.ZodError)return 'Invalid tool input or service response';if(e instanceof Error && /^(Missing configuration: [A-Z_]+|Service returned HTTP \d+|Service connection failed|Writes disabled by operator|Valid ShipProof v2 receipt required|Unknown tool|Exactly one matching recent signed push receipt required; provide receiptId if ambiguous|AgentGit receipt signature, key pin or scope mismatch)$/.test(e.message))return e.message;return 'Operation failed validation or cryptographic verification';}
async function main(){
  const rl=createInterface({input:process.stdin,crlfDelay:Infinity});let initialized=false;
  for await(const line of rl){
    let m:any;let id:null|number|string=null;
    const send=(x:unknown)=>process.stdout.write(JSON.stringify(x)+'\n');
    try{
      if(Buffer.byteLength(line)>1_000_000)throw Error('Request too large');
      m=JSON.parse(line);if(!m||m.jsonrpc!=='2.0'||typeof m.method!=='string')throw Error('Bad request');
      if(!Object.hasOwn(m,'id'))continue;
      if(typeof m.id!=='string'&&typeof m.id!=='number')throw Error('Bad ID');id=m.id;
      let result:unknown;
      if(m.method==='initialize'){
        const protocols=['2024-11-05','2025-03-26','2025-06-18','2025-11-25'];
        const requested=m.params?.protocolVersion;
        result={protocolVersion:protocols.includes(requested)?requested:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'shipproof-max',version:'0.2.0'}};initialized=true;
      }else if(m.method==='ping')result={};
      else if(!initialized)throw Error('Initialize first');
      else if(m.method==='tools/list')result={tools:list()};
      else if(m.method==='tools/call'){
        try{const r=await callTool(m.params?.name,m.params?.arguments??{});result={content:[{type:'text',text:JSON.stringify(r)}]};}
        catch(e){result={isError:true,content:[{type:'text',text:safeError(e)}]};}
      }else{send({jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}});continue;}
      send({jsonrpc:'2.0',id,result});
    }catch{send({jsonrpc:'2.0',id,error:{code:-32600,message:'Invalid request'}});}
  }
}
if(import.meta.main)await main();
