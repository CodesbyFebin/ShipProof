# ShipProof privacy notice

**Last updated: 22 December 2026.** ShipProof is a Forge application by CodesbyFebin for release review. It runs inside Atlassian and uses the current user's product permissions.

## Data processed
ShipProof reads the Jira project, release, work items and visible linked dependencies, selected Confluence pages (including revision metadata and a digest of page content), and, when requested and available, Teamwork Graph work for the current user. The application uses the account ID from the Forge context to scope that graph request. It does not send page contents or Jira summaries to external services, call an external LLM, or maintain a separate customer-data store. The Atlassian platform may process data and operational telemetry according to its own terms and privacy practices.

## Receipts and user choices
Evidence receipts may include confidential Jira titles, issue identifiers and page metadata. A user may download them to a destination they control; ShipProof does not automatically share or persist those downloads. Users should protect receipts and avoid posting them publicly. Rovo/MCP assessment outputs contain bounded evidence references, not Jira summaries or Confluence page bodies. Access is limited by the current user's authorized visibility.

## Questions
Contact the maintainer through [the ShipProof repository](https://github.com/CodesbyFebin/ShipProof). Do not put private data or secrets in public issues. See the [security and limitations](../SECURITY.md) for the detailed implementation boundaries.
