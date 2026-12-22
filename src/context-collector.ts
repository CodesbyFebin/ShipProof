import {evidenceSchema,sha256,type Evidence} from './policy.ts';
import {contextRequestSchema,makeContextReceipt,type PageEvidence,type VerificationEvidence} from './contextodian.ts';
type Obj=Record<string,unknown>;
const object=(v:unknown):Obj=>{if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('Unexpected API response');return v as Obj;};
const text=(v:unknown):string=>{if(typeof v!=='string'||!v.length)throw new Error('Unexpected API field');return v;};
const arr=(v:unknown):unknown[]=>{if(!Array.isArray(v))throw new Error('Unexpected API list');return v;};
const status=(v:unknown):'done'|'open'|'unknown'=>{try{const k=object(object(v).statusCategory).key;return k==='done'?'done':k==='new'||k==='indeterminate'?'open':'unknown';}catch{return 'unknown';}};
type JsonResponse={ok:boolean;status:number;json():Promise<unknown>};
async function json(r:JsonResponse,source:string){if(!r.ok)throw new Error(source+' HTTP '+r.status);return object(await r.json());}
export interface ContextClient {
 version(id:string):Promise<JsonResponse>; project(key:string):Promise<JsonResponse>;
 search(body:Record<string,unknown>):Promise<JsonResponse>;
 issue(key:string,kind:'status'|'verification'):Promise<JsonResponse>;
 page(id:string):Promise<JsonResponse>;
}
export async function collectContext(raw:unknown,client:ContextClient,now=()=>new Date()){
  const req=contextRequestSchema.parse(raw);
  const version=await json(await client.version(req.versionId),'Jira version');
  const project=await json(await client.project(req.project),'Jira project');
  if(String(version.id)!==req.versionId||project.id==null||String(version.projectId)!==String(project.id)||project.key!==req.project)throw new Error('Version does not belong to the requested project');
  const issues:Evidence['jira']['issues']=[];
  let token:string|undefined;let complete=false;
  const tokens=new Set<string>();
  for(let page=0;page<4;page++){
    const jql='project = "'+req.project+'" AND fixVersion = '+req.versionId+' ORDER BY key ASC';
    const response=await json(await client.search({jql,maxResults:50,fields:['summary','status','updated','issuelinks'],...(token?{nextPageToken:token}:{})}),'Jira search');
    for(const item of arr(response.issues)){
      const i=object(item), f=object(i.fields);
      const dependencies=arr(f.issuelinks).map(value=>{
        const link=object(value); const inward=link.inwardIssue!==undefined;
        const other=object(inward?link.inwardIssue:link.outwardIssue);const type=object(link.type);
        let s:'done'|'open'|'unknown'='unknown';
        try{s=status(object(other.fields).status);}catch{/* inaccessible status remains unknown */}
        return {key:text(other.key),status:s,relationship:text(inward?type.inward:type.outward)};
      }).sort((a,b)=>a.key.localeCompare(b.key)||a.relationship.localeCompare(b.relationship));
      issues.push({key:text(i.key),summary:text(f.summary),updated:text(f.updated),status:status(f.status),dependencies});
    }
    if(issues.length>200)throw new Error('Release exceeds supported evidence limit');
    if(response.isLast===true){complete=true;break;}
    if(typeof response.nextPageToken!=='string'||!response.nextPageToken||tokens.has(response.nextPageToken))break;
    token=response.nextPageToken;tokens.add(token);
  }
  // Re-read linked issue status as the caller, including cross-project targets.
  // Unknown, unavailable, and over-budget links remain HOLD; never infer Done.
  const keys=[...new Set(issues.flatMap(i=>i.dependencies.map(d=>d.key)))].sort();
  const resolved=new Map<string,'done'|'open'|'unknown'>();
  for(let offset=0;offset<Math.min(keys.length,25);offset+=5){
    await Promise.all(keys.slice(offset,Math.min(offset+5,25)).map(async key=>{
      if(!/^[A-Z][A-Z0-9_]*-[0-9]+$/.test(key))return;
      try{const item=await json(await client.issue(key,"status"),'Jira linked issue');
        resolved.set(key,item.key===key?status(object(item.fields).status):'unknown');
      }catch{resolved.set(key,'unknown');}
    }));
  }
  for(const i of issues)for(const d of i.dependencies)d.status=resolved.get(d.key)??'unknown';
  async function page(id:string):Promise<PageEvidence>{
    try{
      const p=await json(await client.page(id),'Confluence page');
      if(p.status!=='current'||String(p.id)!==id)throw new Error('Page not current');
      const body=text(object(object(p.body).storage).value),v=object(p.version);
      const n=v.number,updatedAt=new Date(text(v.createdAt)).toISOString();
      if(typeof n!=="number"||!Number.isSafeInteger(n)||n<1)throw new Error('Bad page version');
      return {state:'available',id,title:text(p.title),version:n,bodyDigest:await sha256(body),updatedAt};
    }catch{return {state:'unavailable',reason:'Page missing, inaccessible or invalid version metadata'};}
  }
  async function verifyIssue():Promise<VerificationEvidence>{
    try{
      const i=await json(await client.issue(req.verificationKey,"verification"),'Jira verification issue');
      if(i.key!==req.verificationKey)throw new Error('Wrong issue');
      const f=object(i.fields);
      return {state:'available',key:req.verificationKey,status:status(f.status),versionIds:arr(f.fixVersions).map(v=>text(object(v).id)),updatedAt:new Date(text(f.updated)).toISOString()};
    }catch{return {state:'unavailable',reason:'Verification issue missing, inaccessible or invalid'};}
  }
  const [decision,requirement,verification]=await Promise.all([page(req.pageId),page(req.requirementPageId),verifyIssue()]);
  const confluence:Evidence['confluence']=decision.state==='available'?{state:'available',id:decision.id,title:decision.title,version:decision.version,bodyDigest:decision.bodyDigest}:decision;
  const base=evidenceSchema.parse({request:{project:req.project,versionId:req.versionId,pageId:req.pageId},capturedAt:now().toISOString(),jira:{complete,versionName:text(version.name),issues},confluence});
  const receipt=await makeContextReceipt({request:req,base,decision,requirement,verification});
  if(new TextEncoder().encode(JSON.stringify(receipt,null,2)).length>900_000)throw new Error("Evidence exceeds receipt size limit");
  return receipt;
}
