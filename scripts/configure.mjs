import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const [slug, displayName, appId] = process.argv.slice(2);

if (
  !slug ||
  !/^[a-z][a-z0-9-]+$/.test(slug) ||
  !displayName?.trim() ||
  /[\r\n]/.test(displayName) ||
  !appId ||
  !/^[a-zA-Z][a-zA-Z0-9-]*(\.[a-zA-Z][a-zA-Z0-9-]*){2,}$/.test(appId)
) {
  console.error('Usage: npm run configure -- my-app "My App" com.example.myapp');
  process.exit(1);
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

pkg.name = slug;
pkg.productName = displayName;
delete pkg.repository; // Let electron-builder infer the new repository from git.
writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
writeFileSync(
  'src/shared/app-config.ts',
  `export const appConfig = ${JSON.stringify({ name: displayName, id: appId, dataName: slug }, null, 2)} as const;\n`,
);

const builder = readFileSync('electron-builder.yml', 'utf8');

writeFileSync(
  'electron-builder.yml',
  builder
    .replace(/^appId:.*$/m, `appId: ${appId}`)
    .replace(/^productName:.*$/m, `productName: ${JSON.stringify(displayName)}`),
);

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const result = spawnSync(npm, ['install', '--package-lock-only', '--ignore-scripts'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.status !== 0) {
  process.exit(1);
}

console.log('Application identity configured. Run npm run format and commit the changes.');
