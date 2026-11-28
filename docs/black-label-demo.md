# Black Label Demo — isolated review environment

Status: development only. Do not merge or submit until the new environment and native build pass acceptance tests.

## Environment ownership — owner decision, 2026-11-28
Black Label Demo is part of the BLB Dashboard / Black Label command-center ecosystem, NOT BLB Modules. BLB Modules is reserved for independent applications or experiments unrelated to the command center. Demo belongs in the same Supabase organization as BLB Dashboard but must have its own physically isolated project, authentication, storage, and credentials.

**DEMO / TEST DATA ONLY — NEVER PRODUCTION.** Every demo-facing screen, environment inventory entry, seed script, migration, README and developer instruction must clearly identify this classification. Use a visible persistent demo banner, explicit DEMO or TEST environment naming, and synthetic records only. Never infer real business activity, revenue, employee attendance, client balances, or inventory from demo records. Never import live data into demo or synchronize demo records back to production. Do not route real messages, transactions, calendar updates, payroll, or notifications from demo. All database changes and migrations must verify their target project before execution. Treat demo project IDs as a separate allowlist, and do not enable demo mode until its exact project ref is verified.

## Isolation contract
- Provision a new Supabase project named Black Label Demo, not a branch of or a copy of production data.
- Configure only its HTTPS endpoint and publishable key in EXPO_PUBLIC_REVIEW_SUPABASE_URL and EXPO_PUBLIC_REVIEW_SUPABASE_PUBLISHABLE_KEY.
- No service-role key, live data, payment integration, real recipients, Google sync, SMS/email provider, cron jobs or push-device registration.
- Create appreview@blacklabel1.com via the demo project's Auth admin UI, disable open signup, use a unique password stored outside source control. The account must not be created in live Auth.
- Use a separate demo dataset per authorized user. Never copy production rows. Use reserved example.test addresses and fictional 555-01xx numbers.
- The native app routes review sign-in through a separate Supabase client, with a visible DEMO WORKSPACE banner. Production POS links and actual push registration are blocked in demo mode.

## Required backend compatibility
Implement and verify the app's existing versioned RPC contracts rather than mocking a different UI. Begin with mobile_bootstrap, mobile_employee_calendar, mobile_employee_work, mobile_employee_inbox_v2, mobile_employee_inbox_thread, connect_my_apps, connect_my_direct_threads, connect_messageable_employees, connect_my_groups, connect_my_direct_messages, connect_group_messages, connect_send_direct_message, connect_send_group_message, mobile_respond_to_invitation, mobile_respond_to_gig_offer, mobile_clock_action, notification_preferences and the profile/file storage APIs. Any unsupported operation must fail safely and be clearly described to review. No real external delivery.

## Acceptance before App Store
1. Verify environment identity and that the reviewer token is rejected by production Auth and API.
2. Verify login, all visible tabs, seeded messages, sample calendar, tasks, gig responses, clock actions and sign-out.
3. Verify anonymous access is denied; cross-user access is denied; reviewer never reaches live URLs or credentials. Test sign-in and sign-out switching, stale sessions and app restarts.
4. Confirm no real payments, calls, SMS, email, push or payroll effects.
5. Run npm run check and native TestFlight test. Build and submit the updated iOS binary with the review backend configured. Keep Build 3 unsent until replacement is verified.
6. Supply the demo account through App Store Connect review fields; explain that data are fictional and external delivery is simulated. Keep the demo backend available for the full review period.
