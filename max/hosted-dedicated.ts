// End-to-end test against specifically authorized dedicated HTTPS services.
// Deliberate test evidence is evaluated by the actual policy engine; no Jira/Confluence claim.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes,createPublicKey} from 'node:crypto';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {AgentGit,Vault,hash} from './integrations.ts';
import {makeContextReceipt} from '../src/contextodian.ts';
const rand=()=>randomBytes(32).toString('hex');
function need(n:string){const v=process.env[n];if(!v)throw Error(n+' required');return v;}
function httpsOrigin(n:string){const u=new URL(need(n));if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error(n+' must be an HTTPS origin');return u.origin;}
const agentBase=httpsOrigin('AGENTGIT_URL');httpsOrigin('GITDRIVE_URL');
// Intentionally restrict owner authentication to the dedicated test environment.
if(agentBase!=='https://quaint-darkturquoise-mongoose-37.hostingersite.com'||process.env.GITDRIVE_URL!=='https://tidy-purple-sandpiper-91.hostingersite.com')throw Error('Dedicated host mismatch; refusing test writes');
const password=need('AGENTGIT_TEST_OWNER_PASSWORD');
const temp=await mkdtemp(join(tmpdir(),'spmax-hosted-'));
let cookie='';const keyIds:string[]=[];
const cleanEnv:NodeJS.ProcessEnv={...process.env};for(const n of Object.keys(cleanEnv))if(/^(AGENTGIT_|GITDRIVE_|SPMAX_|OCI_)/.test(n))delete cleanEnv[n];
async function api(path:string,method='GET',data?:unknown,allow401=false){
  const r=await fetch(agentBase+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},...(data===undefined?{}:{body:JSON.stringify(data)}),redirect:'error',signal:AbortSignal.timeout(20000)});
  if(allow401&&r.status===401)return null;
  const b=await r.json();if(!r.ok||b.ok!==true)throw Error('AgentGit '+method+' '+path+' HTTP '+r.status);
  const c=r.headers.getSetCookie().map(v=>v.split(';',1)[0]).join('; ');if(c)cookie=c;
  return b;
}
function git(args:string[],cwd:string,auth?:string){
  const extra=auth?{GIT_CONFIG_COUNT:'1',GIT_CONFIG_KEY_0:'http.extraHeader',GIT_CONFIG_VALUE_0:'Authorization: Basic '+Buffer.from('x:'+auth).toString('base64')}:{};
  try{return execFileSync('git',args,{cwd,env:{...cleanEnv,...extra,GIT_TERMINAL_PROMPT:'0'},stdio:['ignore','pipe','pipe'],encoding:'utf8',timeout:60000}).trim();}
  catch{throw Error('Real hosted Git '+args[0]+' failed');}
}
try{
  const request={project:'TEST',versionId:'42',pageId:'10',requirementPageId:'11',expectedRequirementVersion:'1',expectedDecisionVersion:'1',verificationKey:'TEST-1'};
  const receipt=await makeContextReceipt({request,base:{request:{project:'TEST',versionId:'42',pageId:'10'},capturedAt:new Date().toISOString(),jira:{complete:true,versionName:'TEST',issues:[]},confluence:{state:'unavailable',reason:'Dedicated hosted service test; not Atlassian data'}},requirement:{state:'unavailable',reason:'Dedicated hosted service test'},decision:{state:'unavailable',reason:'Dedicated hosted service test'},verification:{state:'unavailable',reason:'Dedicated hosted service test'}});
  const v=new Vault();const stored=await v.store({schema:'shipproof.max.bundle/v1',receipt,provenance:null,association:'none'});assert.equal(stored.readbackVerified,true);assert.deepEqual((await v.get(stored.bundleId)).receipt,receipt);
  const oldKey=need('SPMAX_VAULT_KEY'),oldPull=need('GITDRIVE_OCI_PULL_TOKEN');
  try{process.env.SPMAX_VAULT_KEY=rand();await assert.rejects(new Vault().get(stored.bundleId));}finally{process.env.SPMAX_VAULT_KEY=oldKey;}
  try{process.env.GITDRIVE_OCI_PULL_TOKEN=rand();await assert.rejects(new Vault().get(stored.bundleId));}finally{process.env.GITDRIVE_OCI_PULL_TOKEN=oldPull;}
  console.log('PASS: actual hosted GitDrive encrypted write/readback; wrong key and wrong credential denied.');
  const account={email:'shipproof-max-test@example.invalid',password,name:'ShipProof MAX Test'};
  if(!await api('/api/auth/login','POST',account,true))await api('/api/auth/signup','POST',account);
  assert.ok(cookie,'AgentGit session missing');
  const create=await api('/api/git/repos','POST',{owner:'max-test',name:'hosted-'+randomBytes(6).toString('hex'),visibility:'private'});
  const repo=create.repo;assert.equal(repo.visibility,'private');const repository=repo.owner+'/'+repo.name;
  const fingerprint=hash(createPublicKey(repo.publicKeyPem).export({format:'der',type:'spki'}));
  const readRecord=await api('/api/keys','POST',{name:'max-hosted-read',scopes:['repo:read']});keyIds.push(readRecord.key.id);
  const writeRecord=await api('/api/keys','POST',{name:'max-hosted-push',scopes:['repo:read','repo:write']});keyIds.push(writeRecord.key.id);
  const read=readRecord.apiKey,write=writeRecord.apiKey;
  // Mask generated credentials even if an unforeseen error is printed by CI.
  if(process.env.GITHUB_ACTIONS==='true'){console.log('::add-mask::'+read);console.log('::add-mask::'+write);console.log('::add-mask::'+cookie);}
  git(['clone',agentBase+'/'+repository+'.git','checkout'],temp,write);const checkout=join(temp,'checkout');
  git(['config','user.name','Dedicated MAX integration test'],checkout);git(['config','user.email','shipproof-max-test@example.invalid'],checkout);
  await writeFile(join(checkout,'release.txt'),'Dedicated hosted integration test; no customer data\n');
  git(['add','release.txt'],checkout);git(['commit','-m','test: hosted MAX integration'],checkout);
  const commitSha=git(['rev-parse','HEAD'],checkout);git(['push','origin','HEAD:refs/heads/main'],checkout,write);
  const env:NodeJS.ProcessEnv={...process.env,AGENTGIT_API_KEY:read,AGENTGIT_REPOSITORY:repository,AGENTGIT_KEY_SHA256:fingerprint,AGENTGIT_COMMIT_SHA:commitSha,SPMAX_RECEIPT_JSON:JSON.stringify(receipt)};
  delete env.AGENTGIT_TEST_OWNER_PASSWORD;
  Object.assign(process.env,env);
  try{process.env.AGENTGIT_API_KEY=rand();await assert.rejects(new AgentGit().read(commitSha));}finally{process.env.AGENTGIT_API_KEY=read;}
  try{process.env.AGENTGIT_KEY_SHA256='0'.repeat(64);await assert.rejects(new AgentGit().read(commitSha));}finally{process.env.AGENTGIT_KEY_SHA256=fingerprint;}
  execFileSync(process.execPath,['--experimental-strip-types','max/live.ts'],{env,stdio:'inherit',timeout:180000});
  console.log('PASS: all eight tools against dedicated real HTTPS services. Receipt uses the actual deterministic policy engine with test inputs, not live Jira/Confluence.');
}finally{
  try{for(const id of keyIds)await api('/api/keys/'+encodeURIComponent(id),'DELETE');}finally{await rm(temp,{recursive:true,force:true});}
}
