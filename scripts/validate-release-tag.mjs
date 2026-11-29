import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';

const { version } = JSON.parse(readFileSync('app/package.json', 'utf8'));
const tag = process.env.RELEASE_TAG;
const sha = process.env.RELEASE_SHA;

if (!tag || !sha) {
  throw new Error('RELEASE_TAG and RELEASE_SHA are required.');
}

if (tag !== `v${version}`) {
  throw new Error(`Release tag ${tag} does not match app version ${version}.`);
}

execFileSync('git', ['fetch', 'origin', 'main'], { stdio: 'inherit' });
execFileSync('git', ['merge-base', '--is-ancestor', sha, 'FETCH_HEAD'], {
  stdio: 'inherit',
});
