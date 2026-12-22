import { requestSchema } from './policy.ts';
/** Rovo may include platform context metadata. Never use it as input or identity. */
export function releaseActionInput(raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Release inputs are required');
  const { project, versionId, pageId } = raw as Record<string, unknown>;
  return requestSchema.parse({ project, versionId, pageId });
}
export function receiptActionInput(raw: unknown): string | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  const receipt = (raw as Record<string, unknown>).receipt;
  if (typeof receipt === 'string' && new TextEncoder().encode(receipt).length <= 1_000_000) return receipt;
}
/** v2 uses explicit page baselines; ignores platform metadata, not caller-supplied authorization. */
import {contextRequestSchema} from './contextodian.ts';
export function contextActionInput(raw:unknown){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Release inputs required');
 const {project,versionId,pageId,requirementPageId,expectedRequirementVersion,expectedDecisionVersion,verificationKey}=raw as Record<string,unknown>;
 return contextRequestSchema.parse({project,versionId,pageId,requirementPageId,expectedRequirementVersion,expectedDecisionVersion,verificationKey});
}
