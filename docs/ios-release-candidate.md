# PACK iOS release candidate

This branch contains the Dec 13 Rebirth gameplay plus the staged Apple purchase bridge and client. The Codemagic workflows build this exact checkout; there is no floating cross-branch fetch. The web assembly logs a build manifest and rejects missing local dependencies.

This branch does not publish GitHub Pages, enable paid purchases, or submit to App Review. The Apple endpoint and schema must remain closed to production purchases until the signed candidate and real-device Sandbox tests pass. Only a disposable, allowlisted PACK account should be used for Sandbox fulfillment.

Device preflight: sign in and switch accounts; check text-field focus; open a Standard Pack and confirm the cost, reward and save persist after relaunch; deploy and complete a Quick Match; confirm Frozen Galaxy is absent; check in-app account deletion on a disposable account; buy and recover an Apple Sandbox transaction and verify that the web shows the same balance. Check moderation, paid-randomness reachability and the final reviewer notes before submission. Don't compare progression with the pre-Rebirth build's intentionally retired save format.
