import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {isUuid} from '../../api/gic.js';

test('isUuid accepts canonical UUIDs and rejects malformed inputs', () => {
  assert.equal(isUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isUuid('550E8400-E29B-41D4-A716-446655440000'), true);
  assert.equal(isUuid('not-a-uuid'), false);
  assert.equal(isUuid('270001'), false);
  assert.equal(isUuid(''), false);
  assert.equal(isUuid(null), false);
  assert.equal(isUuid(123), false);
});

test('api/gic.js enforces safe create/update separation and awaited file streaming', () => {
  const source = fs.readFileSync(new URL('../../api/gic.js', import.meta.url), 'utf8');
  assert.doesNotMatch(
    source,
    /INSERT INTO gic\.records\(kind,id,payload,revision\) VALUES\('request',\$1,\$2,\$3\) ON CONFLICT/,
    'new request/meeting inserts must never upsert over existing records'
  );
  assert.match(source, /impartiality-meeting:\[0-9a-f\]\{8\}/i);
  assert.match(source, /await pipeline\(Readable\.fromWeb\(file\.stream\),res\)/);
  assert.match(source, /if\(res\.headersSent\)/);
  assert.match(source, /if\(input\.operation==='password'\)await rate\(req,'password'\)/);
});

test('vercel.json configures required production security headers', () => {
  const config = JSON.parse(fs.readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  const globalRule = config.headers.find(rule => rule.source === '/(.*)');
  assert.ok(globalRule, 'expected global /(.*) header rule');
  const map = Object.fromEntries(globalRule.headers.map(h => [h.key, h.value]));
  assert.equal(map['X-Content-Type-Options'], 'nosniff');
  assert.equal(map['Referrer-Policy'], 'same-origin');
  assert.equal(map['X-Frame-Options'], 'SAMEORIGIN');
  assert.match(map['Strict-Transport-Security'], /max-age=\d+/);
  assert.match(map['Content-Security-Policy'], /frame-ancestors 'self'/);
  assert.ok(map['Permissions-Policy']);
});

test('dist excludes legacy accounts.js and has no broken setup.html stylesheet', () => {
  assert.equal(fs.existsSync(new URL('../../dist/accounts.js', import.meta.url)), false);
  const setupHtml = fs.readFileSync(new URL('../../dist/setup.html', import.meta.url), 'utf8');
  assert.doesNotMatch(setupHtml, /styles\.css/);
});
