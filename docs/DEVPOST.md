# Devpost draft — not submitted
**Project:** ShipProof — Context-aware release assurance
**Tagline:** Know what is ready, what's blocked, and what evidence supports the decision.
**Category:** Apps for Software Teams.
**Inspiration:** Release managers routinely reconcile work across Jira issues and decision documentation. A green checklist can disguise missing context; AI-generated confidence cannot substitute for evidence.
**What it does:** ShipProof reads permission-filtered Jira release issues and a selected Confluence decision page, applies five deterministic checks, surfaces unresolved linked work, and exports evidence with a SHA-256 digest. A separate verifier recomputes both digest and policy. Teams make the actual decision.
**How we built it:** TypeScript, React, Forge Custom UI and backend resolvers, Jira REST v3 enhanced search, Confluence REST v2, Rovo agent + three read-only actions via rovo:mcp, optional assigned-work context using the Teamwork Graph curated GraphQL API. Canonical JSON/Web Crypto, no external LLM call, no fabricated data.
**Challenges:** Permission boundaries, pagination, incomplete links, cross-product access, graph preview changes, distinguishing integrity from authenticity.
**What's next:** Signed evidence receipts, richer release policies, reviewer sign-off, deployment integration, accessibility and load testing.
**Disclosure:** New project, no prior project code incorporated, AI-assisted implementation and documentation; dependency licenses apply. Human review and live acceptance are pending.
**Judge link:** PENDING — must insert actual tested Forge production installation link.
**Video:** PENDING — public YouTube URL with live application demonstrated under 5 minutes.
**Repository:** https://github.com/CodesbyFebin/ShipProof (public repository; judge access still requires a Forge installation link).
**Bonus candidates:** Agent, MCP and TWG implemented in source but only select after successful live test; Marketplace review ticket pending.
