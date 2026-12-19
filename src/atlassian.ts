import api,{route} from '@forge/api';
import {requestSchema,evidenceSchema,makeReceipt,sha256,type Evidence} from './policy';
type Obj=Record<string,unknown>;
const object=(v:unknown):Obj=>{if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('Unexpected API response');return v as Obj;};
const text=(v:unknown):string=>{if(typeof v!=='string'||!v.length)throw new Error('Unexpected API field');return v;};
const arr=(v:unknown):unknown[]=>{if(!Array.isArray(v))throw new Error('Unexpected API list');return v;};
const status=(v:unknown):'done'|'open'|'unknown'=>{try{const k=object(object(v).statusCategory).key;return k==='done'?'done':k==='new'||k==='indeterminate'?'open':'unknown';}catch{return 'unknown';}};
type JsonResponse={ok:boolean;status:number;json():Promise<unknown>};
async function json(r:JsonResponse,source:string){if(!r.ok)throw new Error(source+' HTTP '+r.status);return object(await r.json());}
export async function assess(raw:unknown){
  const req=requestSchema.parse(raw);
  const user=api.asUser();
  const version=await json(await user.requestJira(route`/rest/api/3/version/${req.versionId}`),'Jira version');
  const project=await json(await user.requestJira(route`/rest/api/3/project/${req.project}`),'Jira project');
  if(String(version.projectId)!==String(project.id)||project.key!==req.project)throw new Error('Version does not belong to the requested project');
  const issues:Evidence['jira']['issues']=[];
  let token:string|undefined;let complete=false;
  const tokens=new Set<string>();
  for(let page=0;page<4;page++){
    const jql='project = "'+req.project+'" AND fixVersion = '+req.versionId+' ORDER BY key ASC';
    const response=await json(await user.requestJira(route`/rest/api/3/search/jql`,{
      method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({jql,maxResults:50,fields:['summary','status','updated','issuelinks'],...(token?{nextPageToken:token}:{})})
    }),'Jira search');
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
    if(response.isLast===true){complete=true;break;}
    if(typeof response.nextPageToken!=='string'||!response.nextPageToken||tokens.has(response.nextPageToken))break;
    token=response.nextPageToken;tokens.add(token);
  }
  let confluence:Evidence['confluence'];
  try{
    const p=await json(await user.requestConfluence(route`/wiki/api/v2/pages/${req.pageId}?body-format=storage`),'Confluence page');
    if(p.status!=='current'||String(p.id)!==req.pageId)throw new Error('Page is not current');
    const body=text(object(object(p.body).storage).value);
    confluence={state:'available',id:req.pageId,title:text(p.title),version:Number(object(p.version).number),bodyDigest:await sha256(body)};
    if(!Number.isSafeInteger(confluence.version)||confluence.version<1)throw new Error('Invalid page version');
  }catch{confluence={state:'unavailable',reason:'Page missing, inaccessible, empty, or Confluence not connected'};}
  const receipt=await makeReceipt(evidenceSchema.parse({request:req,capturedAt:new Date().toISOString(),
    jira:{complete,versionName:text(version.name),issues},confluence}));
  if(new TextEncoder().encode(JSON.stringify(receipt,null,2)).length>1_000_000)throw new Error("Evidence exceeds receipt size limit");
  return receipt;
}
export async function graph(accountId:unknown){
  if(typeof accountId!=='string'||!(/^[a-zA-Z0-9:_-]{1,128}$/).test(accountId))throw new Error('Signed-in user required');
  const query=`query ShipProofAssigned($userId: ID!) {
    atlassianUserAssignedJiraWorkItems(userId:$userId, first:25) {
      edges { node { ... on JiraWorkItem { id title status { name } } } }
      pageInfo { hasNextPage }
    }
  }`;
  const body=await json(await api.asUser().requestTeamworkGraph(query,{userId:'ari:cloud:identity::user/'+accountId}),'Teamwork Graph');
  if(Array.isArray(body.errors)&&body.errors.length)throw new Error('Graph query returned errors');
  const connection=object(object(body.data).atlassianUserAssignedJiraWorkItems);
  const rows=arr(connection.edges).map(e=>{const n=object(object(e).node);return {id:text(n.id),title:text(n.title),status:typeof n.status==='object'&&n.status?String(object(n.status).name):'Unknown'};});
  return {rows,hasMore:object(connection.pageInfo).hasNextPage===true};
}
