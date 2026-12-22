# Post-audit corrections (22 December 2026)

- `release-blockers` is no longer an alias of `assess-release`. It returns the failed gates, the
  active issues and the blockers behind them, and omits version name, page evidence and the
  verification block. Three action names now describe three answers.
- The dashboard derives the gate count from `result.gates.length` instead of the string
  "eleven" in three places, so the copy cannot drift from the policy.
- `scope-consistency` documents what it actually does: during live collection it is true by
  construction, and it exists to catch a re-verified receipt whose embedded scope was altered
  and re-digested. Gate ids, gate count and receipt format are unchanged.
- The Rovo agent prompt states that the tools return the receipt digest and that the full
  receipt JSON comes from the dashboard export.
- No new dependency, no schema change, no change to gate outcomes for valid evidence.

# Minimal release dashboard hardening (22 December 2026)
Base: CodesbyFebin/ShipProof commit `9393f9fb271886576e1575731b1bc405c6d98a03`.

- Existing five gates and receipt format remain unchanged.
- Extracted a testable evidence collector; production calls still use Forge `api.asUser()` with fixed routes and bounded pagination. Version ID and project are both checked. Missing permission and malformed responses never produce a false READY result.
- Release Guardian projects declared inputs before strict validation, ignoring platform-added context and unknown metadata. It returns five gates, active issue references, a bounded blocker list with total count and selected page ID/version; the dashboard exports the complete bounded receipt.
- Dashboard provides real-release inputs, explicit HOLD/REVIEW READY, source references, blocker navigation, filter, downloadable receipt, independent local verification, responsive layout, and explicit empty/loading/error states. Changing the input clears the old verdict.
- No persistent storage, external service, second Rovo agent, approval policy, git adapter, or new dependency added. Existing optional Graph and MCP modules retained; live qualification required.
- Thirteen new automated API contract and action boundary tests. The browser harness is deliberately test-only; production Vite configuration never aliases or imports the fixture.

Ownership: Built from the entrant's existing project; no source was copied from the other portfolio repositories. AI-assisted changes require human review before submission.
