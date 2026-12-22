# Installation and judge acceptance

## Install the deployed competition entry
**App ID:** `5928cbc7-a810-49fa-9439-ccb83626f1e7` (CodesbyFebin, production version 2.0.0).

[Install ShipProof on Jira and connect Confluence](https://developer.atlassian.com/console/install/5928cbc7-a810-49fa-9439-ccb83626f1e7?signature=AYABeDQmAMor5tmFfxaBsJjw%2BR0AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBJzke4ebCMwiaqY2dnT3boAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJFzOQpJ9qS116Ks2QIBEIA738xx7KirbMtVflt0ujrTJVOFUINEL%2BXolatc8GupxH4S%2FNO15w%2BJrta8U3BkHat1JrGVNWEaNveMCu8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEWwuqi6vQRtCuQqAqqtOZzAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjOZ4rxJfPfV7U0owAgEQgDsrzl8WHLn3cGHAMtW0wPQqnIypOAbjtwDL1glWvQH4VrUXTQ%2BjI%2FaxCZtLM462%2BdEbMgwsdlG1pv4TNAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASqMCXEG7Pg%2FDfThEb0IM04AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwxl9xp23yMX5XzQ4cCARCAO4dQ3qREKF7TVTTZmmNVoBjON35Ds1J5KrLECNVJolV30TPt4pZI0Y7IEbCgV7QWvYfm%2BU%2FblFOsEslCAgAAAAAMAAAQAAAAAAAAAAAAAAAAABkriakvGkw3z0pKUmkQq9D%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKDoiQpQWtI0Z4ri0%2FswcJh%2Fb0D7KAQV%2FAlX74T9QG9V8PjfIvtqJT9i5rOQqd5XndCphEG6MBsr8X2UUaVFjpvWzI%3D&product=jira&product=confluence)

The public sharing page was generated and opened successfully on 22 December 2026. A fresh independent tenant installation is not yet verified. Install as an authorized site admin, then connect Confluence on the same site. Open Jira Apps > ShipProof. Follow steps 3–9 below to create a judge-controlled release and use its actual IDs; PAY 2.4.0 is not preseeded by ShipProof. Teamwork Graph is optional; the real demo site returned unavailable and displayed the fallback. No successful Graph claim is made.

## Source development setup (not required for judges)
1. Provision Atlassian development site with Jira, Confluence and Rovo availability. Use the official Forge CLI login locally (do not send secrets in chat).
2. Run README setup, register the application exactly once, run forge lint and deploy/install development. Connect Confluence optional app in the same tenant. Grant graph scopes in administration.
3. Create a test Jira project/version, at least two Done issues assigned to that fixVersion, a linked unresolved issue outside the release, and distinct current Confluence requirement and decision pages, and a Done engineering verification issue assigned to the version. These are judge-controlled test data, not built-in production mocks.
4. Open Apps > ShipProof. Enter project key, version ID (from Jira version REST response), both page IDs, the previously reviewed revision numbers, and the verification issue key. Confirm HOLD and actual affected items.
5. Resolve the linked issue using Jira and leave the release issues Done. Change the requirement page and confirm HOLD with the previous revision; review the new requirement, update the decision page and verification work, then enter the newly reviewed revisions and reassess (search indexing may lag), and confirm REVIEW_READY if all gates pass. This does not verify deployment readiness beyond the selected evidence.
6. Export receipt; import through Verify receipt, then change a summary in a copy and verify mismatch. Run npm run verify -- receipt.json as independent CLI check.
7. Disconnect/deny Confluence access; confirmation must never pass decision evidence gate. Check inaccessible Jira/version fails with no verdict. Verify changed revisions, older decision relative to requirement, a decision older than 14 days, and missing/out-of-scope verification evidence all hold. Timestamp and Jira ticket status are not actual test execution or approval proof. Test empty release and >200 work items.
8. In Rovo, find ShipProof Release Guardian; supply scope IDs, reviewed revision numbers and verification issue key, ask for blockers. In Rovo Studio add exposed ShipProof tools, invoke each; check permission filtering. Connect a supported MCP client through Atlassian MCP discovery if enabled. Do not claim successful bonus demonstration until tested.
9. Open Teamwork Graph panel, click Load my work (assigned or updated in the last 30 days). Compare first page to query builder/current user. Empty can mean missing graph grants; no readiness verdict depends on graph.
10. After development acceptance: forge deploy -e production. In Developer Console > Distribution, enable sharing for the app, select Jira as required, and copy generated installation link. Test fresh installation on an independent authorized site with Confluence optional connection.
11. If preparing Marketplace, consider multi-app paid listing constraint; do not enable billing or publish without owner approval. Review https://developer.atlassian.com/platform/marketplace/listing-forge-apps/ .
12. Keep test installation available through judging period. Record public YouTube demo under five minutes, complete Devpost before 23 Dec 2026 01:30 IST.

## Required evidence before submission
- [x] Forge registration ID, lint, deployment and Jira installation logs (runs 50993449448, 50994180746, 50994530999, 50994607111)
- [ ] Judge-accessible installation link verified on clean tenant (sharing link generated and landing page confirmed)
- [ ] Real Jira + Confluence demonstration and permission denial
- [ ] Rovo / MCP / TWG successful invocations (claim only confirmed bonuses)
- [ ] Public video URL
- [ ] Marketplace listing or review ticket if pursuing Marketplace bonus

## Local browser smoke (not live Forge)
The test-only Vite configuration aliases the Forge bridge to synthetic responses. The production Vite configuration never imports this fixture. Run in separate terminals:

```sh
npm run dev -- --config tests/browser/vite.browser.config.ts
python -m pip install playwright
python -m playwright install chromium
python tests/browser/smoke.py
```

Set `CHROMIUM_PATH` to a compatible locally installed Chromium executable if needed. The browser smoke verifies the UI contract only; do not record its synthetic data as live Atlassian evidence.
