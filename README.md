# CifraMaster

## Android debug signing

Debug builds use the Android debug keystore at `~/.android/debug.keystore` (on
Windows, `%USERPROFILE%\.android\debug.keystore`). Android creates this file
automatically if it does not exist, but a newly created keystore has a
different SHA-1. Keep this keystore to avoid changing the SHA-1 registered
with Google on future builds.

The GitHub Actions debug APK workflow runs on a fresh machine each time. To
make its SHA-1 stable, create a debug keystore once if you do not already have
one, then add its Base64-encoded contents as the repository Actions secret
`CIFRAMASTER_DEBUG_KEYSTORE_BASE64` and its SHA-1 as the Actions variable
`CIFRAMASTER_DEBUG_SHA1`. Do not commit the keystore to the repository.

On Linux or macOS, create a new key and check its SHA-1 with:

```sh
mkdir -p ~/.android
keytool -genkeypair -v -keystore ~/.android/debug.keystore -storepass android \
  -alias AndroidDebugKey -keypass android -keyalg RSA -keysize 2048 \
  -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
keytool -list -v -keystore ~/.android/debug.keystore -storepass android \
  -alias AndroidDebugKey
```

Register that SHA-1 with Google once. On Linux, encode the keystore with:

```sh
base64 -w 0 ~/.android/debug.keystore
```

On macOS, use `base64 < ~/.android/debug.keystore`. Copy the output into the
secret value and the fingerprint into the variable. Use the same keystore
locally and in CI. If a keystore is lost, its SHA-1 cannot be reconstructed;
Google OAuth configuration must be updated for a replacement SHA-1. You can
check the configured debug SHA-1 with `./gradlew signingReport` from the
`android` directory.
