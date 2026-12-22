// Exercise real, disposable upstream services. Never use hosted credentials or customer data.
import assert from 'node:assert/strict';
import {spawn,execFileSync,type ChildProcess} from 'node:child_process';
import {randomBytes,createPublicKey} from 'node:crypto';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {createServer} from 'node:net';
import {hash,AgentGit} from './integrations.ts';
import {makeContextReceipt} from '../src/contextodian.ts';
const required=(n:string)=>{const v=process.env[n];if(!v)throw Error(n+' required');return resolve(v);};
const agentDir=required('AGENTGIT_SOURCE_DIR'),driveDir=required('GITDRIVE_SOURCE_DIR'),work=required('SPMAX_TEST_WORK');
const temp=await mkdtemp(join(tmpdir(),'spmax-e2e-'));
const children:ChildProcess[]=[];
const rand=()=>randomBytes(32).toString('hex');
const cleanEnv:NodeJS.ProcessEnv={...process.env};
for(const name of Object.keys(cleanEnv))if(/^(AGENTGIT_|GITDRIVE_|SPMAX_|OCI_)/.test(name))delete cleanEnv[name];
async function port(){
  const s=createServer();await new Promise<void>(r=>s.listen(0,'127.0.0.1',r));const a=s.address();if(!a||typeof a==='string')throw Error('Missing port');
  await new Promise<void>(r=>s.close(()=>r()));return a.port;
}
function launch(command:string,args:string[],cwd:string,env:NodeJS.ProcessEnv){
  const p=spawn(command,args,{cwd,env,stdio:'ignore'});children.push(p);return p;
}
async function ready(base:string,path:string,p:ChildProcess){
  for(let i=0;i<100;i++){if(p.exitCode!==null)throw Error('Service terminated during startup');
    try{if((await fetch(base+path,{signal:AbortSignal.timeout(1000)})).ok)return;}catch{}
    await new Promise(r=>setTimeout(r,500));
  }throw Error('Service unavailable: '+path);
}
function git(args:string[],cwd:string,auth?:string){
  const extra=auth?{GIT_CONFIG_COUNT:'1',GIT_CONFIG_KEY_0:'http.extraHeader',GIT_CONFIG_VALUE_0:'Authorization: Basic '+Buffer.from('x:'+auth).toString('base64')}:{};
  try{return execFileSync('git',args,{cwd,env:{...cleanEnv,...extra,GIT_TERMINAL_PROMPT:'0'},stdio:['ignore','pipe','pipe'],encoding:'utf8',timeout:30000}).trim();}
  catch{throw Error('Real Git '+args[0]+' failed');}
}
async function api(base:string,path:string,method='GET',cookie?:string,data?:unknown){
  const r=await fetch(base+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},...(data===undefined?{}:{body:JSON.stringify(data)}),redirect:'error',signal:AbortSignal.timeout(15000)});
  const body=await r.json() as {ok:boolean;[key:string]:any};
  if(!r.ok||body.ok!==true)throw Error('AgentGit '+method+' '+path+' HTTP '+r.status);
  return {body,cookie:r.headers.getSetCookie().map(v=>v.split(';',1)[0]).join('; ')};
}
try{
  assert.ok(process.env.AG_RECEIPT_SECRET,'Disposable AgentGit receipt secret required');
  const agentPort=await port(),drivePort=await port(),agentBase='http://127.0.0.1:'+agentPort,driveBase='http://127.0.0.1:'+drivePort;
  const agent=launch(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(agentPort)],agentDir,{...cleanEnv,DATABASE_URL:'file:'+join(work,'agentgit.db'),AG_GIT_ROOT:join(work,'git'),NODE_ENV:'production'});
  const pull=rand(),push=rand(),key=rand();
  const drive=launch('python3',['server.py'],driveDir,{...cleanEnv,DRIVE_DATA:join(temp,'vault'),DRIVE_PASSWORD:rand(),HOST:'127.0.0.1',PORT:String(drivePort),DRIVE_SECURE_COOKIE:'0',OCI_PULL_TOKEN:pull,OCI_PUSH_TOKEN:push});
  await Promise.all([ready(agentBase,'/',agent),ready(driveBase,'/health',drive)]);
  // Actual private account, generated repository key, separate read/write keys.
  const account=await api(agentBase,'/api/auth/signup','POST',undefined,{email:'max-test@example.invalid',password:rand(),name:'MAX test'});
  assert.ok(account.cookie);
  const create=await api(agentBase,'/api/git/repos','POST',account.cookie,{owner:'max-test',name:'test-release',visibility:'private'});
  const repo=create.body.repo;assert.equal(repo.visibility,'private');
  const repository=repo.owner+'/'+repo.name;
  const fingerprint=hash(createPublicKey(repo.publicKeyPem).export({format:'der',type:'spki'}));
  const read=(await api(agentBase,'/api/keys','POST',account.cookie,{name:'max-read',scopes:['repo:read']})).body.apiKey;
  const write=(await api(agentBase,'/api/keys','POST',account.cookie,{name:'max-push',scopes:['repo:read','repo:write']})).body.apiKey;
  // Real smart-HTTP Git push; no signed-receipt fabrication.
  git(['clone',agentBase+'/'+repository+'.git','checkout'],temp,write);
  const checkout=join(temp,'checkout');
  git(['config','user.name','Disposable MAX test'],checkout);git(['config','user.email','max-test@example.invalid'],checkout);
  await writeFile(join(checkout,'release.txt'),'Disposable integration test release\n');
  git(['add','release.txt'],checkout);git(['commit','-m','test: real MAX integration'],checkout);
  const commitSha=git(['rev-parse','HEAD'],checkout);
  git(['push','origin','HEAD:refs/heads/main'],checkout,write);
  // Deliberate local test evidence passed through the actual eleven-gate engine, not a fake Atlassian integration.
  const request={project:'TEST',versionId:'42',pageId:'10',requirementPageId:'11',expectedRequirementVersion:'1',expectedDecisionVersion:'1',verificationKey:'TEST-1'};
  const receipt=await makeContextReceipt({request,base:{request:{project:'TEST',versionId:'42',pageId:'10'},capturedAt:new Date().toISOString(),jira:{complete:true,versionName:'TEST',issues:[]},confluence:{state:'unavailable',reason:'Disposable service test'}},requirement:{state:'unavailable',reason:'Disposable service test'},decision:{state:'unavailable',reason:'Disposable service test'},verification:{state:'unavailable',reason:'Disposable service test'}});
  const env={...cleanEnv,AGENTGIT_URL:agentBase,AGENTGIT_API_KEY:read,AGENTGIT_REPOSITORY:repository,AGENTGIT_KEY_SHA256:fingerprint,AGENTGIT_COMMIT_SHA:commitSha,GITDRIVE_URL:driveBase,GITDRIVE_OCI_PULL_TOKEN:pull,GITDRIVE_OCI_PUSH_TOKEN:push,GITDRIVE_OCI_REPOSITORY:'shipproof/max-test',SPMAX_VAULT_KEY:key,SPMAX_RECEIPT_JSON:JSON.stringify(receipt)};
  Object.assign(process.env,env);
  // Authentication and pin failure must fail closed against the real AgentGit service.
  process.env.AGENTGIT_API_KEY=rand();await assert.rejects(new AgentGit().read(commitSha));
  process.env.AGENTGIT_API_KEY=read;process.env.AGENTGIT_KEY_SHA256='0'.repeat(64);await assert.rejects(new AgentGit().read(commitSha));
  process.env.AGENTGIT_KEY_SHA256=fingerprint;
  execFileSync(process.execPath,['--experimental-strip-types','max/live.ts'],{env,stdio:'inherit',timeout:180000});
  console.log('PASS: actual AgentGit private-repository Git push, authenticated receipt verification, denial and key pin; real GitDrive encrypted vault; eight MCP tools.');
}finally{
  for(const p of children){if(p.exitCode===null){p.kill();await new Promise<void>(r=>{p.once('exit',()=>r());setTimeout(()=>{p.kill('SIGKILL');r();},2000).unref();});}}
  await rm(temp,{recursive:true,force:true});
}
