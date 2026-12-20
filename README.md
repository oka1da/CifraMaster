# CifraMaster

## Android debug signing

Debug builds use the Android debug keystore at `~/.android/debug.keystore` (on
Windows, `%USERPROFILE%\.android\debug.keystore`). Android creates this file
automatically if it does not exist, but a newly created keystore has a
different SHA-1. Keep the existing keystore to preserve the SHA-1 registered
with Google.

The GitHub Actions debug APK workflow runs on a fresh machine each time. To
make its SHA-1 stable, add the Base64-encoded contents of the same
`debug.keystore` as the repository Actions secret
`CIFRAMASTER_DEBUG_KEYSTORE_BASE64`. The workflow verifies that its SHA-1 is
`FF:46:9A:DC:E6:5C:46:75:B7:49:83:8A:1A:8C:92:1C:42:2E:E8:05`. The fingerprint
alone is not enough to create the signing key; use the existing keystore that
matches it. Do not commit the keystore to the repository. On Linux, encode it
with:

```sh
base64 -w 0 ~/.android/debug.keystore
```

On macOS, use `base64 < ~/.android/debug.keystore`. Copy the output into the
secret value. To use the CI key for local builds too, place that same file at
the debug keystore path above. If the original keystore is lost, its SHA-1
cannot be reconstructed; Google OAuth configuration must then be updated for
the replacement SHA-1. You can check the configured debug SHA-1 with
`./gradlew signingReport` from the `android` directory.
