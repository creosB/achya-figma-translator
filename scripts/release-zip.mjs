import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(process.cwd());
const packageJsonPath = path.join(repoRoot, 'package.json');
const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
const version = packageJson.version;

if (!version) {
  console.error('Could not determine package version from package.json.');
  process.exit(1);
}

const releaseName = `achya-figma-translator-${version}`;
const releaseDir = path.join(repoRoot, 'release');
const stageDir = path.join(releaseDir, releaseName);
const zipPath = path.join(releaseDir, `${releaseName}.zip`);

const filesToCopy = [
  'manifest.json',
  path.join('dist', 'code.js'),
  path.join('src', 'ui.html'),
  'README.md'
];

for (const relativePath of filesToCopy) {
  const fullPath = path.join(repoRoot, relativePath);
  if (!existsSync(fullPath)) {
    console.error(`Missing required file for release zip: ${relativePath}`);
    process.exit(1);
  }
}

rmSync(stageDir, { recursive: true, force: true });
rmSync(zipPath, { force: true });
mkdirSync(stageDir, { recursive: true });

for (const relativePath of filesToCopy) {
  const sourcePath = path.join(repoRoot, relativePath);
  const targetPath = path.join(stageDir, relativePath);
  mkdirSync(path.dirname(targetPath), { recursive: true });
  cpSync(sourcePath, targetPath);
}

function createZipOnWindows() {
  const escapeForPowerShell = (value) => value.replace(/'/g, "''");
  const psStageDir = escapeForPowerShell(stageDir);
  const psZipPath = escapeForPowerShell(zipPath);
  const command = `Compress-Archive -Path '${psStageDir}\\*' -DestinationPath '${psZipPath}' -Force`;

  return spawnSync('powershell', ['-NoProfile', '-Command', command], { stdio: 'inherit' });
}

function createZipOnUnix() {
  return spawnSync('zip', ['-r', zipPath, '.'], { cwd: stageDir, stdio: 'inherit' });
}

const result = process.platform === 'win32' ? createZipOnWindows() : createZipOnUnix();

if (result.status !== 0) {
  if (process.platform !== 'win32') {
    console.error('Zip command failed. Make sure `zip` is installed, then rerun `npm run release:zip`.');
  }
  process.exit(result.status ?? 1);
}

rmSync(stageDir, { recursive: true, force: true });

console.log(`Created release zip: ${path.relative(repoRoot, zipPath)}`);
