# Security and limitations
Report suspected vulnerabilities privately to the repository maintainer via GitHub. Do not post receipts publicly.
- All product calls use Forge asUser, never elevation to app principal. Product/issue permissions constrain visible data. No arbitrary JQL or URLs: server validates uppercase project and numeric IDs, uses route tagged templates, checks version belongs to project.
- Read-only design: enhanced search POST retrieves data, no mutation endpoint. No secret, analytics egress, external model calls, persisted customer data or shared receipt store.
- Current user's context accountId drives TWG query; cannot impersonate an arbitrary user via payload.
- UI renders plain text via React, never injected HTML. Receipt upload is parsed locally with 1MB bound; hash and policy check require strict schema. Data may contain confidential Jira titles; user controls download.
- Bounded four search pages (up to 200 issues), 100 links per issue, explicit last-page flag, duplicate key detection, unknown links held. Malformed/API failure produces no readiness verdict. Not a complete site-wide release assurance claim: hidden issues/links may not be returned, paging is not atomic, search can lag, page selection is user-provided, and link relevance is conservative. No formal approval or deployment checks.
- Receipt hash is unkeyed; an attacker can edit evidence and recompute a valid digest. Independent reproduction confirms policy consistency, not provenance. To authenticate receipts, future work requires signing/trusted key and timestamp.
- Rovo receives only data requested by the user in authorized context; instructions explicitly prohibit deployment or invented claims. Agent responses require testing, and user must check raw result.
- Integration testing, platform security review, accessibility assessment and threat model review on real Forge tenant remain pending.
