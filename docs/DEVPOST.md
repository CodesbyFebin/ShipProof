# Devpost draft — NOT SUBMITTED
**Project:** ShipProof Launch Control 2.0 — Powered by Contextodian
**Track:** Apps for Software Teams
**Pitch:** Jira work may look complete while cross-project dependencies remain unresolved or requirement decisions have changed. ShipProof converts explicitly selected context into eleven deterministic gates, returns HOLD or REVIEW READY, and produces independently replayable evidence receipts.
**Implementation:** Forge Custom UI, permission-filtered Jira enhanced search and direct linked issue reads, Confluence REST v2 revision metadata and page hashes, independent SHA-256 receipts with offline verification; Rovo Release Guardian and three rovo:mcp actions; optional Teamwork Graph curated query of current user's assigned/updated work.
**Limitations:** Reviewed versions are user-provided; chronology is not semantic agreement, a Done verification ticket is not a CI attestation, and REVIEW_READY is not approval. Graph is optional and permissions may filter results. No production mocks or external LLM.
**Source:** https://github.com/CodesbyFebin/ShipProof
**Evidence:** 60 tests, local typecheck/build/audit passed; no authenticated live Atlassian acceptance yet. Public v1 local preview https://youtu.be/W_m7bSKe0ro is NOT the installed v2 demo.
**AI assistance and pre-existing work:** ChatGPT assisted code, tests, documentation and design. V2 extends earlier in-competition ShipProof source and adapts visual tokens from the submitted Launch Control archive; no seeded data, shared KVS or unsafe approval logic imported. No separate Contextodian repository was imported.
**Pending mandatory:** Actual Forge App ID and clean tenant judge installation URL, live demo recording, eligibility confirmations and final submission. Claim bonus prizes only after live verification.
