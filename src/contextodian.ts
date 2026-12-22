import {z} from 'zod';
import {canonical,sha256,evaluate,evidenceSchema,requestSchema,verifyReceipt as verifyV1,type Gate} from './policy.ts';
const numeric=z.string().regex(/^[0-9]{1,20}$/);
const version=z.string().regex(/^[1-9][0-9]{0,7}$/);
const issueKey=z.string().regex(/^[A-Z][A-Z0-9_]{1,29}-[0-9]{1,20}$/);
const date=z.string().datetime({offset:true});
const digest=z.string().regex(/^[a-f0-9]{64}$/);
export const contextRequestSchema=requestSchema.extend({
  requirementPageId:numeric, expectedRequirementVersion:version, expectedDecisionVersion:version, verificationKey:issueKey
}).strict().refine(x=>x.requirementPageId!==x.pageId,{message:'Requirement and decision must be separate pages'});
const pageSchema=z.discriminatedUnion('state',[
  z.object({state:z.literal('available'),id:numeric,title:z.string().min(1).max(500),version:z.number().int().positive(),bodyDigest:digest,updatedAt:date}).strict(),
  z.object({state:z.literal('unavailable'),reason:z.string().min(1).max(500)}).strict()
]);
const verificationSchema=z.discriminatedUnion('state',[
  z.object({state:z.literal('available'),key:issueKey,status:z.enum(['done','open','unknown']),versionIds:z.array(numeric).max(100),updatedAt:date}).strict(),
  z.object({state:z.literal('unavailable'),reason:z.string().min(1).max(500)}).strict()
]);
export const contextEvidenceSchema=z.object({
  request:contextRequestSchema, base:evidenceSchema, requirement:pageSchema, decision:pageSchema, verification:verificationSchema
}).strict();
export type ContextEvidence=z.infer<typeof contextEvidenceSchema>;
export type ContextRequest=z.infer<typeof contextRequestSchema>;
export type PageEvidence=z.infer<typeof pageSchema>;
export type VerificationEvidence=z.infer<typeof verificationSchema>;
const DAY=86400000;
const time=(value:string)=>Date.parse(value);
export function evaluateContext(e:ContextEvidence){
  const result=evaluate(e.base);
  const r=e.request,b=e.base,q=e.requirement,d=e.decision,v=e.verification;
  const sameScope=b.request.project===r.project&&b.request.versionId===r.versionId&&b.request.pageId===r.pageId;
  const linkedPage=d.state==='available'&&b.confluence.state==='available'&&d.id===b.confluence.id&&d.version===b.confluence.version&&d.bodyDigest===b.confluence.bodyDigest&&d.title===b.confluence.title;
  const pinnedReq=q.state==='available'&&q.id===r.requirementPageId&&q.version===Number(r.expectedRequirementVersion);
  const pinnedDecision=d.state==='available'&&d.id===r.pageId&&d.version===Number(r.expectedDecisionVersion)&&linkedPage;
  const ordered=q.state==='available'&&d.state==='available'&&time(d.updatedAt)>=time(q.updatedAt);
  const captured=time(b.capturedAt);
  const fresh=d.state==='available'&&time(d.updatedAt)<=captured&&captured-time(d.updatedAt)<=14*DAY;
  const reqTime=q.state==='available'&&time(q.updatedAt)<=captured;
  const verified=v.state==='available'&&v.key===r.verificationKey&&v.status==='done'&&v.versionIds.includes(r.versionId)&&b.jira.issues.some(i=>i.key===v.key&&i.status==='done'&&time(i.updated)===time(v.updatedAt));
  const verificationAfter=verified&&v.state==='available'&&q.state==='available'&&time(v.updatedAt)>=time(q.updatedAt)&&time(v.updatedAt)<=captured;
  const gates:Gate[]=[...result.gates,
    // Replay-time gate. During live collection base.request is built from the request, so
    // sameScope is true by construction and this can only fail on the decision-snapshot half.
    // It bites when a receipt is re-verified after its embedded scope was altered and the
    // digest recomputed - which is exactly the case verification exists to catch.
    {id:'scope-consistency',pass:sameScope&&Boolean(linkedPage),detail:'Embedded scope and decision snapshot agree with the request (replay-time check)'},
    {id:'requirement-version',pass:pinnedReq&&reqTime,detail:q.state==='available'?'Expected requirement v'+r.expectedRequirementVersion+'; current v'+q.version:q.reason},
    {id:'decision-version',pass:Boolean(pinnedDecision),detail:d.state==='available'?'Expected decision v'+r.expectedDecisionVersion+'; current v'+d.version:d.reason},
    {id:'decision-consistency',pass:ordered,detail:'Decision revision must not precede the selected requirement revision (chronology only)'},
    {id:'decision-freshness',pass:fresh,detail:'Decision page updated within 14 days of capture, no future timestamps'},
    {id:'engineering-verification',pass:Boolean(verified&&verificationAfter),detail:'Selected verification issue must be visible, Done, in release scope, consistent with search, and updated after requirement'}
  ];
  return {...result,gates,decision:gates.every(g=>g.pass)?'REVIEW_READY' as const:'HOLD' as const};
}
const envelope=z.object({schema:z.literal('shipproof/receipt-v2'),evidence:contextEvidenceSchema,result:z.unknown(),digest}).strict();
export async function makeContextReceipt(input:ContextEvidence){
  const evidence=contextEvidenceSchema.parse(input);
  const payload={schema:'shipproof/receipt-v2' as const,evidence,result:evaluateContext(evidence)};
  return {...payload,digest:await sha256(canonical(payload))};
}
export type ContextReceipt=Awaited<ReturnType<typeof makeContextReceipt>>;
export async function verifyContextReceipt(input:unknown){
  if(typeof input==='object'&&input!==null&&'schema'in input&&input.schema==='shipproof/receipt-v1')return verifyV1(input);
  try{const {digest,...payload}=envelope.parse(input);
    const integrity=await sha256(canonical(payload))===digest;
    const policy=canonical(evaluateContext(payload.evidence))===canonical(payload.result);
    return {valid:integrity&&policy,integrity,policy};
  }catch{return {valid:false,integrity:false,policy:false};}
}
