# Validation status — 22 December 2026
Source based on commit `9393f9fb271886576e1575731b1bc405c6d98a03`.

| Check | Result |
|---|---|
| Node 24.24.0 / npm 11.21.3 dependency install from lockfile | Passed; upstream peer-dependency warnings |
| Strict TypeScript | Passed |
| Node tests | 31/31 passed (18 existing policy tests + 13 new API contract and input-boundary tests) |
| Vite production build | Passed |
| npm audit --audit-level=high | 0 vulnerabilities reported at check time |
| Local browser smoke | Passed using isolated test-only bridge and Chromium: HOLD → REVIEW READY, attention filter, JSON download, valid receipt, tampered receipt rejection, failed request clearing stale result, mobile width |
| Visual review | Desktop and 375px mobile screenshots inspected using synthetic test-only bridge |
| Forge CLI 16.2.0 lint | Blocked: app ID missing; register with authorized Atlassian account |
| Real Jira, Confluence, Rovo, MCP, Teamwork Graph | Not run; requires registered app and authorized Atlassian test tenant |
| Production deployment and clean installation | Pending |
| Judge installation link, video, Marketplace | Pending |

The browser and API tests use explicit fixtures; no fixtures are embedded in the production client or used as a fallback by the Forge resolver. Local verification is not evidence of deployment. The unregistered source package is ready for the owner to attempt Forge registration, lint and development install, not a qualified production deployment. Do not claim platform acceptance until the checklist in INSTALL.md succeeds.

Earlier baseline CI: https://github.com/CodesbyFebin/ShipProof/actions/runs/50539999922 (original commit only, not the revised local package).
