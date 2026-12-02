import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeUrlStructure, categorize, getRegisteredDomain } from '../services/urlAnalyzer.js';
import { analyzePolicyText } from '../services/policyAnalyzer.js';
import { isPrivateIp } from '../services/safeFetch.js';
import { parseUserUrl } from '../utils/validators.js';

const points = (list) => list.reduce((s, i) => s + i.points, 0);
const ids = (list) => list.filter((i) => i.points > 0).map((i) => i.id);

test('normalizes URLs without a scheme', () => {
  assert.equal(parseUserUrl('example.com').href, 'http://example.com/');
});

test('rejects invalid and non-http URLs', () => {
  assert.throws(() => parseUserUrl(''), /enter a website URL/);
  assert.throws(() => parseUserUrl('ftp://example.com'), /Only http/);
  assert.throws(() => parseUserUrl('notaurl'), /full domain/);
});

test('clean HTTPS URL has no structural risk', () => {
  assert.equal(points(analyzeUrlStructure(new URL('https://www.wikipedia.org'))), 0);
});

test('phishing-style URL is flagged', () => {
  const result = analyzeUrlStructure(new URL('http://paypal.com.secure-login-verify.xyz/account/update'));
  assert.deepEqual(ids(result).sort(), ['brand', 'https', 'keywords', 'tld']);
  assert.equal(categorize(points(result)), 'High');
});

test('IP address, @ symbol and punycode are flagged', () => {
  assert.ok(ids(analyzeUrlStructure(new URL('http://192.168.1.1/login'))).includes('ip-host'));
  assert.ok(ids(analyzeUrlStructure(new URL('https://google.com@evil.com'))).includes('at-symbol'));
  assert.ok(ids(analyzeUrlStructure(new URL('https://xn--pple-43d.com'))).includes('punycode'));
});

test('registered domain handles co.in style suffixes', () => {
  assert.equal(getRegisteredDomain('www.shop.example.co.in'), 'example.co.in');
  assert.equal(getRegisteredDomain('accounts.google.com'), 'google.com');
});

test('private IPs are blocked for fetching (SSRF)', () => {
  for (const ip of ['127.0.0.1', '10.0.0.5', '192.168.1.1', '169.254.169.254', '::1', '::ffff:127.0.0.1']) {
    assert.equal(isPrivateIp(ip), true, ip);
  }
  assert.equal(isPrivateIp('8.8.8.8'), false);
});

test('privacy policy analyzer detects selling and missing rights', () => {
  const r = analyzePolicyText(
    'We collect your name, email address and precise location. We may sell your personal information to advertising partners. We retain data indefinitely and use cookies to track you.'
  );
  assert.equal(r.overallConcern, 'High');
  assert.ok(r.concerns.some((c) => c.text.includes('sold')));
  assert.ok(r.dataCollected.includes('Email address'));
});

test('privacy policy analyzer recognises good practices', () => {
  const r = analyzePolicyText(
    'We collect your email address to provide the service. We do not sell your personal information. You have the right to access and delete your data at any time. We retain data for 30 days after account closure. We use encryption to protect your data.'
  );
  assert.ok(r.positives.some((p) => p.includes('not sold')));
  assert.ok(!r.concerns.some((c) => c.text.includes('sold')));
  assert.equal(r.overallConcern, 'Low');
});
