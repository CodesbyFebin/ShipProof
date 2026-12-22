import Resolver from '@forge/resolver';
import { assess, graph } from './atlassian';
import { contextActionInput, receiptActionInput } from './action-input';
import { verifyContextReceipt as verifyReceipt } from './contextodian';
const r = new Resolver();
r.define('assess', ({payload}) => assess(payload));
r.define('graph', ({context}) => graph(context.accountId));
export const handler = r.getDefinitions();
// Rovo and MCP receive only necessary evidence references, never page bodies or issue summaries.
export const assessRelease = async (payload: unknown) => {
  const rec = await assess(contextActionInput(payload));
  return {
    decision: rec.result.decision,
    gates: rec.result.gates,
    active: rec.result.active,
    blocked: rec.result.blocked.slice(0, 100),
    totalBlocked: rec.result.blocked.length,
    visibleIssues: rec.evidence.base.jira.issues.length,
    capturedAt: rec.evidence.base.capturedAt,
    release: rec.evidence.request,
    versionName: rec.evidence.base.jira.versionName,
    decisionPage: rec.evidence.base.confluence.state === 'available' ? { id: rec.evidence.base.confluence.id, version: rec.evidence.base.confluence.version } : null,
    requirementPage: rec.evidence.requirement.state==='available'?{id:rec.evidence.requirement.id,version:rec.evidence.requirement.version}:null,
    verification: rec.evidence.verification,
    digest: rec.digest,
    limitation: 'Visible Jira scope only. Revision and chronology checks are not semantic proof or actual CI execution. Human review only, not deployment authorization.'
  };
};
export const releaseBlockers = assessRelease;
export const verifyEvidence = async (payload: unknown) => {
  const receipt = receiptActionInput(payload);
  if (!receipt) return {valid:false, integrity:false, policy:false};
  try { return await verifyReceipt(JSON.parse(receipt)); }
  catch { return {valid:false, integrity:false, policy:false}; }
};
