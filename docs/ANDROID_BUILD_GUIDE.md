# Build SaudaMart for Android

The repository already has a React Native/Expo app at `frontend/mobile`. It shares account, savings and inventory logic with the web app through `packages/core`. Use it for these native features. The Business desk, supplier uploads, research and Pro management are available in the responsive web client. Capacitor could package that web surface separately, but the repo has no Capacitor project or WebView Auth/file integration. A PWA would need install/offline assets that are absent. A .NET MAUI rewrite would duplicate working native code.

## 1. Install and run locally (Windows)

1. Install Node 24 and run `npm.cmd ci` in the repo root. Install Android Studio and a JDK 17 (for example Eclipse Temurin). In Studio's SDK Manager install Android SDK Platform 36, matching build tools, Platform-Tools and Android Emulator. In Device Manager create and start an API 36 emulator with a matching host architecture. When Gradle requests native toolchain packages, allow Android Studio or the SDK Manager to install them. This checkout requested NDK 27.1.12297006 and CMake 3.22.1. Enable hardware virtualization. Expo SDK 55 compiles and targets API 36. [Expo SDK 55](https://docs.expo.dev/versions/v55.0.0/) · [Expo environment setup](https://docs.expo.dev/get-started/set-up-your-environment/)
2. In PowerShell set paths using your actual JDK location and Studio's displayed SDK location. The SDK path below is the common Windows default. Expect Java 17 and a device whose status is `device`.

   ```powershell
   $env:JAVA_HOME = 'C:\Path\To\jdk-17'
   $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
   $env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\emulator;$env:Path"
   java -version
   adb devices
   ```

3. Copy `frontend/mobile/.env.example` to `frontend/mobile/.env` if missing. Fill the two `EXPO_PUBLIC_SUPABASE_*` entries. Use a hosted **staging HTTPS** Supabase URL for the most reliable device testing. For local Docker Supabase, use `http://10.0.2.2:54321` in the emulator or your PC's LAN IPv4 and the API gateway port on a phone. A physical phone must be on a reachable network. Local HTTP can be blocked by platform policy; use staging HTTPS for a standalone or release build. A Metro tunnel transports the dev bundle and does not expose your Supabase gateway. With variables unset, development builds can show a read-only sample ledger.
4. Run these commands from the root for Expo Go if the installed app supports SDK 55, then press **a** to open Android or scan the QR on the phone. For a USB device, enable Developer Options and USB debugging, trust the computer and confirm with `adb devices`.

   ```powershell
   npm.cmd run start -w @saudamart/mobile
   ```

   If Expo Go does not support the project SDK on your device, build a local debug app from the app directory. Expo generates the native folder on demand and starts Metro. If you need to open Android Studio, open the generated `frontend/mobile/android` project.

   ```powershell
   Set-Location frontend/mobile
   npx.cmd expo run:android
   # For a connected physical device or a specific emulator:
   npx.cmd expo run:android --device
   ```

5. On the device test account verification email, sign in, sign out, password reset code, invite/join, ledger and inventory. Check app resume and confirm sign-out removes account access. For release use production Supabase HTTPS in the two mobile variables and rebuild. The native app has no FastAPI URL variable. Supabase session data uses Expo SecureStore and password recovery uses a separate in-memory session. The configured `saudamart` scheme alone does not implement verified App Links or an Auth deep-link flow. Signup confirmation returns to the configured web URL. Camera, upload permissions, push notifications and offline sync are outside the current native feature set.

## 2. Make signed APK and AAB with Expo EAS (Windows, Linux or macOS)

1. Create an Expo account/project with access to builds and a Play Console developer account for store release. Confirm `android.package` is `com.saudamart.app` in `app.json`. Verify that you control this ID before first publication. If needed, change it in `app.json` before creating the store entry. From `frontend/mobile` on Windows:

   ```powershell
   npx.cmd --yes eas-cli@latest login
   npx.cmd --yes eas-cli@latest init
   npx.cmd --yes eas-cli@latest build:configure
   ```

   Choose the correct Expo organization and allow EAS to create/connect the project. Expect an EAS project ID and generated `eas.json` in the app directory. Retain root npm workspace files and shared source in the upload. Record the CLI version for reproducible subsequent builds. Use `npx` in Bash. [EAS monorepo setup](https://docs.expo.dev/build-reference/build-with-monorepos/)
2. Set the two public mobile values in Expo's **preview** environment for the staging project and **production** for the production project; configure them as plain build variables. Merge the following profiles into the generated `frontend/mobile/eas.json`; retain any CLI version constraint that EAS generated under `cli`. Production auto-increments remote build numbers. The iOS guide uses the two extra preview profiles.

   ```json
   {
     "cli": { "appVersionSource": "remote" },
     "build": {
       "preview": {
         "environment": "preview",
         "distribution": "internal",
         "android": { "buildType": "apk" }
       },
       "simulator": {
         "environment": "preview",
         "ios": { "simulator": true }
       },
       "iosInternal": {
         "environment": "preview",
         "distribution": "internal"
       },
       "production": {
         "environment": "production",
         "distribution": "store",
         "autoIncrement": true,
         "android": { "buildType": "app-bundle" }
       }
     }
   }
   ```

   [EAS environment variables](https://docs.expo.dev/eas/environment-variables/usage/)
3. In `frontend/mobile` build each format. Allow EAS to create the keystore or select your existing upload credentials if the package already exists. Keep an encrypted backup of the upload key and record ownership. Never commit it.

   ```powershell
   npx.cmd --yes eas-cli@latest build --platform android --profile preview
   npx.cmd --yes eas-cli@latest build --platform android --profile production
   ```

   Expect build links for an installable signed APK and an AAB. Download the APK for testing and use `adb install -r PATH_TO_DOWNLOADED_APK`. For the AAB use Play Console's internal testing track. A conflicting signature on a previously installed test app will block the APK update. [EAS Android APK documentation](https://docs.expo.dev/build-reference/apk/)

## 3. Optional local signing and Google Play

1. On Windows or another Android Studio host, use a clean release checkout with production mobile values and run `npx.cmd expo prebuild --platform android` from `frontend/mobile` to generate the native project. In Studio open `frontend/mobile/android`, sync Gradle, then select **Build → Generate Signed Bundle / APK**. Choose APK for a directly installed rehearsal or Android App Bundle for Play. Select the `app` module, release variant and your protected upload keystore. Use the output directory Studio shows. Android Studio must inherit the production build environment or use the correctly configured app `.env`. Recheck values by installing/testing the release APK. Keep local version codes increasing if you use local builds instead of EAS remote versioning.
2. Create a Play Console app with the confirmed package ID, enroll in Play App Signing, upload the AAB to Internal testing and add testers. Complete the listing, screenshots, privacy policy, Data safety, content rating, app access instructions/reviewer credentials and any account-specific testing requirements shown in Play Console. Check target SDK and signing requirements again before submitting.
3. The current app supports signup but has no user-facing account deletion flow. Implement account deletion and the external deletion request page before Play submission. Verify current store rules and the required test track for your account. [Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111) · [Play target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878)
