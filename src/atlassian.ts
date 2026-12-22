import api,{route} from '@forge/api';
import {collectContext} from './context-collector';
import {responseObject as json} from './evidence';
type Obj=Record<string,unknown>;
const object=(v:unknown):Obj=>{if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('Unexpected Graph response');return v as Obj;};
const text=(v:unknown):string=>{if(typeof v!=='string'||!v.length)throw new Error('Unexpected Graph field');return v;};
const arr=(v:unknown):unknown[]=>{if(!Array.isArray(v))throw new Error('Unexpected Graph list');return v;};
export async function assess(raw:unknown){
 const user=api.asUser();
 return collectContext(raw,{
  version:id=>user.requestJira(route`/rest/api/3/version/${id}`),
  project:key=>user.requestJira(route`/rest/api/3/project/${key}`),
  search:body=>user.requestJira(route`/rest/api/3/search/jql`,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(body)}),
  issue:(key,kind)=>kind==='status'?user.requestJira(route`/rest/api/3/issue/${key}?fields=status`):user.requestJira(route`/rest/api/3/issue/${key}?fields=status,fixVersions,updated`),
  page:id=>user.requestConfluence(route`/wiki/api/v2/pages/${id}?body-format=storage`)
 });
}
export async function graph(accountId:unknown){
  if(typeof accountId!=='string'||!(/^[a-zA-Z0-9:_-]{1,128}$/).test(accountId))throw new Error('Signed-in user required');
  const query=`query ShipProofAssigned($userId: ID!) {
    atlassianUserWorkItems(userId:$userId, roles:[ASSIGNED, UPDATED], since:"P30D", first:25) {
      edges { node { ... on JiraWorkItem { id key summary status { name } } } }
      pageInfo { hasNextPage }
    }
  }`;
  const body=await json(await api.asUser().requestTeamworkGraph(query,{userId:'ari:cloud:identity::user/'+accountId}),'Teamwork Graph');
  if(Array.isArray(body.errors)&&body.errors.length)throw new Error('Graph query returned errors');
  const connection=object(object(body.data).atlassianUserWorkItems);
  const rows=arr(connection.edges).map(e=>{const n=object(object(e).node);return {id:text(n.id),key:text(n.key),title:text(n.summary),status:typeof n.status==='object'&&n.status?String(object(n.status).name):'Unknown'};});
  return {rows,hasMore:object(connection.pageInfo).hasNextPage===true};
}
