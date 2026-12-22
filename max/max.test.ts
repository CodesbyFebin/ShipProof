import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {hash,Vault,verifyAgentSignature,checkedReceipt} from './integrations.ts';
import {callTool} from './server.ts';
import {makeContextReceipt} from '../src/contextodian.ts';

async function localReceipt(){
  // Deliberate non-customer test data, evaluated by the real eleven-gate engine.
  const request={project:'TEST',versionId:'42',pageId:'10',requirementPageId:'11',expectedRequirementVersion:'1',expectedDecisionVersion:'1',verificationKey:'TEST-1'};
  const updatedAt='2026-12-21T00:00:00.000Z';
  return makeContextReceipt({request,base:{request:{project:'TEST',versionId:'42',pageId:'10'},capturedAt:updatedAt,jira:{complete:true,versionName:'TEST',issues:[]},confluence:{state:'unavailable',reason:'Deliberate test input'}},requirement:{state:'unavailable',reason:'Deliberate test input'},decision:{state:'unavailable',reason:'Deliberate test input'},verification:{state:'unavailable',reason:'Deliberate test input'}});
}
test('actual receipt policy rejects missing, edited and prototype receipt schema',async()=>{
  const receipt=await localReceipt();assert.equal((await checkedReceipt(receipt)).result.decision,'HOLD');
  await assert.rejects(checkedReceipt({schema:'shipproof.receipt/v1',blockers:[]}));
  await assert.rejects(checkedReceipt({...receipt,digest:'0'.repeat(64)}));
  const changed=structuredClone(receipt);changed.result.decision='REVIEW_READY';await assert.rejects(checkedReceipt(changed));
});
test('Ed25519 signature and independently pinned key are actually checked',()=>{
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  const commit='a'.repeat(40),fp=hash(publicKey.export({type:'spki',format:'der'}));
  const body={schema:'agentgit.receipt.v1',repository:'test/example',ref:'refs/heads/main',old_commit:null,commit,commit_sha256:'b'.repeat(64),tree_hash:'c'.repeat(40),diff_digest:'d'.repeat(64),author:null,email:null,timestamp:'2026-12-21T00:00:00.000Z',previous_receipt:null};
  const receiptJson=JSON.stringify(body), row={id:'receipt1',receiptJson,signature:sign(null,Buffer.from(receiptJson),privateKey).toString('base64'),publicKey:publicKey.export({type:'spki',format:'pem'}).toString(),newCommit:commit,commitSha256:body.commit_sha256};
  assert.equal(verifyAgentSignature(row,body.repository,fp,commit).commit,commit);
  assert.throws(()=>verifyAgentSignature(row,body.repository,'0'.repeat(64),commit));
  assert.throws(()=>verifyAgentSignature(row,'other/example',fp,commit));
  assert.throws(()=>verifyAgentSignature({...row,receiptJson:receiptJson.replace('refs/heads/main','refs/heads/evil')},body.repository,fp,commit));
});
test('writes fail closed and no mock or filesystem adapter can be configured',async()=>{
  delete process.env.SPMAX_ENABLE_WRITES;
  await assert.rejects(callTool('gitdrive_store_bundle',{receipt:await localReceipt(),confirm:true}),/Writes disabled/);
});
test('real GitDrive OCI vault: authorization, roundtrip, ciphertext, wrong key, persistence', {skip:!process.env.GITDRIVE_SOURCE_DIR},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'spmax-vault-'));
  const server=createServer();await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const a=server.address();if(!a||typeof a==='string')throw Error('port');const port=a.port;await new Promise<void>(r=>server.close(()=>r()));
  const pull=randomBytes(32).toString('hex'),push=randomBytes(32).toString('hex'),key=randomBytes(32).toString('hex');
  const base='http://127.0.0.1:'+port;
  const backendEnv={...process.env,DRIVE_DATA:dir,DRIVE_PASSWORD:randomBytes(32).toString('hex'),HOST:'127.0.0.1',PORT:String(port),DRIVE_SECURE_COOKIE:'0',OCI_PULL_TOKEN:pull,OCI_PUSH_TOKEN:push};
  let proc=spawn('python3',['server.py'],{cwd:process.env.GITDRIVE_SOURCE_DIR,env:backendEnv,stdio:'ignore'});
  async function ready(){for(let i=0;i<100;i++){try{if((await fetch(base+'/health')).ok)return;}catch{}await new Promise(r=>setTimeout(r,75));}throw Error('Actual GitDrive backend unavailable');}
  async function stop(){if(proc.exitCode===null){proc.kill();await new Promise<void>(r=>proc.once('exit',()=>r()));}}
  try{
    await ready();Object.assign(process.env,{GITDRIVE_URL:base,GITDRIVE_OCI_REPOSITORY:'shipproof/test-max',GITDRIVE_OCI_PULL_TOKEN:pull,GITDRIVE_OCI_PUSH_TOKEN:push,SPMAX_VAULT_KEY:key,SPMAX_ENABLE_WRITES:'1'});
    assert.equal((await fetch(base+'/v2/')).status,401);
    const receipt=await localReceipt();
    process.env.GITDRIVE_OCI_PUSH_TOKEN=pull;
    await assert.rejects(callTool('gitdrive_store_bundle',{receipt,confirm:true}),/HTTP 401/);
    process.env.GITDRIVE_OCI_PUSH_TOKEN=push;
    await assert.rejects(callTool('gitdrive_store_bundle',{receipt,confirm:false}));
    await assert.rejects(callTool('gitdrive_store_bundle',{receipt:{...receipt,digest:'0'.repeat(64)},confirm:true}));
    const stored=await callTool('gitdrive_store_bundle',{receipt,confirm:true}) as {bundleId:string,readbackVerified:boolean};
    assert.equal(stored.readbackVerified,true);
    const status=await callTool('contextodian_bundle_status',{bundleId:stored.bundleId}) as {receiptVerified:boolean,chainComplete:boolean};assert.equal(status.receiptVerified,true);assert.equal(status.chainComplete,false);
    const listed=await new Vault().list();assert.ok(listed.bundleIds.includes(stored.bundleId));
    const headers={Authorization:'Basic '+Buffer.from('gitdrive:'+pull).toString('base64')};
    const manifest=await (await fetch(base+'/v2/shipproof/test-max/manifests/'+stored.bundleId,{headers})).json() as {layers:{digest:string}[]};
    const encrypted=await (await fetch(base+'/v2/shipproof/test-max/blobs/'+manifest.layers[0].digest,{headers})).text();
    assert.ok(!encrypted.includes('Deliberate test input'));assert.ok(!encrypted.includes(receipt.digest));
    process.env.SPMAX_VAULT_KEY=randomBytes(32).toString('hex');await assert.rejects(new Vault().get(stored.bundleId));
    process.env.SPMAX_VAULT_KEY=key;
    process.env.GITDRIVE_OCI_PULL_TOKEN=randomBytes(32).toString('hex');await assert.rejects(new Vault().get(stored.bundleId),/HTTP 401/);
    process.env.GITDRIVE_OCI_PULL_TOKEN=pull;
    await stop();proc=spawn('python3',['server.py'],{cwd:process.env.GITDRIVE_SOURCE_DIR,env:backendEnv,stdio:'ignore'});await ready();
    assert.deepEqual((await new Vault().get(stored.bundleId)).receipt,receipt);
  }finally{await stop();await rm(dir,{recursive:true,force:true});delete process.env.SPMAX_ENABLE_WRITES;}
});
