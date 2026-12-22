# ShipProof MAX — authenticated MCP bridge (0.2.0)

Separate post-Codegeist project. No Forge manifest, application, deployment or submission changes.

## Real interfaces and trust model

- AgentGit 1.3 native Git receipt endpoint: GET /api/git/repos/:owner/:repo/receipts, POST /api/git/repos/:owner/:repo/receipts/:id/verify. A repo:read key, explicit repository, independent SHA-256 pin of its Ed25519 SPKI DER public key and full 40-hex commit are required. Only existing signed push receipts are accepted, and the server must independently re-read its Git object. Search is limited to the newest 50 receipts exposed by AgentGit. Author fields are not authenticated agent identity and are not exported.
- GitDrive 7.0.1 uses its actual OCI Distribution registry: authenticated monolithic blob POST, manifest PUT, immutable manifest digest GET, blob GET, tag list. No invented write API, root password or browser cookie. The registry's OCI tokens are **instance-wide**; they are not per-repo scoped. Use a dedicated instance/trust boundary and separate pull/push credentials. A configured namespace limits this client, not other holders of the tokens.
- Full ShipProof v2 receipts contain issue summaries and page titles; they are never uploaded as plaintext. AES-256-GCM with fresh random 96-bit IV and namespace-bound AAD encrypts the authenticated bundle client-side. GitDrive sees ciphertext, blob sizes, opaque digest tag and timing. Use an independent key per vault; store it securely and back it up; loss makes old bundles unreadable. No automatic plaintext export.
- Strict original receipt schema, canonical digest, and all 11 gates are recomputed by the existing ShipProof module. Digest integrity is not Forge-origin authentication. Operator-supplied association between release and commit does not prove the commit implemented the requirements. The bridge records the association in GitDrive, not by manufacturing an AgentGit record. No signed release approval, semantic conflict proof, CI attestation or deployment authorization is claimed.
- Actual GitDrive content digest is checked at upload, readback and retrieval. GCM verifies the ciphertext. Bundle IDs are immutable OCI manifest digests; mutable tags are only discovery hints. Every write produces a new encrypted bundle; a network failure after upload has uncertain outcome, reconcile tags instead of automatic retry. OCI supports no garbage collection or deletion through the bridge.

## Install and run

Node 24, npm ci in repository root:
```sh
node --experimental-strip-types max/server.ts
```

Configure the MCP host's secret environment (do not put credentials in a checked-in mcp.json):

| Environment | Meaning |
|---|---|
| AGENTGIT_URL | Actual running HTTPS server, not static Pages |
| AGENTGIT_API_KEY | expiring/revocable repo:read key |
| AGENTGIT_REPOSITORY | exact owner/repo |
| AGENTGIT_KEY_SHA256 | SHA-256 of independently trusted repository public key, DER/SPKI |
| GITDRIVE_URL | Actual HTTPS GitDrive backend origin |
| GITDRIVE_OCI_REPOSITORY | dedicated lowercase OCI namespace, e.g. shipproof/max |
| GITDRIVE_OCI_PULL_TOKEN | registry read credential |
| GITDRIVE_OCI_PUSH_TOKEN | separate registry write credential; omit for read-only |
| SPMAX_VAULT_KEY | 64 lowercase hex characters from openssl rand -hex 32 |
| SPMAX_ENABLE_WRITES | absent by default; set 1 only with authorization |

Calculate the fingerprint from a repository public key obtained through an independently trusted operator channel:
```sh
openssl pkey -pubin -in agentgit-repository.pem -outform DER | openssl dgst -sha256
```
Do not blindly trust a key retrieved alongside an unverified receipt. HTTPS is mandatory except isolated loopback. Redirects disabled, fixed origins and resource paths, max response bytes and request timeout, no credentials in tool arguments or result messages.

## Tool contracts

| Tool | Arguments |
|---|---|
| agentgit_record_provenance | commitSha, optional receiptId; retrieves existing signed push |
| agentgit_get_provenance | commitSha, optional receiptId; same verified lookup |
| agentgit_link_decision | commitSha, optional receiptId, receipt (full original v2 object), confirm:true |
| gitdrive_store_bundle | receipt, confirm:true (no provenance) |
| gitdrive_get_bundle | bundleId (sha256: + 64 hex); summary only |
| gitdrive_list_bundles | {} (up to 100 tags, reports truncation; not chronological) |
| shipproof_verify_receipt | receipt |
| contextodian_bundle_status | bundleId; rechecks AgentGit live for linked bundles |

The prototype API accepting free-form identity, commit and verdict was unsafe. These are deliberate breaking changes to the old eight names; there is no fabricated record, unvalidated metadata, local JSON adapter, caller-chosen URL, or fake success fallback. Only the two write tools are hidden by default, and require confirm:true when enabled. The MCP client must solicit actual user confirmation; a boolean alone is not an identity or trusted approval mechanism.

## Tests

```sh
npm test
./node_modules/.bin/tsc --ignoreConfig --noEmit --target ES2022 --module ESNext --moduleResolution Bundler --strict --skipLibCheck --allowImportingTsExtensions --types node max/*.ts
GITDRIVE_SOURCE_DIR=/absolute/path/to/actual/GITDRIVE_checkout node --experimental-strip-types --test max/max.test.ts
```

GitDrive integration starts the real Python backend on loopback with a fresh temporary vault, generated separate credentials, and deliberately non-customer policy test input. Verifies denial, no writes without confirmation, invalid receipt rejection, encrypted upload/readback, wrong key rejection, wrong token rejection, and persistence across backend restart. This is a real service test, not a mocked HTTP route. AgentGit Ed25519 verification unit test uses a genuine generated keypair; it does **not** establish hosted AgentGit connectivity.

To run all eight tools across both production-protocol services, use an authorized **test** namespace and export AGENTGIT_COMMIT_SHA and SPMAX_RECEIPT_JSON (a genuine exported Forge v2 receipt), alongside the credentials above. The live test writes two encrypted bundles; no auto-cleanup. Run:
```sh
node --experimental-strip-types max/live.ts
```
The MAX branch Actions workflow runs ordinary checks and a real GitDrive integration job. For hosted tests, configure the listed secrets plus AGENTGIT_COMMIT_SHA and SPMAX_RECEIPT_JSON in repository Actions secrets, then set repository Actions variable SPMAX_RUN_HOSTED=1 and re-run the MAX branch push workflow (or push an authorized update). The hosted job is explicitly gated. GitHub secrets cap receipt JSON at 48 KB; larger receipts should be tested locally with protected environment. Do not enable hosted writes on a production vault. Only success of the hosted job establishes the full cross-service flow. No claim of deployed MAX integration until that happens.

## Recorded verification

Local: 60 original ShipProof tests and 4 MAX tests passed, including actual GitDrive 7.0.1 Python HTTP/SQLite service, no mock. Strict MAX TypeScript check passed. Hosted AgentGit and GitDrive end-to-end remains pending authorized configuration and a real existing push receipt; no available credentials in development shell. Codegeist main untouched.
