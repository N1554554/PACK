# PACK Apple in-app purchases

This is a staging change. Do not use the App Review build until the Apple catalog,
the Edge Function, test users, store odds, and iPhone purchase QA are ready.

## App Store Connect
Create these **consumables** for bundle `com.verrevalox.pack`. The StoreKit
sheet and PACK use Apple's localized price, never a hard-coded conversion.

| Product ID | Reference/display name | US price target (same as web) |
| --- | --- | --- |
| com.verrevalox.pack.gems100 | 100 Gems | $0.99 |
| com.verrevalox.pack.gems600 | 600 Gems | $4.99 |
| com.verrevalox.pack.gems1300 | 1,300 Gems | $9.99 |
| com.verrevalox.pack.gems3750 | 3,750 Gems | $24.99 |
| com.verrevalox.pack.gems8500 | 8,500 Gems | $49.99 |
| com.verrevalox.pack.gems20000 | 20,000 Gems | $99.99 |
| com.verrevalox.pack.eonablessing | Eona’s Blessing | $9.99 |

The Blessing gives 2,500 Gems and 30 days of instant construction, is
non-renewing, and requires a fresh purchase after the monthly purchase window.
Do not describe it as an auto-renewing subscription. Confirm the product type
and review wording in App Store Connect before activation.

Confirm the Paid Apps Agreement, required banking/tax details, localizations,
availability, review screenshots, Apple ID (numeric app identifier), and
first-purchase review submission with the app version. Do not start a real
purchase to test. Review pricing and asset rights before sending.

## Safe activation and verification
- Keep production disabled by default. Install the migration and deploy the
  authenticated `pack-apple-purchase` function only when staging is approved;
  use JWT verification. No Apple signing key is needed for this implementation.
- Set `PACK_APPLE_SANDBOX_USERS` only to disposable PACK test or separate reviewer
  account UUIDs. Sandbox credits update those test accounts' game saves.
  Never allowlist a live player. Use Apple's sandbox/TestFlight, not paid purchases.
- Set the numeric identifier in `PACK_APPLE_APP_ID`. After review and signed-device
  verification, opt in to live fulfillment with `PACK_APPLE_PRODUCTION=true`.
- Staging iOS branch: `pack/apple-iap-ios`; staging web branch: `pack/apple-iap-web`.
  The staging workflow fetches the matching web branch. The normal production
  workflow remains unchanged until both sets of changes are merged intentionally.
  Keep the exact fetched web SHA from the build log.
- In TestFlight: Network → Apple in-app purchases. Verify Apple prices, cancel,
  approve in sandbox, return while offline, recover unfinished delivery, relaunch
  and verify the same balance on web, verify a repeat purchase has no first bonus,
  open a different PACK account and confirm it cannot recover the prior account's
  purchases. Verify the Blessing actually completes construction and lasts 30 days.
- Audit pre-spend odds across all purchasable randomized packs and seasonal
  offers, not just Standard Packs, before activating IAP. Keep moderation, the
  physical review video, and the separate reviewer login on the release checklist.
- Refund follow-up: revoked transactions cannot be newly delivered. Post-delivery
  refunds need support reconciliation; this change does not automate refund
  notifications or remove Gems from an existing balance.
