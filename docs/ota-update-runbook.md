# Expo OTA Update Runbook

Last checked: 23 November 2026.

Related: [iOS development](ios-development-runbook.md) and
[Android development](android-development-runbook.md).

This guide describes publishing; creating this document does not authorize or
perform a build, submission, or OTA release. Production publication reaches real
users with a matching platform, channel and runtime.

## Current configuration

| Setting | Current value |
| --- | --- |
| App version | `1.1.2` |
| Runtime policy | `appVersion` (therefore `1.1.2`) |
| Production build | Channel `production`, EAS environment `production`, prod API |
| Preview build | Internal distribution, channel `preview`, environment `preview`, dev API |
| Update check | `ON_LOAD`, zero fallback wait, embedded update enabled |
| Build numbering | Remote EAS numbering; production `autoIncrement: true` |

Build-number increments do not increase the app version. Recheck these settings
in `app.json`, `app.config.js`, and `eas.json` before each release.

## What can go OTA?

Compatible JavaScript/TypeScript, styles, bundled translations (including new
JSON files), and supported assets can go OTA. The native modules used must
already exist in the installed build. New or changed native dependencies,
Expo/RN upgrades, native permissions, entitlements, config plugins, and native
configuration require a new build. Review the complete release diff against the
installed build, not only the last change. A matching runtime string alone does
not prove native compatibility. Backend changes require their own deployment.

OTA does not change the installed native version or satisfy a rejected App Store
binary submission. Follow store policies for OTA content.

## Existing 1.1.2 users versus a new 1.1.3 build

- To update installed `1.1.2` users, publish compatible code with runtime `1.1.2`.
  With the current policy, the OTA source must have app version `1.1.2`.
- Increasing the app version to `1.1.3` produces runtime `1.1.3`. Its OTA updates
  will not reach installed `1.1.2` builds.
- Maintain a separate release branch/worktree for an older runtime if needed.
  Do not temporarily downgrade the version on code with incompatible native changes.
- OTA updates do not require increasing the app version every time.
- Record the source commit, target runtime, platform, environment, channel,
  update-group ID and previous known-good group for every release.

## Pre-publication checks

1. Review Git status and the full changes being bundled. EAS Update packages the
   local source, including uncommitted changes; it is not limited to the last commit.
2. Verify native compatibility with the exact installed target build. Run the
   relevant automated checks and test on physical iOS and Android release builds.
3. Check account switching, onboarding, translated/RTL screens, gallery refresh,
   chat foreground/background behavior, notification taps and keyboard handling
   for this release. Automated checks do not replace device verification.
4. Confirm required backend changes are available on the selected API.
5. Confirm the EAS environment includes `EXPO_PUBLIC_APP_ENV=prod` for production
   and `EXPO_PUBLIC_APP_ENV=dev` for preview, plus other required public values.
   Build-profile `env` entries in `eas.json` are NOT inherited by `eas update`.
   `app.config.js` defaults to dev when this variable is absent. Do not assume
   selecting a production channel selects the production API.
6. Verify the selected channel's branch mapping and recent updates in the Expo
   dashboard. Save the previous working update group and runtime before publishing.

Never put secrets in `EXPO_PUBLIC_*` variables: these are bundled for clients.
Check environment settings without pasting secret values into logs or chat.

## Test OTA on the preview channel

Commands below use Git Bash on Windows:

```bash
cd /d/Tonikah-dev/apps/React-Native-APP
npx eas-cli update --channel preview --environment preview --platform all --message "Describe the tested changes"
```

This publishes to preview testers. Install a compatible standalone preview build
first. A Metro development session does not demonstrate production OTA behavior.
Confirm the preview environment values before running the command. Preview uses
dev API, so it does not verify production credentials or backend configuration.

Launch online, allow the update to download, then fully close and reopen the app.
With the current zero-wait startup configuration, the downloaded update normally
runs on a subsequent launch; do not promise immediate installation on every device.
Verify the expected behavior and, where diagnostics are available, update ID and
runtime. Also test an offline launch. Do not add native dependencies just for OTA
diagnostics without creating a new compatible build.

## Publish to existing production users

Only after the above checks and explicit release authorization:

```bash
cd /d/Tonikah-dev/apps/React-Native-APP
npx eas-cli update --channel production --environment production --platform all --message "Describe the approved changes"
```

Use `--platform ios` or `--platform android` instead when only that platform is
approved. `--platform all` targets both; verify both installed runtimes first.
For existing 1.1.2 installs, keep the compatible OTA release source at 1.1.2.
The production environment must supply the production API selection described
above. Record the emitted group ID and check the runtime/platform in Expo.

Do not blindly promote a dev-API preview bundle to production: its compiled
environment values remain dev values. Export/publish the reviewed source using
the production environment and validate on the intended production API.

## Verify and recover

- Test a matching installed production build through download and relaunch.
- Check startup, login, API host, key flows and new crash/error reports.
- If a regression occurs, identify a known-good group for the SAME runtime,
  platform and production environment. Use the Expo dashboard's republish/revert
  workflow, verifying the destination channel/branch and scope before confirming.
- Republishing is another user-facing release and requires authorization. It
  cannot undo server/database changes and reaches devices through update checks.
- If there is no suitable prior OTA, assess rollback to the embedded build using
  Expo's supported rollback workflow. Never substitute an incompatible runtime.

## Preview, TestFlight and Apple's version rejection

The current `preview` profile has `distribution: internal`: its iOS IPA is Ad Hoc
for registered devices, NOT TestFlight. This can test standalone 1.1.2 behavior
without submitting another 1.1.2 binary to Apple.

TestFlight requires `distribution: store`. The production profile supports that.
Apple rejected version 1.1.2 build 11 because the 1.1.2 release train is closed;
renaming the build profile to preview does not bypass that. Use a higher app
version such as 1.1.3 and a new build number for the next store/TestFlight build.

After an authorized version change to 1.1.3:

```bash
npx eas-cli build --platform ios --profile production
npx eas-cli submit --platform ios --profile production --id YOUR_IOS_BUILD_ID
```

Replace the placeholder with the new EAS build UUID, not an Apple app ID.
Submission to TestFlight does not itself publish an App Store release. A tested
production build can later be selected for store review.

TestFlight production builds share the production OTA channel with store users
of the same runtime. They are not an isolated OTA testing audience. For isolated
TestFlight testing, plan a separate store-distribution profile/channel; that
profile is NOT configured by this document. It still needs an Apple-accepted
version. A new 1.1.3 TestFlight build does not prove compatibility with old 1.1.2
native binaries; test the older runtime separately before publishing to it.

## Official references

- [Expo OTA deployment](https://docs.expo.dev/eas-update/deployment/)
- [Runtime compatibility](https://docs.expo.dev/eas-update/runtime-versions/)
- [Build and Update environment differences](https://docs.expo.dev/build/updates/)
- [App version management](https://docs.expo.dev/build-reference/app-versions/)
- [TestFlight distribution](https://docs.expo.dev/submit/testflight/)
- [Internal distribution](https://docs.expo.dev/build/internal-distribution/)
