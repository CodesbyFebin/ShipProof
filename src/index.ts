import Resolver from '@forge/resolver';
import { assess, graph } from './atlassian';
import { releaseActionInput, receiptActionInput } from './action-input';
import { verifyReceipt } from './policy';
const r = new Resolver();
r.define('assess', ({payload}) => assess(payload));
r.define('graph', ({context}) => graph(context.accountId));
export const handler = r.getDefinitions();
// Rovo and MCP receive only necessary evidence references, never page bodies or issue summaries.
export const assessRelease = async (payload: unknown) => {
  const rec = await assess(releaseActionInput(payload));
  return {
    decision: rec.result.decision,
    gates: rec.result.gates,
    active: rec.result.active,
    blocked: rec.result.blocked.slice(0, 100),
    totalBlocked: rec.result.blocked.length,
    visibleIssues: rec.evidence.jira.issues.length,
    capturedAt: rec.evidence.capturedAt,
    release: rec.evidence.request,
    versionName: rec.evidence.jira.versionName,
    decisionPage: rec.evidence.confluence.state === 'available' ? { id: rec.evidence.confluence.id, version: rec.evidence.confluence.version } : null,
    digest: rec.digest,
    limitation: 'Visible Jira scope only. Page availability is not approval. Human review only, not deployment authorization.'
  };
};
export const releaseBlockers = assessRelease;
export const verifyEvidence = async (payload: unknown) => {
  const receipt = receiptActionInput(payload);
  if (!receipt) return {valid:false, integrity:false, policy:false};
  try { return await verifyReceipt(JSON.parse(receipt)); }
  catch { return {valid:false, integrity:false, policy:false}; }
};
