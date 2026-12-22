# ShipProof Launch Control 2.0
**Powered by Contextodian — release decisions with inspectable evidence.** A Codegeist 2026 entry by CodesbyFebin, category: Apps for Software Teams.

ShipProof is a read-only Atlassian Forge application for release managers. Enter a Jira project key, numeric fixVersion ID, two Confluence page IDs and reviewed versions, and a verification issue key; the app fetches visible release work, checks eleven named gates, generates a SHA-256 integrity receipt and offers a separate local verification workflow. The app does not authorize or perform deployments.

## Features and implementation
- Jira enhanced search (POST /rest/api/3/search/jql), version/project validation and bounded token pagination.
- Confluence REST v2 retrieves two selected current pages, revision timestamps, versions and SHA-256 of storage bodies. No page body exported.
- Eleven gates: complete search, nonempty release, completed visible work, resolved links, decision availability, scope consistency, pinned requirement version, pinned decision version, ordering, decision freshness (14 days), and verification issue consistency. Up to 25 distinct linked work items are re-read directly as the user, including cross-project dependencies; unknown or over-budget links hold.
- Responsive React Forge Custom UI with source-linked gates, actionable blockers, work filtering, receipt export and offline import verification.
- One Rovo Release Guardian and three read-only actions exposed through rovo:mcp; assessment actions return bounded evidence references (not page bodies or Jira summaries).
- Teamwork Graph curated query for the current user's first 25 assigned or updated work items over the last 30 days, optional contextual panel.
- No production sample-data fallback, remote backend, LLM API, customer-data storage, or privileged asApp access.

## Judge installation
**Forge production v2.0.0 is deployed.** App ID: `5928cbc7-a810-49fa-9439-ccb83626f1e7`.

[Open judge installation instructions and public link](docs/INSTALL.md). The link's installation page was verified; an independent judge tenant install has not been tested. The development app was installed in Jira and connected to Confluence. The dashboard rendered successfully on the demo site. Teamwork Graph returned unavailable and displayed its fallback; release assessment, Rovo and MCP live acceptance are still pending.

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

Start in Jira Apps > ShipProof. Select a real version, separate requirement and decision pages, their previously reviewed revisions, and a verification issue in the release. Verify results against Jira. See [installation and acceptance](docs/INSTALL.md).

```sh
npm run verify -- /path/to/receipt.json
```

Verification checks canonical JSON hash and independently recomputes the policy; a valid digest is not a signature, timestamp authority, zero-knowledge proof, authenticity or permission proof. Keep exported receipts confidential.

## Status
Forge registration, production/development deployment and demo-site Jira/Confluence installation are verified (see [judge acceptance](docs/INSTALL.md)). Automated tests alone do not verify live API behavior. Contextodian is the name of the new in-repo context validation module, not an import from an independently deployed Contextodian service. Version and chronology checks detect changed and stale context; they do not analyze semantic conflict, establish CI execution, or attest human approval. V1 receipt verification remains supported. See [validation](docs/VALIDATION.md), [security](SECURITY.md), [submission draft](docs/DEVPOST.md) and [demo storyboard](docs/DEMO.md).

## Attribution
Original project implementation begun for Codegeist on 20 December 2026. AI assistance: ChatGPT generated source, tests, design, and documentation with human review pending. V2 builds on the previously created ShipProof v1 repository and adapts visual tokens from the user-supplied Launch Control archive. The archive’s seeded workspace, backend and approval/storage implementation were not copied; no other pre-existing project was imported. Third-party dependencies are listed and pinned in package-lock.json; their licenses remain applicable. No affiliation or endorsement implied. No open-source license selected yet. This public source is available for evaluation; see [privacy notice](docs/PRIVACY.md) and [evaluation use](docs/TERMS.md).
