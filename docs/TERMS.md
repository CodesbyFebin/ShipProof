# ShipProof evaluation use and limitations

**Last updated: 22 December 2026.** ShipProof is a Codegeist evaluation application, not a deployment authorization system. It reads only data available to the current authorized user. Install it only on an Atlassian site you administer or are authorized to use, and follow your organization's data-handling policies.

HOLD and REVIEW READY reflect deterministic policy over a bounded visible evidence snapshot. A release manager must review actual test results, approvals and operational controls separately. A receipt digest detects edits when compared with the original digest; it does not authenticate its source, sign a decision or certify release safety. Features relying on optional Atlassian capabilities may be unavailable on some sites.

The application sends no customer content to a separate service. Users are responsible for keeping exported receipts private and not disclosing confidential Jira or Confluence data. See the [privacy notice](PRIVACY.md) and [security limitations](../SECURITY.md).

For evaluation support, use the [ShipProof repository](https://github.com/CodesbyFebin/ShipProof). Do not post secrets or private receipts publicly. This notice describes current usage and limitations; it does not claim Marketplace approval, uptime, professional compliance certification or a service-level agreement.
