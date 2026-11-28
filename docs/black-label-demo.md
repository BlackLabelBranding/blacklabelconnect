# Black Label Demo — DEMO / TEST DATA ONLY — NEVER PRODUCTION

**Owner decision (2026-11-28):** Black Label Demo is part of the BLB Dashboard command-center ecosystem, NOT BLB Modules. To avoid a separate $10/month project, use a private schema named `black_label_demo` in the existing BLB Dashboard project. This supersedes the earlier separate-project plan and its draft client configuration. Do NOT enable the prior EXPO_PUBLIC_REVIEW_SUPABASE_* settings or merge the old review backend routing as-is.

## Database foundation
Applied migrations in the BLBDashboard repository:
- 20261128204516_black_label_demo_private_schema.sql
- 20261128204605_black_label_demo_server_only_api.sql

All demo tables have RLS and no ordinary authenticated or anonymous grants. Every table is labeled DEMO / TEST DATA ONLY. The initial sample records are fictional; no production rows are copied. Reviewer access is disabled by default, and no reviewer credentials have been activated.

## Security boundary
- Never create the Apple reviewer as an ordinary production Auth user. The existing production policies include broad authenticated access.
- Use a narrowly scoped gateway with separate opaque, expiring demo session tokens; no production Auth JWT or service-role credential is ever returned to a client.
- The gateway may call only the two specific server-only demo RPCs, with fixed action names and validated payloads. Never forward arbitrary queries, table names, or user-provided RPC names.
- Per-session mutations only. Do not send real email, SMS, push, payments, payroll, calendar sync, or make real bookings. Use fictional example.test addresses.
- The visible DEMO WORKSPACE banner is mandatory. All developers, analytics and automation must treat these records as sample data only.
- The current draft app code was written for the abandoned separate-project design and must be revised to use this gateway, not normal Supabase Auth. Reuse production UI wherever feasible, with explicit demo limitations disclosed to App Review.

## Release gates
1. Keep reviewer access off until credential setup, invalid-password, expiry, session isolation, reset, revoke, abuse controls and production API rejection tests pass.
2. Verify end-to-end login and all advertised workflows (messages, calendar, assignments, preferences and time clock); explain simulated external effects.
3. Run security advisor review, source checks and a native TestFlight test. Keep Build 3 unsent until replacement is verified.
4. Supply only the isolated demo account through App Store Connect; keep the environment available for review.

No extra Supabase project is needed. Normal usage charges still apply.
