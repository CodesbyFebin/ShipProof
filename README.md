# ShipProof
**Release decisions with inspectable evidence.** A Codegeist 2026 entry by CodesbyFebin, category: Apps for Software Teams.

ShipProof is a read-only Atlassian Forge application for release managers. Enter a Jira project key, numeric fixVersion ID and Confluence decision-page ID; the app fetches visible release work, checks five named gates, generates a SHA-256 integrity receipt and offers a separate local verification workflow. The app does not authorize or perform deployments.

## Features and implementation
- Jira enhanced search (POST /rest/api/3/search/jql), version/project validation and bounded token pagination.
- Confluence REST v2 selected current page, version and SHA-256 of storage body. No page body exported.
- Five gates: complete bounded search, nonempty release, all visible issues Done, all linked work Done, current selected decision page available. All linked work is conservatively considered; unknown status holds.
- Responsive React Forge Custom UI with source-linked gates, actionable blockers, work filtering, receipt export and offline import verification.
- One Rovo Release Guardian and three read-only actions exposed through rovo:mcp; assessment actions return bounded evidence references (not page bodies or Jira summaries).
- Teamwork Graph curated query for the current user's first 25 assigned work items, optional contextual panel.
- No production sample-data fallback, remote backend, LLM API, customer-data storage, or privileged asApp access.

## Quick start
Prerequisites: Node 24 (or current Node 22), npm, Atlassian developer account and a Jira + Confluence test site, permissions to browse test work. Connect Confluence as optional app for the same tenant; grant graph scopes where available.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm audit --audit-level=high
npm install -g @forge/cli
forge login
forge register ShipProof   # once only: inserts assigned app ID in manifest
forge lint
forge deploy -e development
forge install -e development
```

Choose Jira and your test site when prompted, then connect the optional Confluence product in Atlassian administration. Never commit tokens. The supplied manifest deliberately has no fake app ID; registration is mandatory. Do not register again if already registered.

Start in Jira Apps > ShipProof. Select a real version and a current Confluence page (page ID is available in its URL). Verify results against Jira. See [installation and acceptance](docs/INSTALL.md).

```sh
npm run verify -- /path/to/receipt.json
```

Verification checks canonical JSON hash and independently recomputes the policy; a valid digest is not a signature, timestamp authority, zero-knowledge proof, authenticity or permission proof. Keep exported receipts confidential.

## Status
Source implementation and locally run checks are not evidence of live deployment. The existing five gates are intentionally unchanged: this version does not implement freshness, changed requirements, approval verification, persistent history, or Git provenance. See [validation](docs/VALIDATION.md), [security](SECURITY.md), [submission draft](docs/DEVPOST.md) and [demo storyboard](docs/DEMO.md).

## Attribution
Original project implementation begun for Codegeist on 20 December 2026. AI assistance: ChatGPT generated source, tests, design, and documentation with human review pending. No pre-existing CodesbyFebin project code copied. Third-party dependencies are listed and pinned in package-lock.json; their licenses remain applicable. No affiliation or endorsement implied. No open-source license selected yet.
