# Build SaudaMart for iOS

Use the Expo/React Native app under `frontend/mobile`. It contains signup, recovery, schemes, savings ledger and private inventory. Use the web client for the Business desk, supplier uploads, research and Pro. Native iOS compilation requires macOS and Xcode, either on a Mac you control, a remote/cloud Mac, or an Expo EAS build worker. Windows can request an EAS cloud build and manage TestFlight/App Store Connect in a browser. Windows does not run the iOS Simulator or Xcode.

## 1. Prepare macOS, project and signing

1. Install Node 24 and **Xcode 26.2+** on a compatible macOS release for Expo SDK 55. Open Xcode once to accept its license/install components. Download an iOS Simulator runtime in Xcode settings. Confirm the developer tools path and Xcode version. Use your installed app path if Xcode has a different name. Install CocoaPods if `pod` is unavailable and Expo does not install it automatically. Homebrew users can use `brew install cocoapods`. Match Apple upload requirements at submission time. [Expo SDK 55](https://docs.expo.dev/versions/v55.0.0/) · [Apple build uploads](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/)

   ```bash
   sudo xcode-select --switch /Applications/Xcode.app/Contents/Developer
   xcodebuild -version
   pod --version
   ```

2. At the repository root run `npm ci`. Configure `frontend/mobile/.env` with `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Prefer a hosted staging HTTPS project for simulator and device testing. On a Mac simulator local services may use `127.0.0.1`; on a physical iPhone use reachable HTTPS. Release builds need production values. No native FastAPI base URL is used. Recovery uses a code, and confirmation opens the Supabase Auth web redirect.
3. Verify that you control the bundle identifier `com.saudamart.app` in `frontend/mobile/app.json` before provisioning. If Apple says the identifier is taken, choose one in your organization before creating the App Store Connect record. Add your Apple ID in Xcode and choose your team in the generated project's **Signing & Capabilities**. Use the Apple Developer Program team for distribution. Register an App ID and any development/ad hoc device UDIDs as required. Keep certificates and profiles out of Git.

## 2. Run on a simulator or iPhone (Mac)

1. From the app directory generate and run locally. Expo creates `ios/` from the existing config if needed, installs pods and starts Metro. For a particular simulator or a registered iPhone choose it via `--device`. To develop on a device, connect, trust the Mac, enable Developer Mode when prompted and let Xcode configure the signing team.

   ```bash
   cd frontend/mobile
   npx expo run:ios
   # Optional interactive device selection
   npx expo run:ios --device
   ```

2. To open the generated project, run `open ios/*.xcworkspace` from the app directory. If CocoaPods failed, run `(cd ios && pod install)` and open the workspace after it succeeds. To regenerate native files after config/plugin changes, use `npx expo prebuild --platform ios` from the app directory. Save or commit intentional native changes before using `--clean`, which recreates generated projects.
3. Run the mobile tests from the [Android guide](ANDROID_BUILD_GUIDE.md#1-install-and-run-locally-windows) on simulator and physical hardware. Check SecureStore sign-in persistence, app resume, recovery, invitations and sign-out. The native app ships no push configuration, camera/upload flow or offline record sync.

| Build | What it is used for |
| --- | --- |
| Simulator | A simulator-targeted build that runs on macOS using an iOS Simulator, without phone provisioning. |
| Development | A locally signed/debug build for testing on a registered iPhone. Metro serves JS in the typical debug setup. |
| TestFlight | An App Store Connect distribution build installed by invited internal or external testers. External testing can require beta review. |
| App Store | A distribution build chosen for a public App Store version after review. An eligible TestFlight build can be selected for release. |

## 3. Create a signed archive on a Mac

1. Use a clean release checkout with production mobile variables. Generate iOS files with `npx expo prebuild --platform ios` in `frontend/mobile` and open `ios/*.xcworkspace`. In Xcode confirm the team, bundle ID, marketing version and unique build number. Select the SaudaMart scheme and a generic physical iOS destination, then **Product → Archive**. Expect an archive in Organizer.
2. In Organizer select **Distribute App**. Choose App Store Connect to upload for TestFlight/review, or a permitted export method for a locally saved signed IPA. For ad hoc export ensure the provisioning profile covers the target devices. Check production settings by installing through the intended distribution channel. A simulator artifact cannot be installed on an iPhone.

## 4. Use EAS from Windows or macOS

1. Initialize the EAS project and profiles in `frontend/mobile` using the [Android guide](ANDROID_BUILD_GUIDE.md#2-make-signed-apk-and-aab-with-expo-eas-windows-linux-or-macos). Use Expo account access, an Apple Developer Program membership and an App Store Connect app matching the bundle identifier. Put the public Supabase variables in the corresponding EAS environments. Use `npx` on macOS or `npx.cmd` in Windows PowerShell.
2. Run the build you need from the app directory. The `simulator` artifact needs a Mac to run. `iosInternal` uses ad hoc signing for registered devices. For App Store/TestFlight use `production`. Let EAS manage signing credentials if authorized by the Apple team or supply that team's existing credentials.

   ```powershell
   npx.cmd --yes eas-cli@latest build --platform ios --profile simulator
   npx.cmd --yes eas-cli@latest build --platform ios --profile iosInternal
   npx.cmd --yes eas-cli@latest build --platform ios --profile production
   npx.cmd --yes eas-cli@latest submit --platform ios
   ```

   When submit prompts, select the intended production build and App Store Connect app. Expect a successful delivery and then a build processed by Apple. Complete export compliance if requested. [Expo app store submission](https://docs.expo.dev/deploy/submit-to-app-stores/)
3. In App Store Connect open TestFlight, create a test group, attach the processed build and invite testers. For App Store release, prepare the privacy disclosures, policy URL, screenshots, metadata, age rating, review login/instructions and supported devices. Select the tested build, submit for review and choose the release timing.
4. The shipped native app supports signup and currently lacks account deletion. Implement in-app deletion before store submission. Verify the latest guidelines, certificates and provisioning with your Apple team. [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
