/** Test-only Forge bridge. Explicitly injected by vite.browser.config.ts, never by production vite.config.ts. */
import { makeReceipt, requestSchema, type Evidence } from '../../src/policy.ts';
let count=0;
export async function invoke(_method:string, payload?:unknown) {
  if(_method==='graph')return {rows:[],hasMore:false};
  const request=requestSchema.parse(payload);
  if(request.project==='FAIL')throw new Error('Test-only transport failure');
  count++;
  const evidence:Evidence={request,capturedAt:'2026-12-20T10:00:00.000Z',jira:{complete:true,versionName:'2.4 – test fixture',issues:[{key:'ENG-101',summary:'Prepare release notes',updated:'2026-12-19',status:'done',dependencies:[]},{key:'ENG-102',summary:'Validate release migration',updated:'2026-12-19',status:'done',dependencies:[{key:'OPS-142',status:count===1?'open':'done',relationship:'is blocked by'}]}]},confluence:{state:'available',id:request.pageId,title:'Release decision — test fixture',version:3,bodyDigest:'a'.repeat(64)}};
  return makeReceipt(evidence);
}
export const router={open:async(_url:string)=>{}};
