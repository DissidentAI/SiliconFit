#!/usr/bin/env bash
set -euo pipefail
version=$(node -p "require('./package.json').version")
arch=$(uname -m)
case "$arch" in
  x86_64) debarch=amd64; sha=617aa77314d57c8b8e4fae9c3f0b35af7b30d5529cb69e98f64f92510ed98a46 ;;
  aarch64) debarch=arm64; sha=9a72a744d221576c9347ec074243acc5c3c7568896b12714e0e82e9f0bf47900 ;;
  *) exit 2 ;;
esac
out=build/release
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
root="$tmp/package"
mkdir -p "$out" "$root/usr/bin" "$root/usr/share/doc/siliconfit" "$root/usr/share/applications" "$root/usr/share/icons/hicolor/scalable/apps"
install -m 755 build/siliconfit "$root/usr/bin/siliconfit"
install -m 644 LICENSE public/THIRD_PARTY.txt build/NODE-LICENSE.txt "$root/usr/share/doc/siliconfit/"
install -m 644 public/mark.svg "$root/usr/share/icons/hicolor/scalable/apps/siliconfit.svg"
cat >"$root/usr/share/applications/siliconfit.desktop" <<'ENTRY'
[Desktop Entry]
Type=Application
Name=SiliconFit
Exec=siliconfit desktop
Icon=siliconfit
Terminal=true
Categories=Utility;Science;
ENTRY
mkdir -p "$root/DEBIAN"
cat >"$root/DEBIAN/control" <<CONTROL
Package: siliconfit
Version: ${version/-/\~}
Section: utils
Priority: optional
Architecture: $debarch
Maintainer: SiliconFit contributors <siliconfit@users.noreply.github.com>
Depends: libc6 (>= 2.28), libstdc++6
Recommends: xdg-utils
Description: Offline hardware-aware AI model recommendations and benchmark launcher
CONTROL
chmod -R a+rX "$root"
dpkg-deb --root-owner-group -Zgzip -z6 --build "$root" "$out/SiliconFit-linux-$debarch.deb"
mv "$root/DEBIAN" "$tmp/metadata"
ln -s usr/bin/siliconfit "$root/AppRun"
ln -s usr/share/applications/siliconfit.desktop "$root/siliconfit.desktop"
ln -s usr/share/icons/hicolor/scalable/apps/siliconfit.svg "$root/siliconfit.svg"
# Pin the runtime separately and fail closed if the upstream continuous build moved.
curl -fsSL --proto '=https' --proto-redir '=https' "https://github.com/AppImage/type2-runtime/releases/download/continuous/runtime-$arch" -o "$tmp/runtime"
echo "$sha  $tmp/runtime" | sha256sum -c
mksquashfs "$root" "$tmp/app.fs" -all-root -noappend -quiet -no-progress -processors 2
app="$out/SiliconFit-linux-$debarch.AppImage"
cat "$tmp/runtime" "$tmp/app.fs" > "$app"
chmod 755 "$app"
"$app" --appimage-extract-and-run --version
"$root/usr/bin/siliconfit" simulate --json > /dev/null
