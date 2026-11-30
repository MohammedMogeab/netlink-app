#!/usr/bin/env node
/**
 * Stamps a version into app.json before `expo prebuild` runs.
 *
 *   node scripts/set-version.mjs --version 1.2.3 --code 42
 *
 * Google Play rejects an upload whose versionCode it has already seen, so CI
 * passes the workflow run number, which only ever goes up. `--version` is the
 * human-facing string shown in the Play listing; omit it to keep what app.json
 * already has.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appJsonPath = join(root, 'app.json');

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

const version = arg('version');
const code = arg('code');

// A prerelease suffix is allowed, because release.yml's whole scheme for
// choosing a Play track depends on one:
//
//   v1.2.3-alpha.1   closed testing
//   v1.2.3-beta.1    open testing
//   v1.2.3           internal
//
// The tag name becomes --version, so refusing "1.0.4-alpha.1" here refused
// the only tag that could reach closed testing — the track a personal
// developer account must complete before it may apply for production at all.
// The workflow documented that tag in a comment, this rejected it, and the
// two were never run against each other.
//
// versionName is a free-form string to Play, so the suffix reaching the
// listing is correct rather than merely tolerated: it says out loud that the
// build on a tester's phone is a prerelease.
if (version && !/^\d+\.\d+\.\d+(-[0-9A-Za-z][0-9A-Za-z.-]*)?$/.test(version)) {
  console.error(
    `set-version: --version must look like 1.2.3 or 1.2.3-alpha.1, got "${version}"`,
  );
  process.exit(1);
}
if (code !== undefined && !/^\d+$/.test(code)) {
  console.error(`set-version: --code must be a positive integer, got "${code}"`);
  process.exit(1);
}

const appJson = JSON.parse(readFileSync(appJsonPath, 'utf8'));
const expo = appJson.expo;

if (version) {
  expo.version = version;
}
if (code !== undefined) {
  expo.android = { ...expo.android, versionCode: Number(code) };
  expo.ios = { ...expo.ios, buildNumber: code };
}

writeFileSync(appJsonPath, `${JSON.stringify(appJson, null, 2)}\n`);

console.log(
  `set-version: version=${expo.version} versionCode=${expo.android?.versionCode ?? '(unset)'}`
);
