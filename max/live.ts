// Smoke test against authorized running services. No local fallback or fixtures.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {checkedReceipt} from './integrations.ts';
const required=[
  'AGENTGIT_URL','AGENTGIT_API_KEY','AGENTGIT_REPOSITORY','AGENTGIT_KEY_SHA256','AGENTGIT_COMMIT_SHA',
  'GITDRIVE_URL','GITDRIVE_OCI_PULL_TOKEN','GITDRIVE_OCI_PUSH_TOKEN','GITDRIVE_OCI_REPOSITORY',
  'SPMAX_VAULT_KEY','SPMAX_RECEIPT_JSON',
] as const;
const missing=required.filter(name=>!process.env[name]?.trim());
if(missing.length)throw Error('Missing required configuration (names only): '+missing.join(', '));
let receipt;
try{
  receipt=JSON.parse(process.env.SPMAX_RECEIPT_JSON!);
  await checkedReceipt(receipt);
}catch{throw Error('SPMAX_RECEIPT_JSON must contain a valid complete ShipProof v2 receipt');}
const commitSha=process.env.AGENTGIT_COMMIT_SHA;
if(!commitSha)throw Error('AGENTGIT_COMMIT_SHA required');
const childEnv:NodeJS.ProcessEnv={...process.env,SPMAX_ENABLE_WRITES:'1'}; delete childEnv.SPMAX_RECEIPT_JSON;
const child=spawn(process.execPath,['--experimental-strip-types',new URL('./server.ts',import.meta.url).pathname],{stdio:['pipe','pipe','ignore'],env:childEnv});
const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();let id=0;
async function rpc(method:string,params:unknown={}){
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:++id,method,params})+'\n');
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    const row=await Promise.race([lines.next(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('MCP request timed out')),90_000);})]);
    assert.ok(!row.done);
    const r=JSON.parse(row.value);assert.equal(r.id,id);assert.ok(!r.error,'MCP protocol failure');return r.result;
  }finally{clearTimeout(timer);}
}
async function tool(name:string,args:unknown){
  const r=await rpc('tools/call',{name,arguments:args});
  if(r.isError)throw Error(name+' failed: '+r.content[0].text);
  return JSON.parse(r.content[0].text);
}
try{
  await rpc('initialize',{protocolVersion:'2025-03-26'});
  assert.equal((await rpc('tools/list')).tools.length,8);
  assert.equal((await tool('shipproof_verify_receipt',{receipt})).valid,true);
  assert.equal((await tool('shipproof_verify_receipt',{receipt:{...receipt,digest:'0'.repeat(64)}})).valid,false);
  const p=await tool('agentgit_record_provenance',{commitSha});
  assert.equal(p.commit,commitSha);assert.equal(p.signatureValid,true);assert.equal(p.commitMatchesRepo,true);
  assert.deepEqual(await tool('agentgit_get_provenance',{commitSha,receiptId:p.id}),p);
  const simple=await tool('gitdrive_store_bundle',{receipt,confirm:true});
  assert.equal(simple.readbackVerified,true);
  assert.equal((await tool('gitdrive_get_bundle',{bundleId:simple.bundleId})).receiptVerified,true);
  const linked=await tool('agentgit_link_decision',{commitSha,receiptId:p.id,receipt,confirm:true});
  const status=await tool('contextodian_bundle_status',{bundleId:linked.bundleId});
  assert.equal(status.receiptVerified,true);assert.equal(status.provenanceVerified,true);assert.equal(status.chainComplete,true);
  const list=await tool('gitdrive_list_bundles',{});
  assert.ok(Array.isArray(list.bundleIds));
  console.log('PASS: eight MCP tools; AgentGit signature + live object, encrypted GitDrive upload/readback, tamper rejection and linked re-verification.');
}finally{child.stdin.end();child.kill();}
