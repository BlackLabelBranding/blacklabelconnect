import assert from 'node:assert/strict';
import test from 'node:test';
import { APP_REVIEW_EMAIL, isReviewEmail, reviewBackendConfig } from './review-config.ts';
import { BLACK_LABEL_AUTH_HOST } from './config.ts';
const key = 'sb_publishable_test_only';
const host = 'abcdefghijklmnopqrst.supabase.co';
test('fails closed and rejects live projects or secret keys', () => {
  assert.equal(reviewBackendConfig(), null);
  assert.equal(reviewBackendConfig('https://' + BLACK_LABEL_AUTH_HOST, key), null);
  assert.equal(reviewBackendConfig('https://kilmhwlsqgjxjhvsweqb.supabase.co', key), null);
  assert.equal(reviewBackendConfig('https://' + host, 'sb_secret_test'), null);
  assert.equal(reviewBackendConfig('http://' + host, key), null);
  assert.equal(reviewBackendConfig('https://' + host + '/other', key), null);
});
test('accepts separate HTTPS project and publishable key', () => {
  assert.deepEqual(reviewBackendConfig('https://' + host, key), {url:'https://' + host,key});
  assert.equal(isReviewEmail(' APPREVIEW@BLACKLABEL1.COM '), true);
  assert.equal(isReviewEmail(APP_REVIEW_EMAIL + '.invalid'), false);
});
