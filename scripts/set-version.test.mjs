/**
 * What --version will and will not accept.
 *
 * ─── Why this file exists ────────────────────────────────────────────────
 *
 * release.yml chooses a Play track from a tag's suffix and documented the
 * scheme in a comment:
 *
 *   v1.2.3-alpha.1   closed testing
 *   v1.2.3-beta.1    open testing
 *   v1.2.3           internal
 *
 * The tag name is handed to this script as --version. The regex here required
 * ^\d+\.\d+\.\d+$, so the alpha tag — the only one that could reach the
 * closed-testing track a personal developer account must complete before it
 * may apply for production at all — was the one tag the build refused, forty
 * seconds in.
 *
 * Nothing caught it because the two halves were never run against each other.
 * A comment is not a test. This is the test.
 *
 * Run by `npm test`, so CI needs no new step.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, 'set-version.mjs');
const appJsonPath = join(here, '..', 'app.json');

// The script writes the real app.json, so every case restores it. In a
// finally, because a failing assertion must not leave the repo stamped with
// a test's version number.
function run(args) {
  const before = readFileSync(appJsonPath, 'utf8');
  try {
    const r = spawnSync(process.execPath, [script, ...args], {
      encoding: 'utf8',
    });
    return {
      code: r.status,
      out: `${r.stdout}${r.stderr}`,
      appJson: JSON.parse(readFileSync(appJsonPath, 'utf8')),
    };
  } finally {
    writeFileSync(appJsonPath, before);
  }
}

test('the tags release.yml documents are all accepted', () => {
  for (const version of ['1.0.4', '1.0.4-alpha.1', '1.0.4-beta.2', '2.11.0-rc.1']) {
    const r = run(['--version', version, '--code', '19']);
    assert.equal(
      r.code,
      0,
      `refused ${version}, which release.yml can produce from a tag: ${r.out}`,
    );
    assert.equal(r.appJson.expo.version, version);
  }
});

test('an alpha tag reaches app.json intact, suffix and all', () => {
  // The suffix is the point: it tells a tester the build on their phone is a
  // prerelease. Truncating it to 1.0.4 would make a closed-testing build
  // indistinguishable from the internal one.
  const r = run(['--version', '1.0.4-alpha.1', '--code', '19']);
  assert.equal(r.code, 0);
  assert.equal(r.appJson.expo.version, '1.0.4-alpha.1');
  assert.equal(r.appJson.expo.android.versionCode, 19);
  assert.equal(r.appJson.expo.ios.buildNumber, '19');
});

test('a version that is not a version is still refused', () => {
  for (const version of ['1.0', '1', '1.0.4-', 'v1.0.4', 'junk', '1.0.4.5']) {
    const r = run(['--version', version, '--code', '19']);
    assert.equal(r.code, 1, `accepted ${version}, which is not a version`);
  }
});

test('versionCode must be a positive integer', () => {
  // Play rejects a versionCode it has seen before, and the workflow passes the
  // run number precisely because that only goes up. Anything non-numeric here
  // would stamp NaN into app.json and fail much later, in Gradle.
  for (const code of ['-1', '1.5', 'abc', '']) {
    assert.equal(run(['--code', code]).code, 1, `accepted code ${code}`);
  }
});

test('omitting --version keeps what app.json already has', () => {
  const current = JSON.parse(readFileSync(appJsonPath, 'utf8')).expo.version;
  const r = run(['--code', '19']);
  assert.equal(r.code, 0);
  assert.equal(r.appJson.expo.version, current);
  assert.equal(r.appJson.expo.android.versionCode, 19);
});
