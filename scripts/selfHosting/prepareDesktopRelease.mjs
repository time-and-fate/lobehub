import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const output = path.resolve(process.argv[2] || 'desktop-release');
const desktop = path.join(root, 'apps/desktop');
const version = process.env.DESKTOP_VERSION;
const tag = process.env.DESKTOP_RELEASE_TAG;
const repository = process.env.GITHUB_REPOSITORY;
if (!version || !tag || !repository) throw new Error('Desktop release metadata is missing.');
if (!/^[\d.]+-self\.desktop\.\d+\.\d+$/.test(version))
  throw new Error('Unexpected desktop version.');

fs.mkdirSync(output, { recursive: true });
const debs = fs.readdirSync(path.join(desktop, 'release')).filter((name) => name.endsWith('.deb'));
if (debs.length !== 1) throw new Error('Expected one Linux deb package.');
const deb = debs[0];
fs.copyFileSync(path.join(desktop, 'release', deb), path.join(output, deb));
execFileSync(
  'dpkg-deb',
  ['--field', path.join(output, deb), 'Package', 'Version', 'Architecture'],
  {
    stdio: 'inherit',
  },
);

const staging = fs.mkdtempSync(path.join(path.dirname(output), '.desktop-portable-'));
const archive = `lobehub-desktop_${version}_linux-x64.tar.gz`;
try {
  fs.cpSync(path.join(desktop, 'release/linux-unpacked'), path.join(staging, 'LobeHub'), {
    recursive: true,
    verbatimSymlinks: true,
  });
  // Arch package managers own updates; this also keeps the portable copy from selecting DebUpdater.
  fs.rmSync(path.join(staging, 'LobeHub/resources/package-type'), { force: true });
  execFileSync('tar', ['-czf', path.join(output, archive), '-C', staging, 'LobeHub']);
} finally {
  fs.rmSync(staging, { force: true, recursive: true });
}
fs.copyFileSync(path.join(root, 'LICENSE'), path.join(output, 'LICENSE'));
fs.copyFileSync(path.join(desktop, 'resources/tray.png'), path.join(output, 'lobehub-desktop.png'));

const digest = (name) =>
  createHash('sha256')
    .update(fs.readFileSync(path.join(output, name)))
    .digest('hex');
const pkgver = version.replaceAll('-', '_');
const sourceBase = `https://github.com/${repository}/releases/download/${tag}`;
const pkgbuild = `# Local self-use recipe, based on AUR lobehub-desktop-bin (raindropqwq).
pkgname=lobehub-desktop-self-use-bin
pkgver=${pkgver}
pkgrel=1
pkgdesc='LobeHub Desktop self-use Linux build'
arch=('x86_64')
url='https://github.com/${repository}'
license=('custom:LobeHub-Community')
depends=('gtk3' 'libnotify' 'nss' 'libxss' 'libxtst' 'xdg-utils' 'at-spi2-core' 'util-linux-libs' 'libsecret')
conflicts=('lobehub-desktop-bin' 'lobehub-desktop' 'lobe-chat-appimage')
provides=('lobehub-desktop')
options=('!strip' '!debug')
noextract=('${deb}')
source=('${sourceBase}/${deb}'
        'LICENSE::${sourceBase}/LICENSE'
        'lobehub-desktop.png::${sourceBase}/lobehub-desktop.png')
sha256sums=('${digest(deb)}'
            '${digest('LICENSE')}'
            '${digest('lobehub-desktop.png')}')

package() {
  bsdtar -xOf "$srcdir/${deb}" 'data.tar.*' | bsdtar --no-same-owner -xf - -C "$pkgdir"
  rm -f "$pkgdir/opt/LobeHub/resources/package-type"
  install -Dm644 "$srcdir/LICENSE" "$pkgdir/usr/share/licenses/$pkgname/LICENSE"
  install -Dm644 "$srcdir/lobehub-desktop.png" "$pkgdir/usr/share/icons/hicolor/32x32/apps/lobehub-desktop.png"
  install -d "$pkgdir/usr/bin"
  ln -sf /opt/LobeHub/lobehub-desktop "$pkgdir/usr/bin/lobehub-desktop"
}
`;
fs.writeFileSync(path.join(output, 'PKGBUILD'), pkgbuild);
const startup = JSON.parse(
  fs.readFileSync(path.join(root, 'desktop-verification/startup.json'), 'utf8'),
);
if (!startup.passed) throw new Error('Desktop startup verification did not pass.');
fs.writeFileSync(
  path.join(output, 'build-info.json'),
  JSON.stringify(
    {
      version,
      releaseTag: tag,
      repository,
      sourceBranch: process.env.GITHUB_REF_NAME,
      sourceCommit: process.env.GITHUB_SHA,
      runUrl: `https://github.com/${repository}/actions/runs/${process.env.GITHUB_RUN_ID}`,
      platform: 'linux-x64',
      electronVersion: JSON.parse(fs.readFileSync(path.join(desktop, 'package.json'), 'utf8'))
        .devDependencies.electron,
      deb,
      portable: archive,
      verification: {
        rendererStarted: startup.passed,
        freshProfile: startup.freshProfile,
        url: startup.page.url,
        screenshotCaptured: true,
        nasLoginTested: false,
        existingDesktopDataTested: false,
        realModelRequestsTested: false,
      },
    },
    null,
    2,
  ),
);
fs.writeFileSync(
  path.join(output, 'SHA256SUMS'),
  fs
    .readdirSync(output)
    .filter((name) => name !== 'SHA256SUMS')
    .sort()
    .map((name) => `${digest(name)}  ${name}\n`)
    .join(''),
);
console.log(`Prepared desktop release ${tag}: ${fs.readdirSync(output).join(', ')}`);
