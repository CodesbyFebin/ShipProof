/** Test-only bridge. Production uses native Forge bridge, not this isolated browser fixture. */
import {makeContextReceipt,contextRequestSchema,type ContextEvidence} from '../../src/contextodian.ts';
let count=0;
export async function invoke(method:string,payload?:unknown){
 if(method==='graph')return {rows:[],hasMore:false};
 const request=contextRequestSchema.parse(payload);
 if(request.project==='FAIL')throw new Error('Test-only transport failure');
 count++;
 const decision={state:'available' as const,id:request.pageId,title:'Release decision — test fixture',version:3,bodyDigest:'a'.repeat(64),updatedAt:'2026-12-19T00:00:00Z'};
 const evidence:ContextEvidence={request,base:{request:{project:request.project,versionId:request.versionId,pageId:request.pageId},capturedAt:'2026-12-20T10:00:00.000Z',jira:{complete:true,versionName:'2.4 – test fixture',issues:[{key:'ENG-101',summary:'Prepare release notes',updated:'2026-12-19T00:00:00Z',status:'done',dependencies:[]},{key:'ENG-102',summary:'Validate release migration',updated:'2026-12-19T00:00:00Z',status:'done',dependencies:[{key:'OPS-142',status:count===1?'open':'done',relationship:'is blocked by'}]}]},confluence:{state:'available',id:decision.id,title:decision.title,version:decision.version,bodyDigest:decision.bodyDigest}},decision,requirement:{state:'available',id:request.requirementPageId,title:'Requirement — test fixture',version:1,bodyDigest:'b'.repeat(64),updatedAt:'2026-12-18T00:00:00Z'},verification:{state:'available',key:request.verificationKey,status:'done',versionIds:[request.versionId],updatedAt:'2026-12-19T00:00:00Z'}};
 return makeContextReceipt(evidence);
}
export const router={open:async(_url:string)=>{}};
