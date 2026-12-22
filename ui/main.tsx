import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { invoke, router } from '@forge/bridge';
import { verifyReceipt, requestSchema, type Receipt, type ReleaseRequest } from '../src/policy';
import './style.css';

type Graph = { rows: { id: string; title: string; status: string }[]; hasMore: boolean };
type Filter = 'all' | 'attention';
const labels: Record<string, string> = {
  'complete-snapshot': 'Complete evidence snapshot', 'nonempty-release': 'Nonempty release',
  'work-complete': 'Release work complete', 'dependencies-complete': 'Linked work resolved',
  'decision-evidence': 'Decision document available',
};
const fields = [
  ['project', 'Jira project key', 'ENG', 'Project settings → Details'],
  ['versionId', 'Fix version ID', '10001', 'Numeric ID in the Jira release URL'],
  ['pageId', 'Confluence page ID', '123456', 'Numeric ID in the decision page URL'],
] as const;
function Status({ state }: { state: 'done' | 'open' | 'unknown' }) {
  return <span className={`status ${state}`}>{state === 'done' ? 'Done' : state === 'open' ? 'Open' : 'Unknown'}</span>;
}
function App() {
  const [form, setForm] = useState<ReleaseRequest>({ project: '', versionId: '', pageId: '' });
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [navigationError, setNavigationError] = useState('');
  const [graph, setGraph] = useState<Graph | null>(null);
  const [graphError, setGraphError] = useState('');
  const [graphBusy, setGraphBusy] = useState(false);
  const [verification, setVerification] = useState<{ text: string; ok: boolean } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [tab, setTab] = useState<'assessment' | 'verify'>('assessment');
  const [filter, setFilter] = useState<Filter>('all');
  async function assess(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(''); setReceipt(null); setNavigationError(''); setFilter('all');
    const parsed = requestSchema.safeParse({ project: form.project.trim().toUpperCase(), versionId: form.versionId.trim(), pageId: form.pageId.trim() });
    if (!parsed.success) { setError('Enter a valid uppercase project key and numeric version and page IDs.'); return; }
    setBusy(true);
    try {
      const data = await invoke<Receipt>('assess', parsed.data);
      if (!(await verifyReceipt(data)).valid) throw new Error('Invalid response');
      setReceipt(data as Receipt);
    } catch { setError('No assessment was produced. Confirm the project and version belong together, that Jira is reachable, and that your permissions are granted. Then retry.'); }
    finally { setBusy(false); }
  }
  function update(key: keyof ReleaseRequest, value: string) {
    setForm(old => ({ ...old, [key]: key === 'project' ? value.toUpperCase() : value }));
    setReceipt(null); setError(''); setNavigationError('');
  }
  async function openIssue(key: string) {
    setNavigationError('');
    try { await router.open('/browse/' + encodeURIComponent(key)); }
    catch { setNavigationError('Could not open Jira issue. Search for ' + key + ' in Jira.'); }
  }
  async function loadGraph() {
    setGraphBusy(true); setGraphError(''); setGraph(null);
    try {
      const data = await invoke<Graph>('graph');
      if (!data || !('rows' in data) || !Array.isArray(data.rows)) throw new Error('Invalid graph response');
      setGraph(data);
    } catch { setGraphError('Teamwork Graph unavailable. Check feature access and granted scopes. This does not affect the release verdict.'); }
    finally { setGraphBusy(false); }
  }
  function download() {
    if (!receipt) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `shipproof-${receipt.evidence.request.project}-${receipt.evidence.request.versionId}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function verifyFile(file?: File) {
    if (!file || verifying) return;
    setVerification(null);
    if (file.size > 1_000_000) { setVerification({ok:false,text:'File exceeds the 1 MB limit.'}); return; }
    setVerifying(true);
    try {
      const result = await verifyReceipt(JSON.parse(await file.text()));
      setVerification({ok:result.valid, text:result.valid ? 'Digest and policy replay match. Source authenticity is not established.' : 'Invalid receipt: digest, schema or policy does not match.'});
    } catch { setVerification({ok:false,text:'The file is not valid JSON.'}); }
    finally { setVerifying(false); }
  }
  const result = receipt?.result, ev = receipt?.evidence;
  const shown = ev?.jira.issues.filter(i => filter === 'all' || i.status !== 'done' || i.dependencies.some(d => d.status !== 'done')) ?? [];
  const held = result?.decision === 'HOLD';
  return <div className="workspace">
    <header className="topbar"><div className="brand"><span className="mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="21" height="21" fill="none"><path d="M12 3 20 6v6c0 5-4.5 8.1-8 9-3.5-.9-8-4-8-9V6l8-3Z" stroke="currentColor" strokeWidth="1.8"/><path d="m8 12 2.6 2.6L16 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></span><span>ShipProof</span></div><span className="read-only"><span className="live-dot"/>Read-only · Policy v1</span></header>
    <main>
      <div className="page-heading"><div><h1>{tab === 'assessment' ? 'Release assurance' : 'Receipt verification'}</h1><p className="muted">{tab === 'assessment' ? 'Review Jira work and Confluence decision evidence before shipping.' : 'Check a saved evidence receipt without querying Atlassian.'}</p></div></div>
      <nav className="tabs" aria-label="ShipProof views"><button aria-current={tab === 'assessment' ? 'page' : undefined} onClick={() => setTab('assessment')}>Release workspace</button><button aria-current={tab === 'verify' ? 'page' : undefined} onClick={() => setTab('verify')}>Verify receipt</button></nav>
      {tab === 'assessment' ? <>
        <section className="panel scope" aria-labelledby="scope-title"><h2 id="scope-title">Release scope</h2><form onSubmit={assess} aria-busy={busy}><div className="fields">{fields.map(([key,label,placeholder,hint]) => <label key={key} htmlFor={key}><span>{label}</span><input id={key} value={form[key]} placeholder={placeholder} required maxLength={key === 'project' ? 30 : 20} inputMode={key === 'project' ? 'text' : 'numeric'} autoComplete="off" disabled={busy} aria-describedby={`${key}-hint`} onChange={e => update(key,e.target.value)}/><small id={`${key}-hint`}>{hint}</small></label>)}</div><div className="form-actions"><button className="primary" disabled={busy} type="submit">{busy ? 'Assessing…' : receipt ? 'Reassess release' : 'Assess release'}</button><span className="muted small">Uses your current Atlassian permissions.</span></div></form>{error && <div className="notice danger" role="alert">{error}</div>}</section>
        <div role="status" className="sr-only">{busy ? 'Retrieving Jira and Confluence evidence.' : result ? `Assessment complete: ${result.decision}. ${result.gates.filter(g => g.pass).length} of five gates passed.` : ''}</div>
        {busy && <section className="panel empty"><div className="spinner" aria-hidden="true"/><h2>Retrieving release evidence</h2><p>Checking Jira issues, linked work and the selected Confluence page.</p></section>}
        {receipt && result && ev ? <>
          <section className={`verdict ${held ? 'hold' : 'ready'}`} aria-label="Release verdict"><div className="verdict-main"><span className="verdict-icon" aria-hidden="true">{held ? '!' : '✓'}</span><div><div className="release-label">{ev.request.project} / {ev.jira.versionName}</div><h2>{held ? 'HOLD' : 'REVIEW READY'}</h2><p>{held ? 'Resolve the failed checks before requesting human review.' : 'All five checks passed for the evidence visible to you.'}</p></div></div><div className="verdict-aside"><strong>{result.gates.filter(g => g.pass).length}<span>/5</span></strong><small>Gates passed</small></div></section>
          <div className="metrics"><article className="metric"><span>Visible work items</span><strong>{ev.jira.issues.length}</strong><small>Jira fix version {ev.request.versionId}</small></article><article className="metric"><span>Work not done</span><strong>{result.active.length}</strong><small>Includes unknown state</small></article><article className="metric"><span>Unresolved links</span><strong>{result.blocked.length}</strong><small>Returned links only</small></article></div>
          {held && <section className="panel blockers"><h2>Needs attention</h2>{navigationError && <p className="notice danger" role="alert">{navigationError}</p>}{result.gates.filter(g => !g.pass).map(g => <div className="blocker" key={g.id}><span className="blocker-mark" aria-hidden="true">!</span><div><strong>{labels[g.id] || g.id}</strong><p>{g.detail}</p>{g.id === 'work-complete' && <div className="issue-links">{result.active.map(key => <button className="link" key={key} onClick={() => void openIssue(key)}>{key}</button>)}</div>}{g.id === 'dependencies-complete' && <ul className="links-list">{result.blocked.slice(0,100).map((d,i) => <li key={`${d.issue}-${d.key}-${i}`}><button className="link" onClick={() => void openIssue(d.issue)}>{d.issue}</button> <span>{d.relationship}</span> <button className="link" onClick={() => void openIssue(d.key)}>{d.key}</button> <Status state={d.status}/></li>)}</ul>}{g.id === 'dependencies-complete' && result.blocked.length > 100 && <p className="muted small">First 100 linked blockers shown here; full evidence is below and in the receipt.</p>}</div></div>)}</section>}
          <section className="panel"><div className="section-head"><h2>Five release gates</h2><span className="muted small">Deterministic policy</span></div>{result.gates.map(g => <div className="gate" key={g.id}><span className={`gate-icon ${g.pass?'pass':'fail'}`} aria-hidden="true">{g.pass?'✓':'!'}</span><div className="gate-text"><strong>{labels[g.id] || g.id}</strong><p>{g.detail}</p><small>{g.id === 'decision-evidence' ? `Confluence · page ${ev.request.pageId}` : `Jira · ${ev.request.project} · version ${ev.request.versionId}`}</small></div><span className={`status ${g.pass?'done':'open'}`}>{g.pass?'Pass':'Hold'}</span></div>)}</section>
          <section className="panel"><h2>Decision evidence</h2>{ev.confluence.state === 'available' ? <><strong>{ev.confluence.title}</strong><p className="muted">Confluence page {ev.confluence.id} · version {ev.confluence.version}</p><p className="small muted">Body digest (SHA-256)</p><code>{ev.confluence.bodyDigest}</code><p className="muted small">Page availability is not approval or proof that the decision is current relative to requirements.</p></> : <p role="alert" className="notice danger">{ev.confluence.reason}</p>}</section>
          <section className="panel"><div className="section-head"><h2>Jira evidence</h2><div className="filter" role="group" aria-label="Filter work items"><button aria-pressed={filter==='all'} onClick={() => setFilter('all')}>All</button><button aria-pressed={filter==='attention'} onClick={() => setFilter('attention')}>Needs attention</button></div></div><p className="muted small">{shown.length} of {ev.jira.issues.length} visible work items</p>{navigationError && !held && <p className="notice danger" role="alert">{navigationError}</p>}<div className="scroll"><table><thead><tr><th scope="col">Issue</th><th scope="col">Summary</th><th scope="col">State</th><th scope="col">Linked work</th></tr></thead><tbody>{shown.map((i,n) => <tr key={`${i.key}-${n}`}><td><button className="link" onClick={() => void openIssue(i.key)}>{i.key}</button></td><td>{i.summary}</td><td><Status state={i.status}/></td><td>{i.dependencies.length ? i.dependencies.map((d,j) => <div className="dependency" key={j}>{d.relationship}: <button className="link" onClick={() => void openIssue(d.key)}>{d.key}</button> <Status state={d.status}/></div>) : 'None returned'}</td></tr>)}</tbody></table></div>{!shown.length && <p className="muted">No work items match this view.</p>}</section>
          <section className="panel"><div className="section-head"><h2>Evidence receipt</h2><button className="primary" onClick={download}>Download JSON</button></div><p className="muted small">Captured {new Date(ev.capturedAt).toLocaleString()} · SHA-256</p><code>{receipt.digest}</code><p className="muted small">Export includes visible issue summaries and source IDs. Keep it confidential. The digest checks consistency, not authorship or real-time approval.</p></section>
        </> : !busy && !error && <section className="panel empty"><span className="empty-symbol" aria-hidden="true">◇</span><h2>No assessment yet</h2><p>Choose a Jira release and a Confluence decision page to evaluate the five gates.</p></section>}
        <details className="panel optional"><summary>Teamwork Graph — optional assigned work</summary><p className="muted small">First page only; this is not part of the release policy.</p><button onClick={() => void loadGraph()} disabled={graphBusy}>{graphBusy?'Loading…':'Load my work'}</button>{graphError && <p role="alert" className="notice danger">{graphError}</p>}{graph && <><p>{graph.rows.length} visible items{graph.hasMore?' · more available':''}</p>{!graph.rows.length && <p className="muted">No items returned; access may limit results.</p>}{graph.rows.map(x => <div className="gate" key={x.id}><strong>{x.title}</strong><span>{x.status}</span></div>)}</>}</details>
      </> : <section className="panel verify-panel"><h2>Import a receipt</h2><p className="muted">Choose a ShipProof JSON receipt. Verification runs locally in this browser; no file is uploaded.</p><label htmlFor="receipt-file">Evidence receipt (JSON)</label><input id="receipt-file" type="file" accept=".json,application/json" disabled={verifying} onChange={e => {const file=e.target.files?.[0];e.target.value='';void verifyFile(file);}}/><p role="status" className={verification ? `notice ${verification.ok?'success':'danger'}` : 'muted'}>{verifying?'Verifying receipt…':verification?.text}</p></section>}
      <footer>ShipProof · Evidence is not authorization. Results reflect only data visible at capture time.</footer>
    </main>
  </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
