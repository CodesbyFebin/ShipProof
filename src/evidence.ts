import { requestSchema, evidenceSchema, makeReceipt, sha256, type Evidence } from './policy.ts';

type Obj = Record<string, unknown>;
export type ApiResponse = { ok: boolean; status: number; json(): Promise<unknown> };
export interface EvidenceClient {
  version(id: string): Promise<ApiResponse>;
  project(key: string): Promise<ApiResponse>;
  search(body: { jql: string; maxResults: number; fields: string[]; nextPageToken?: string }): Promise<ApiResponse>;
  page(id: string): Promise<ApiResponse>;
}
const object = (v: unknown): Obj => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Unexpected API response');
  return v as Obj;
};
const text = (v: unknown): string => {
  if (typeof v !== 'string' || !v.length) throw new Error('Unexpected API field');
  return v;
};
const arr = (v: unknown): unknown[] => {
  if (!Array.isArray(v)) throw new Error('Unexpected API list');
  return v;
};
const status = (v: unknown): 'done' | 'open' | 'unknown' => {
  try {
    const k = object(object(v).statusCategory).key;
    return k === 'done' ? 'done' : k === 'new' || k === 'indeterminate' ? 'open' : 'unknown';
  } catch { return 'unknown'; }
};
export async function responseObject(r: ApiResponse, source: string) {
  if (!r.ok) throw new Error(`${source} HTTP ${r.status}`);
  return object(await r.json());
}

/** No fixture fallback. Only permission-filtered data from the supplied Atlassian client. */
export async function collectEvidence(raw: unknown, client: EvidenceClient, now = () => new Date()) {
  const req = requestSchema.parse(raw);
  const version = await responseObject(await client.version(req.versionId), 'Jira version');
  const project = await responseObject(await client.project(req.project), 'Jira project');
  if (String(version.id) !== req.versionId || String(version.projectId) !== String(project.id) || project.key !== req.project || project.id == null) {
    throw new Error('Version does not belong to the requested project');
  }
  const issues: Evidence['jira']['issues'] = [];
  let token: string | undefined;
  let complete = false;
  const tokens = new Set<string>();
  for (let page = 0; page < 4; page++) {
    const response = await responseObject(await client.search({
      jql: `project = "${req.project}" AND fixVersion = ${req.versionId} ORDER BY key ASC`,
      maxResults: 50,
      fields: ['summary', 'status', 'updated', 'issuelinks'],
      ...(token ? { nextPageToken: token } : {})
    }), 'Jira search');
    for (const item of arr(response.issues)) {
      const i = object(item), f = object(i.fields);
      const dependencies = arr(f.issuelinks).map(value => {
        const link = object(value), inward = link.inwardIssue !== undefined;
        const other = object(inward ? link.inwardIssue : link.outwardIssue), type = object(link.type);
        let s: 'done' | 'open' | 'unknown' = 'unknown';
        try { s = status(object(other.fields).status); } catch { /* missing status is unknown */ }
        return { key: text(other.key), status: s, relationship: text(inward ? type.inward : type.outward) };
      }).sort((a, b) => a.key.localeCompare(b.key) || a.relationship.localeCompare(b.relationship));
      issues.push({ key: text(i.key), summary: text(f.summary), updated: text(f.updated), status: status(f.status), dependencies });
    }
    if (issues.length > 200) throw new Error('Release exceeds supported evidence limit');
    if (response.isLast === true) { complete = true; break; }
    if (typeof response.nextPageToken !== 'string' || !response.nextPageToken || tokens.has(response.nextPageToken)) break;
    token = response.nextPageToken;
    tokens.add(token);
  }
  let confluence: Evidence['confluence'];
  try {
    const p = await responseObject(await client.page(req.pageId), 'Confluence page');
    if (p.status !== 'current' || String(p.id) !== req.pageId) throw new Error('Page is not current');
    const body = text(object(object(p.body).storage).value);
    const revision = object(p.version).number;
    if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1) throw new Error('Invalid page version');
    confluence = { state: 'available', id: req.pageId, title: text(p.title), version: revision, bodyDigest: await sha256(body) };
  } catch { confluence = { state: 'unavailable', reason: 'Page missing, inaccessible, empty, or Confluence not connected' }; }
  const receipt = await makeReceipt(evidenceSchema.parse({ request: req, capturedAt: now().toISOString(), jira: { complete, versionName: text(version.name), issues }, confluence }));
  // Bound the serialized response, not only the input. Forge action transport has a 1 MB ceiling.
  if (new TextEncoder().encode(JSON.stringify(receipt, null, 2)).length > 900_000) throw new Error('Evidence exceeds receipt size limit');
  return receipt;
}
