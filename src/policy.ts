import { z } from 'zod';
const short = z.string().min(1).max(500);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const requestSchema = z.object({
  project: z.string().regex(/^[A-Z][A-Z0-9_]{1,29}$/),
  versionId: z.string().regex(/^[0-9]{1,20}$/),
  pageId: z.string().regex(/^[0-9]{1,20}$/)
}).strict();
export type ReleaseRequest = z.infer<typeof requestSchema>;
const status = z.enum(['done','open','unknown']);
const issueKey = z.string().regex(/^[A-Z][A-Z0-9_]*-[0-9]+$/);
const issueSchema = z.object({key:issueKey,summary:short,updated:short,status,
  dependencies:z.array(z.object({key:issueKey,status,relationship:short}).strict()).max(100)}).strict();
export const evidenceSchema = z.object({
  request:requestSchema,
  capturedAt:z.string().datetime(),
  jira:z.object({complete:z.boolean(),versionName:short,issues:z.array(issueSchema).max(200)}).strict(),
  confluence:z.discriminatedUnion('state',[
    z.object({state:z.literal('available'),id:z.string().regex(/^[0-9]{1,20}$/),title:short,version:z.number().int().positive(),bodyDigest:digest}).strict(),
    z.object({state:z.literal('unavailable'),reason:short}).strict()
  ])
}).strict();
export type Evidence = z.infer<typeof evidenceSchema>;
export type Gate = {id:string;pass:boolean;detail:string};
export function evaluate(e: Evidence) {
  const unique = new Set(e.jira.issues.map(i=>i.key));
  const active = e.jira.issues.filter(i=>i.status!=='done');
  const blocked = e.jira.issues.flatMap(i=>i.dependencies.filter(d=>d.status!=='done').map(d=>({issue:i.key,...d})));
  const gates:Gate[] = [
    {id:'complete-snapshot',pass:e.jira.complete && unique.size===e.jira.issues.length,detail:'Bounded Jira search finished without duplicate keys'},
    {id:'nonempty-release',pass:e.jira.issues.length>0,detail:e.jira.issues.length+' visible release issues'},
    {id:'work-complete',pass:active.length===0,detail:active.length+' issues not in Done category'},
    {id:'dependencies-complete',pass:blocked.length===0,detail:blocked.length+' unresolved or unknown linked dependencies'},
    {id:'decision-evidence',pass:e.confluence.state==='available' && e.confluence.id===e.request.pageId,detail:'Selected Confluence page snapshot is accessible (not approval)'}
  ];
  return {decision:gates.every(g=>g.pass)?'REVIEW_READY' as const:'HOLD' as const,
    gates, active:active.map(i=>i.key), blocked};
}
export function canonical(x:unknown):string {
  if(x===null || typeof x==='string' || typeof x==='boolean') return JSON.stringify(x);
  if(typeof x==='number' && Number.isFinite(x)) return JSON.stringify(x);
  if(Array.isArray(x)) return '['+x.map(canonical).join(',')+']';
  if(typeof x==='object' && x!==null && Object.getPrototypeOf(x)===Object.prototype){
    const o=x as Record<string,unknown>;
    return '{'+Object.keys(o).sort().map(k=>JSON.stringify(k)+':'+canonical(o[k])).join(',')+'}';
  }
  throw new Error('Unsupported canonical JSON value');
}
export async function sha256(s:string):Promise<string>{
  const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
}
const envelopeSchema=z.object({schema:z.literal('shipproof/receipt-v1'),evidence:evidenceSchema,
  result:z.unknown(),digest}).strict();
export async function makeReceipt(input:Evidence){
  const evidence=evidenceSchema.parse(input);
  const payload={schema:'shipproof/receipt-v1' as const,evidence,result:evaluate(evidence)};
  return {...payload,digest:await sha256(canonical(payload))};
}
export type Receipt=Awaited<ReturnType<typeof makeReceipt>>;
export async function verifyReceipt(input:unknown){
  try{
    const {digest,...payload}=envelopeSchema.parse(input);
    const integrity=await sha256(canonical(payload))===digest;
    const policy=canonical(evaluate(payload.evidence))===canonical(payload.result);
    return {valid:integrity && policy,integrity,policy};
  }catch{return {valid:false,integrity:false,policy:false};}
}
