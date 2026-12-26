#!/bin/zsh
# Builds the signed iPad app for the App Store on a Mac with Xcode (docs/ios.md, path C).
#
#   IOS_TEAM_ID=XXXXXXXXXX zsh scripts/ios-release.sh
#
# Before it: npm ci && npm run build && npx cap sync ios
# Output: build/ios/App.ipa
#
# Signing is manual: the Mac's keychain holds the team's "Apple Distribution" certificate and an
# App Store provisioning profile for app.ramblehollow is installed (docs/ios.md says how to make
# one). Over ssh, unlock the login keychain in the same session first.
#
#   IOS_TEAM_ID        the Apple team id (required)
#   IOS_PROFILE_NAME   the profile's name (default "Ramble Hollow App Store")
#   IOS_SIGN_IDENTITY  the certificate to sign with (default "Apple Distribution")
set -euo pipefail

: "${IOS_TEAM_ID:?set IOS_TEAM_ID to the Apple team id}"
export IOS_TEAM_ID
export IOS_PROFILE_NAME="${IOS_PROFILE_NAME:-Ramble Hollow App Store}"
export IOS_SIGN_IDENTITY="${IOS_SIGN_IDENTITY:-Apple Distribution}"

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
out="$root/build/ios"
pbx="$root/ios/App/App.xcodeproj/project.pbxproj"

if [[ ! -f ios/App/App/public/index.html ]]; then
  echo "No web files in ios/App/App/public. Run: npm ci && npm run build && npx cap sync ios" >&2
  exit 1
fi

# The app plays single clips; the web install's voice packs are a second copy nothing in it reads.
node scripts/store-web.mjs ios/App/App/public

mkdir -p "$out"
rm -rf "$out/App.xcarchive" "$out/App.ipa"

# The project in git signs automatically with no team. Switch the app target to manual signing for
# this build only, then put the file back. These settings cannot go on the xcodebuild command line:
# there they would also apply to the Swift packages, which take no provisioning profile.
cp "$pbx" "$out/project.pbxproj.orig"
trap 'cp "$out/project.pbxproj.orig" "$pbx"' EXIT
perl -0pi -e 's/CODE_SIGN_STYLE = Automatic;/CODE_SIGN_STYLE = Manual;\n\t\t\t\t"CODE_SIGN_IDENTITY[sdk=iphoneos*]" = "$ENV{IOS_SIGN_IDENTITY}";\n\t\t\t\tDEVELOPMENT_TEAM = $ENV{IOS_TEAM_ID};\n\t\t\t\tPROVISIONING_PROFILE_SPECIFIER = "$ENV{IOS_PROFILE_NAME}";/g' "$pbx"
if ! grep -q 'CODE_SIGN_STYLE = Manual;' "$pbx"; then
  echo "Could not switch the project to manual signing: 'CODE_SIGN_STYLE = Automatic;' not found." >&2
  exit 1
fi

cat > "$out/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>method</key>
	<string>app-store-connect</string>
	<key>destination</key>
	<string>export</string>
	<key>teamID</key>
	<string>${IOS_TEAM_ID}</string>
	<key>signingStyle</key>
	<string>manual</string>
	<key>signingCertificate</key>
	<string>${IOS_SIGN_IDENTITY}</string>
	<key>provisioningProfiles</key>
	<dict>
		<key>app.ramblehollow</key>
		<string>${IOS_PROFILE_NAME}</string>
	</dict>
	<key>manageAppVersionAndBuildNumber</key>
	<false/>
	<key>uploadSymbols</key>
	<true/>
</dict>
</plist>
PLIST

xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$out/App.xcarchive" \
  -derivedDataPath "$out/derived" archive
xcodebuild -exportArchive -archivePath "$out/App.xcarchive" \
  -exportOptionsPlist "$out/ExportOptions.plist" -exportPath "$out"

codesign --verify --deep --strict "$out/App.xcarchive/Products/Applications/App.app"
ls -l "$out/App.ipa"
echo "Signed build: $out/App.ipa"
echo "Upload: xcrun altool --upload-app -f $out/App.ipa -t ios --apiKey <key id> --apiIssuer <issuer id>"
