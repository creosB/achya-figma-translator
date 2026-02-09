import { spawnSync } from 'node:child_process';

const truthyValues = new Set(['1', 'true', 'yes', 'on']);

function isTruthy(value) {
  if (typeof value !== 'string') {
    return false;
  }

  return truthyValues.has(value.trim().toLowerCase());
}

function runNpmScript(scriptName) {
  const result = spawnSync('npm', ['run', scriptName], { stdio: 'inherit', shell: true });
  if (result.error) {
    console.error(`Failed to run npm script "${scriptName}":`, result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const hasReleaseArg = process.argv.includes('--release');
const hasReleaseEnv = isTruthy(process.env.npm_config_release);
const shouldCreateReleaseZip = hasReleaseArg || hasReleaseEnv;

runNpmScript('validate');
runNpmScript('build:prod');

if (shouldCreateReleaseZip) {
  runNpmScript('release:zip');
}
