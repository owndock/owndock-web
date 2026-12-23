# API contract

`openapi.yaml` is a versioned snapshot of the OwnDock HTTP contract. The current snapshot is based on backend commit `5eaa059cf1a115ddb30561fd77a479d084e39ee7` plus the reviewed organization overview, bounded monitoring/log/trace/alert APIs, Agent telemetry, production object-storage, restore evidence and alert Webhook ownership-verification worktree changes; `manifest.json` records that state and its checksum.

The web build never reads a sibling backend checkout. Update this snapshot deliberately, review the schema diff, run `npm run api:generate`, and commit the resulting generated types together.
