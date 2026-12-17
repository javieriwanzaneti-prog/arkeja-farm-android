#!/usr/bin/env bash
set -euo pipefail

ANDROID_DIR="android"
APP_DIR="$ANDROID_DIR/app"
PLUGIN_SOURCE="native/google-auth/ArkejaGoogleAuthPlugin.java"
MAIN_ACTIVITY="$(find "$APP_DIR/src/main/java" -name MainActivity.java -print -quit)"
GRADLE_FILE="$APP_DIR/build.gradle"

test -s "$PLUGIN_SOURCE" || { echo "::error::Sumber plugin Google Auth tidak ditemukan."; exit 1; }
test -s "$MAIN_ACTIVITY" || { echo "::error::MainActivity.java hasil Capacitor tidak ditemukan."; exit 1; }
test -s "$GRADLE_FILE" || { echo "::error::app/build.gradle tidak ditemukan."; exit 1; }

MAIN_DIR="$(dirname "$MAIN_ACTIVITY")"
PLUGIN_DIR="$MAIN_DIR/plugins"
mkdir -p "$PLUGIN_DIR"
cp "$PLUGIN_SOURCE" "$PLUGIN_DIR/ArkejaGoogleAuthPlugin.java"

python3 - "$MAIN_ACTIVITY" "$GRADLE_FILE" <<'PY'
from pathlib import Path
import re
import sys

activity_path = Path(sys.argv[1])
gradle_path = Path(sys.argv[2])
activity = activity_path.read_text()
gradle = gradle_path.read_text()

package_match = re.search(r"(?m)^package\s+([\w.]+)\s*;", activity)
if not package_match:
    raise SystemExit("Package MainActivity.java tidak dapat ditentukan.")
package_name = package_match.group(1)
expected_package = "id.arkeja.farm"
if package_name != expected_package:
    raise SystemExit(f"Package aplikasi tidak sesuai: {package_name}")

plugin_import = "import id.arkeja.farm.plugins.ArkejaGoogleAuthPlugin;"
if plugin_import not in activity:
    activity = activity.replace(
        package_match.group(0),
        package_match.group(0) + "\n\n" + plugin_import,
        1
    )

if "registerPlugin(ArkejaGoogleAuthPlugin.class)" not in activity:
    class_match = re.search(r"(public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{)", activity)
    if not class_match:
        raise SystemExit("Deklarasi MainActivity extends BridgeActivity tidak ditemukan.")
    registration = """
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(ArkejaGoogleAuthPlugin.class);
        super.onCreate(savedInstanceState);
    }
"""
    activity = activity[:class_match.end()] + registration + activity[class_match.end():]

activity_path.write_text(activity)

dependencies = [
    '    implementation "androidx.credentials:credentials:1.6.0"',
    '    implementation "androidx.credentials:credentials-play-services-auth:1.6.0"',
    '    implementation "com.google.android.libraries.identity.googleid:googleid:1.2.1"',
    '    implementation platform("com.google.firebase:firebase-bom:34.1.0")',
    '    implementation "com.google.firebase:firebase-auth"',
    '    implementation "com.google.firebase:firebase-firestore"',
]
missing = [line for line in dependencies if line not in gradle]
if missing:
    block = re.search(r"(?m)^dependencies\s*\{", gradle)
    if not block:
        raise SystemExit("Blok dependencies tidak ditemukan pada app/build.gradle.")
    insertion = "\n" + "\n".join(missing) + "\n"
    gradle = gradle[:block.end()] + insertion + gradle[block.end():]
    gradle_path.write_text(gradle)

print("Google Auth native plugin terpasang dan terdaftar.")
print("Credential Manager dependencies terpasang.")
PY
