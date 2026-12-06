import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {isUuid, SECURITY_HEADERS} from '../gic-api.mjs';

test('isUuid accepts canonical UUIDs and rejects malformed inputs', () => {
  assert.equal(isUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isUuid('550E8400-E29B-41D4-A716-446655440000'), true);
  assert.equal(isUuid('not-a-uuid'), false);
  assert.equal(isUuid('270001'), false);
  assert.equal(isUuid(''), false);
  assert.equal(isUuid(null), false);
  assert.equal(isUuid(123), false);
});

test('backend/gic-api.mjs enforces safe create/update separation, streaming, and password rate-limiting', () => {
  const source = fs.readFileSync(new URL('../gic-api.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(
    source,
    /INSERT INTO records\(kind,\s*id,\s*payload,\s*revision[^)]*\)\s*VALUES\('request'[^;]*ON CONFLICT/i,
    'new request/meeting inserts must never upsert over existing records'
  );
  assert.match(source, /impartiality-meeting:\[0-9a-f\]\{8\}/i);
  assert.match(source, /new Response\(file\.stream/);
  assert.match(source, /if \(input\.operation === 'password'\) await rate\(request, db, 'password'\)/);
});

test('Cloudflare Workers security headers cover all required production headers', () => {
  assert.equal(SECURITY_HEADERS['X-Content-Type-Options'], 'nosniff');
  assert.equal(SECURITY_HEADERS['Referrer-Policy'], 'same-origin');
  assert.equal(SECURITY_HEADERS['X-Frame-Options'], 'SAMEORIGIN');
  assert.match(SECURITY_HEADERS['Strict-Transport-Security'], /max-age=\d+/);
  assert.match(SECURITY_HEADERS['Content-Security-Policy'], /frame-ancestors 'self'/);
  assert.ok(SECURITY_HEADERS['Permissions-Policy']);

  const headersFile = fs.readFileSync(new URL('../../dist/_headers', import.meta.url), 'utf8');
  assert.match(headersFile, /X-Content-Type-Options:\s*nosniff/);
  assert.match(headersFile, /Referrer-Policy:\s*same-origin/);
  assert.match(headersFile, /X-Frame-Options:\s*SAMEORIGIN/);
  assert.match(headersFile, /Strict-Transport-Security:\s*max-age=\d+/);
  assert.match(headersFile, /Content-Security-Policy:\s*frame-ancestors 'self'/);
  assert.match(headersFile, /Permissions-Policy:/);
});

test('dist excludes legacy accounts.js and has no broken setup.html stylesheet', () => {
  assert.equal(fs.existsSync(new URL('../../dist/accounts.js', import.meta.url)), false);
  const setupHtml = fs.readFileSync(new URL('../../dist/setup.html', import.meta.url), 'utf8');
  assert.doesNotMatch(setupHtml, /styles\.css/);
});
