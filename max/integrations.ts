import { createHash, createPublicKey, verify, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { z } from 'zod';
import { canonical } from '../src/policy.ts';
import { verifyContextReceipt } from '../src/contextodian.ts';

const hex64 = /^[a-f0-9]{64}$/;
const sha = z.string().regex(/^[a-f0-9]{40}$/);
const digest = z.string().regex(/^sha256:[a-f0-9]{64}$/);
const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const repo = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}\/[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/);
const registryRepo = z.string().regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)*$/).max(160);
const BOUND = 2_000_000;
const json = (b: Buffer) => JSON.parse(b.toString('utf8')) as unknown;
export const hash = (b: Buffer|string) => createHash('sha256').update(b).digest('hex');
const ociDigest = (b: Buffer) => 'sha256:'+hash(b);
const b64 = (b:Buffer) => b.toString('base64');
function env(name:string) { const v=process.env[name]; if(!v) throw Error('Missing configuration: '+name); return v; }
function origin(value:string) {
  const u=new URL(value);
  if (u.username||u.password||u.pathname!=='/'||u.search||u.hash || (u.protocol!=='https:' && !(u.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(u.hostname)))) throw Error('Use a plain HTTPS origin (HTTP only on loopback)');
  return u.origin;
}
function credential(name:string,min:number) {const v=env(name);if(v.length<min||v.length>512||/[^\x21-\x7e]/.test(v))throw Error('Invalid credential configuration: '+name);return v;}
async function request(base:string,path:string,auth:string,method='GET',body?:Buffer,media='application/json',expected=200) {
  if(!path.startsWith('/')||path.startsWith('//'))throw Error('Bad API path');
  const target=new URL(path,base);
  if(target.origin!==base)throw Error('Cross-origin API path denied');
  const r=await fetch(target,{method,redirect:'error',signal:AbortSignal.timeout(20_000),headers:{Authorization:auth,Accept:'application/json, application/vnd.oci.image.manifest.v1+json, application/octet-stream',...(body?{'Content-Type':media}: {})},...(body?{body:new Uint8Array(body)}:{})}).catch(()=>{throw Error('Service connection failed');});
  if(r.status!==expected){await r.body?.cancel();throw Error('Service returned HTTP '+r.status);}
  const claimed=Number(r.headers.get('content-length')??0);
  if(claimed>BOUND){await r.body?.cancel();throw Error('Service response exceeds limit');}
  const reader=r.body?.getReader();let total=0;const chunks:Buffer[]=[];
  if(reader){try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>BOUND)throw Error('Service response exceeds limit');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}}
  return {bytes:Buffer.concat(chunks),headers:r.headers};
}
const signedBody=z.object({schema:z.literal('agentgit.receipt.v1'),repository:repo,ref:z.string().startsWith('refs/heads/').max(300),old_commit:sha.nullable(),commit:sha,commit_sha256:z.string().regex(hex64),tree_hash:sha,diff_digest:z.string().regex(hex64),author:z.string().max(500).nullable(),email:z.string().max(500).nullable(),timestamp:z.string().datetime(),previous_receipt:z.string().regex(hex64).nullable()}).strict();
const signed=z.object({id,receiptJson:z.string().max(16000),signature:z.string().max(200),publicKey:z.string().max(4000),newCommit:sha,commitSha256:z.string().regex(hex64)});
type Signed=z.infer<typeof signed>;
const proof=z.object({id,commit:sha,signatureValid:z.literal(true),commitMatchesRepo:z.literal(true),verified:z.literal(true)});
export function verifyAgentSignature(row:Signed,repository:string,fingerprint:string,commit:string) {
  const b=signedBody.parse(JSON.parse(row.receiptJson));
  const k=createPublicKey(row.publicKey);
  if(k.asymmetricKeyType!=='ed25519'||hash(k.export({format:'der',type:'spki'}))!==fingerprint||b.repository!==repository||b.commit!==commit||row.newCommit!==commit||row.commitSha256!==b.commit_sha256||!verify(null,Buffer.from(row.receiptJson),k,Buffer.from(row.signature,'base64')))throw Error('AgentGit receipt signature, key pin or scope mismatch');
  return b;
}
export class AgentGit {
  readonly repository=repo.parse(env('AGENTGIT_REPOSITORY'));
  readonly fingerprint=z.string().regex(hex64).parse(env('AGENTGIT_KEY_SHA256'));
  readonly base=origin(env('AGENTGIT_URL'));
  private readonly auth='Bearer '+credential('AGENTGIT_API_KEY',24);
  private get path(){return '/api/git/repos/'+this.repository.split('/').map(encodeURIComponent).join('/')+'/receipts';}
  async read(commit:string, receiptId?:string) {
    sha.parse(commit);if(receiptId)id.parse(receiptId);
    const r=z.object({ok:z.literal(true),receipts:z.array(signed).max(50)}).parse(json((await request(this.base,this.path,this.auth)).bytes));
    const rows=r.receipts.filter(x=>x.newCommit===commit&&(!receiptId||x.id===receiptId));
    if(rows.length!==1)throw Error('Exactly one matching recent signed push receipt required; provide receiptId if ambiguous');
    const row=rows[0], b=verifyAgentSignature(row,this.repository,this.fingerprint,commit);
    const v=z.object({ok:z.literal(true),verification:proof}).parse(json((await request(this.base,this.path+'/'+encodeURIComponent(row.id)+'/verify',this.auth,'POST')).bytes));
    if(v.verification.id!==row.id||v.verification.commit!==commit)throw Error('AgentGit verification scope mismatch');
    return {id:row.id,repository:b.repository,commit:b.commit,commitSha256:b.commit_sha256,receiptSha256:hash(row.receiptJson),publicKeySha256:this.fingerprint,signatureValid:true,commitMatchesRepo:true};
  }
}
const provenance=z.object({id,repository:repo,commit:sha,commitSha256:z.string().regex(hex64),receiptSha256:z.string().regex(hex64),publicKeySha256:z.string().regex(hex64),signatureValid:z.literal(true),commitMatchesRepo:z.literal(true)}).strict();
const bundle=z.object({schema:z.literal('shipproof.max.bundle/v1'),receipt:z.unknown(),provenance:provenance.nullable(),association:z.enum(['none','operator-supplied'])}).strict();
type Bundle=z.infer<typeof bundle>;
const envelope=z.object({schema:z.literal('shipproof.max.encrypted/v1'),iv:z.string().regex(/^[a-f0-9]{24}$/),tag:z.string().regex(/^[a-f0-9]{32}$/),ciphertext:z.string().max(BOUND)}).strict();
const descriptor=z.object({mediaType:z.string(),digest,size:z.number().int().positive().max(BOUND)}).strict();
const manifestType='application/vnd.oci.image.manifest.v1+json';
const configType='application/vnd.oci.image.config.v1+json';
const layerType='application/vnd.shipproof.max.encrypted.v1+json';
const configBytes=Buffer.from('{"schema":"shipproof.max.oci/v1"}');
const manifest=z.object({schemaVersion:z.literal(2),mediaType:z.literal(manifestType),config:descriptor,layers:z.tuple([descriptor])}).strict();
function desc(bytes:Buffer,mediaType:string){return {mediaType,digest:ociDigest(bytes),size:bytes.length};}
export async function checkedReceipt(receipt:unknown){
  const raw=canonical(receipt);
  if(Buffer.byteLength(raw)>600_000)throw Error('Receipt exceeds vault limit');
  const v=await verifyContextReceipt(receipt);
  if(!v.valid || !receipt || typeof receipt!=='object'||!('schema'in receipt)||receipt.schema!=='shipproof/receipt-v2')throw Error('Valid ShipProof v2 receipt required');
  return receipt as {schema:string,digest:string,result:{decision:string}};
}
async function checkBundle(value:unknown){const b=bundle.parse(value);await checkedReceipt(b.receipt);if((b.provenance===null)!==(b.association==='none'))throw Error('Invalid provenance association');return b;}
export class Vault {
  readonly repository=registryRepo.parse(env('GITDRIVE_OCI_REPOSITORY'));
  readonly base=origin(env('GITDRIVE_URL'));
  readonly pull='Basic '+b64(Buffer.from('gitdrive:'+credential('GITDRIVE_OCI_PULL_TOKEN',24)));
  private readonly key=Buffer.from(z.string().regex(hex64).parse(env('SPMAX_VAULT_KEY')),'hex');
  private get path(){return '/v2/'+this.repository;}
  private get aad(){return Buffer.from('shipproof.max.encrypted/v1\0'+this.repository);}
  private seal(value:Bundle){
    const iv=randomBytes(12), c=createCipheriv('aes-256-gcm',this.key,iv);c.setAAD(this.aad);
    const ciphertext=Buffer.concat([c.update(canonical(value),'utf8'),c.final()]);
    return Buffer.from(canonical({schema:'shipproof.max.encrypted/v1',iv:iv.toString('hex'),tag:c.getAuthTag().toString('hex'),ciphertext:b64(ciphertext)}));
  }
  private open(bytes:Buffer){
    const e=envelope.parse(json(bytes)),d=createDecipheriv('aes-256-gcm',this.key,Buffer.from(e.iv,'hex'));d.setAAD(this.aad);d.setAuthTag(Buffer.from(e.tag,'hex'));
    return json(Buffer.concat([d.update(Buffer.from(e.ciphertext,'base64')),d.final()]));
  }
  async store(value:unknown){
    const b=await checkBundle(value);
    const push='Basic '+b64(Buffer.from('gitdrive:'+credential('GITDRIVE_OCI_PUSH_TOKEN',24)));
    const layer=this.seal(b), cfg=desc(configBytes,configType), data=desc(layer,layerType);
    for(const [d,bytes] of [[cfg,configBytes],[data,layer]] as const){
      const r=await request(this.base,this.path+'/blobs/uploads/?digest='+encodeURIComponent(d.digest),push,'POST',bytes,'application/octet-stream',201);
      if(r.headers.get('docker-content-digest')!==d.digest)throw Error('Blob upload acknowledgment mismatch');
    }
    const raw=Buffer.from(canonical({schemaVersion:2,mediaType:manifestType,config:cfg,layers:[data]}));
    const bundleId=ociDigest(raw),tag='sp-'+bundleId.slice(7);
    const r=await request(this.base,this.path+'/manifests/'+tag,push,'PUT',raw,manifestType,201);
    if(r.headers.get('docker-content-digest')!==bundleId)throw Error('Manifest acknowledgment mismatch');
    const retrieved=await this.get(bundleId);
    if(canonical(retrieved)!==canonical(b))throw Error('Vault roundtrip mismatch');
    return {bundleId,receiptDigest:(await checkedReceipt(b.receipt)).digest,encrypted:true,readbackVerified:true};
  }
  async get(bundleId:string){
    digest.parse(bundleId);
    const r=await request(this.base,this.path+'/manifests/'+bundleId,this.pull);
    if(ociDigest(r.bytes)!==bundleId||r.headers.get('docker-content-digest')!==bundleId)throw Error('Manifest digest mismatch');
    const m=manifest.parse(json(r.bytes));
    if(canonical(m.config)!==canonical(desc(configBytes,configType))||m.layers[0].mediaType!==layerType)throw Error('Unexpected vault descriptor');
    const layer=m.layers[0];const encrypted=await request(this.base,this.path+'/blobs/'+layer.digest,this.pull);
    if(encrypted.bytes.length!==layer.size||ociDigest(encrypted.bytes)!==layer.digest||encrypted.headers.get('docker-content-digest')!==layer.digest)throw Error('Encrypted blob digest mismatch');
    return checkBundle(this.open(encrypted.bytes));
  }
  async list(){
    const r=await request(this.base,this.path+'/tags/list?n=100',this.pull);
    const tags=z.object({name:z.literal(this.repository),tags:z.array(z.string()).max(100)}).parse(json(r.bytes));
    return {bundleIds:tags.tags.filter(x=>/^sp-[a-f0-9]{64}$/.test(x)).map(x=>'sha256:'+x.slice(3)),truncated:r.headers.has('link'),note:'Index hints only; retrieve by digest to verify. Sorted by registry tag, not time.'};
  }
}
