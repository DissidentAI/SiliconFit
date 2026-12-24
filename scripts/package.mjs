import { mkdirSync, copyFileSync, chmodSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: 'inherit' })
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const out = 'build/release'
mkdirSync(out, { recursive: true })
const win = process.platform === 'win32'
const mac = process.platform === 'darwin'
const exe = 'build/siliconfit' + (win ? '.exe' : '')
const dir = dirname(process.execPath)
const nodeLicense = [
  join(dir, '../LICENSE'),
  join(dir, 'LICENSE'),
  join(dir, 'LICENSE.txt'),
  join(dir, '../LICENSE.txt'),
].find((p) => existsSync(p) && readFileSync(p, 'utf8').includes('Node.js'))
if (!nodeLicense) throw Error('Node distribution LICENSE missing')
copyFileSync(nodeLicense, 'build/NODE-LICENSE.txt')
run(process.execPath, '--build-sea', 'build/sea.json')
if (!win) chmodSync(exe, 0o755)
if (mac) run('codesign', '--force', '--sign', '-', exe)
run(exe, '--version')
JSON.parse(execFileSync(exe, ['scan', '--json'], { encoding: 'utf8' }))
if (win) copyFileSync(exe, out + '/SiliconFit-windows-' + process.arch + '.exe')
else if (mac) {
  const app = 'build/disk/SiliconFit.app/Contents'
  mkdirSync(app + '/MacOS', { recursive: true })
  copyFileSync(exe, app + '/MacOS/siliconfit')
  writeFileSync(
    app + '/Info.plist',
    `<?xml version="1.0" encoding="UTF-8"?>
 <plist version="1.0"><dict>
 <key>CFBundleExecutable</key><string>siliconfit</string>
 <key>CFBundleIdentifier</key><string>io.github.dissidentai.siliconfit</string>
 <key>CFBundleName</key><string>SiliconFit</string>
 <key>CFBundleShortVersionString</key><string>${version.split('-')[0]}</string>
 <key>CFBundlePackageType</key><string>APPL</string>
 <key>LSUIElement</key><true/>
 </dict></plist>`,
  )
  run('codesign', '--force', '--sign', '-', 'build/disk/SiliconFit.app')
  run('codesign', '--verify', 'build/disk/SiliconFit.app')
  run(
    'hdiutil',
    'create',
    '-volname',
    'SiliconFit',
    '-srcfolder',
    'build/disk',
    '-format',
    'UDZO',
    out + '/SiliconFit-macos-' + process.arch + '.dmg',
  )
} else run('bash', 'scripts/linux.sh')
