// Sending to the S3 bucket phiegg, the one way every script does it: the AWS CLI's `aws s3 sync`, one run per file
// type so each file has its Content-Type, adding and replacing only (never --delete). Where it goes and the types are
// data, in bucket.json. You sign in to AWS yourself in your own terminal (aws configure sso, then AWS_PROFILE); no
// script holds keys.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const conf = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'bucket.json'), 'utf8'));
const aws = (args) => spawnSync('aws', args, { stdio: 'inherit' }).status;

/** The `aws s3 sync` arguments that send the files of `ext` under `dir` to `prefix` in the bucket. */
export const syncArgs = (dir, prefix, ext) => {
  if (!conf.type[ext]) throw new Error('no Content-Type in scripts/media/bucket.json for ' + ext);
  return ['s3', 'sync', dir, 's3://' + conf.bucket + '/' + prefix, '--region', conf.region,
    '--exclude', '*', '--include', '*' + ext, '--content-type', conf.type[ext], '--only-show-errors'];
};

/** Stops the run, with what to do, unless the AWS CLI is there and signed in. */
export const mustBeSignedIn = () => {
  if (aws(['sts', 'get-caller-identity', '--region', conf.region]) === 0) return;
  console.error('not signed in to AWS: install the AWS CLI (winget install Amazon.AWSCLI), run `aws configure sso` in your own terminal, set AWS_PROFILE, then run this again');
  process.exit(1);
};

/** Sends every file of the given types under `dir` to `prefix`; false if a run failed. */
export const send = (dir, prefix, exts) => exts.every((ext) => {
  console.log(`sending ${ext} from ${path.relative(process.cwd(), dir) || '.'} to ${prefix || '/'}`);
  return aws(syncArgs(dir, prefix, ext)) === 0;
});
