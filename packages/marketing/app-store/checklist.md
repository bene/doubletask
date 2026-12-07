# Before submitting to the App Store

## Blocking

- [x] **Account deletion in the app.** App Review rejects apps that let people create an account but not delete it from within the app (guideline 5.1.1(v)). *Settings → Delete Account* in the iOS app and the web app deletes the account after asking for its password (`DELETE /api/me`). Before there's a buddy, it's in the pairing screen's *…* menu (iOS) or under it (web).
- [ ] **Privacy policy and support pages online.** App Store Connect needs both URLs. The listing uses `https://doubletask.app/privacy` and `https://doubletask.app/support`; the texts are in `privacy-policy.md` and `support.md`. Change the URLs in `listing.md` and `support.md` if they go elsewhere.
- [ ] **Placeholders filled in:** everything in `[brackets]` in `privacy-policy.md`, `support.md` and `listing.md` (contact email, who runs DoubleTask, hosting and email providers, review accounts).
- [ ] **Paid Apple Developer Program membership.** Personal (free) teams can't publish to the App Store or use push notifications.

## In Xcode

- [ ] *Signing & Capabilities* → *+ Capability* → *Push Notifications* on the `DoubleTask` target (left out so the project builds with a free team).
- [ ] The Release `DOUBLETASK_API_URL` build setting is the production server (now `https://doubletask.app`).
- [ ] Optional: add `INFOPLIST_KEY_ITSAppUsesNonExemptEncryption = NO` to the `DoubleTask` target. The app only uses HTTPS, which is exempt, and with this App Store Connect stops asking about export compliance for every build.
- [ ] *Product → Archive*, then *Distribute App → App Store Connect*.

## On the server

- [ ] `APNS_KEY`, `APNS_KEY_ID` and `APNS_TEAM_ID` set (an APNs key from *Certificates, Identifiers & Profiles → Keys*), so iPhones get push notifications.
- [ ] The server is deployed with account deletion (`DELETE /api/me`) before the build goes to review: the app's *Delete Account* needs it.
- [ ] The review account and its buddy exist and have tasks (see *App Review Information* in `listing.md`). App Review may try *Delete Account* on it: set it up again before resubmitting.

## In App Store Connect

- [ ] New app: platform iOS, bundle ID `app.doubletask`, primary language English (U.S.), any SKU (e.g. `doubletask`).
- [ ] App Information, Pricing and Availability, App Privacy, and the version page filled in from `listing.md`.
- [ ] Screenshots: `assets/screenshots/iphone-6.9/` for *iPhone 6.9" Display*, `assets/screenshots/ipad-13/` for *iPad 13" Display*.
- [ ] The uploaded build selected on the version page, then *Add for Review*.

The app icon comes from the build (`packages/ios/DoubleTask/Assets.xcassets/AppIcon.appiconset`). A copy is in `assets/app-icon.png`.
