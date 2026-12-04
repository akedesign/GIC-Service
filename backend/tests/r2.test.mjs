import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, createHmac} from 'node:crypto';
import {r2Config, presignPut, signRequest, headObject, getObject} from '../r2.mjs';
import {upload} from '../../frontend/blob-client.mjs';

const sampleEnv = {
  R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
  R2_BUCKET: 'gic-files',
  R2_ACCESS_KEY_ID: 'AKIAIOSFODNN7EXAMPLE',
  R2_SECRET_ACCESS_KEY: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'
};

test('r2Config validates required env vars and builds default or custom endpoint', () => {
  const cfg = r2Config(sampleEnv);
  assert.equal(cfg.endpoint.origin, 'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com');
  assert.equal(cfg.bucket, 'gic-files');

  const custom = r2Config({...sampleEnv, R2_ACCOUNT_ID: '', R2_ENDPOINT: 'https://custom.eu.r2.cloudflarestorage.com'});
  assert.equal(custom.endpoint.origin, 'https://custom.eu.r2.cloudflarestorage.com');

  assert.throws(() => r2Config({R2_BUCKET: 'gic-files'}), /Cloudflare R2 is not configured/);
});

test('presignPut signs exact key, content-length, content-type and host with AWS SigV4', () => {
  const config = r2Config(sampleEnv);
  const now = new Date('2026-12-05T03:40:00.000Z');
  const result = presignPut({
    key: 'gic/user-1/file-1/test (1).pdf',
    contentLength: 1024,
    contentType: 'application/pdf',
    expiresIn: 900,
    now,
    config
  });

  assert.equal(result.method, 'PUT');
  assert.deepEqual(result.headers, {'Content-Type': 'application/pdf'});

  const parsed = new URL(result.url);
  assert.equal(parsed.origin, config.endpoint.origin);
  assert.equal(parsed.pathname, '/gic-files/gic/user-1/file-1/test%20%281%29.pdf');
  assert.equal(parsed.searchParams.get('X-Amz-Algorithm'), 'AWS4-HMAC-SHA256');
  assert.equal(parsed.searchParams.get('X-Amz-Credential'), 'AKIAIOSFODNN7EXAMPLE/20261205/auto/s3/aws4_request');
  assert.equal(parsed.searchParams.get('X-Amz-Date'), '20261205T034000Z');
  assert.equal(parsed.searchParams.get('X-Amz-Expires'), '900');
  assert.equal(parsed.searchParams.get('X-Amz-SignedHeaders'), 'content-length;content-type;host');

  // Independently verify AWS SigV4 signature
  const canonicalQuery = [
    'X-Amz-Algorithm=AWS4-HMAC-SHA256',
    'X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20261205%2Fauto%2Fs3%2Faws4_request',
    'X-Amz-Date=20261205T034000Z',
    'X-Amz-Expires=900',
    'X-Amz-SignedHeaders=content-length%3Bcontent-type%3Bhost'
  ].join('&');
  const canonicalHeaders = `content-length:1024\ncontent-type:application/pdf\nhost:${config.endpoint.host}\n`;
  const canonicalRequest = [
    'PUT',
    '/gic-files/gic/user-1/file-1/test%20%281%29.pdf',
    canonicalQuery,
    canonicalHeaders,
    'content-length;content-type;host',
    'UNSIGNED-PAYLOAD'
  ].join('\n');
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    '20261205T034000Z',
    '20261205/auto/s3/aws4_request',
    createHash('sha256').update(canonicalRequest).digest('hex')
  ].join('\n');
  const kDate = createHmac('sha256', 'AWS4' + sampleEnv.R2_SECRET_ACCESS_KEY).update('20261205').digest();
  const kRegion = createHmac('sha256', kDate).update('auto').digest();
  const kService = createHmac('sha256', kRegion).update('s3').digest();
  const kSigning = createHmac('sha256', kService).update('aws4_request').digest();
  const expectedSig = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  assert.equal(parsed.searchParams.get('X-Amz-Signature'), expectedSig);
});

test('signRequest, headObject and getObject handle 200 and 404 cleanly', async () => {
  const config = r2Config(sampleEnv);
  const signed = signRequest({method: 'HEAD', key: 'gic/u/f/doc.pdf', now: new Date('2026-12-05T03:40:00.000Z'), config});
  assert.match(signed.headers.Authorization, /^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/20261205\/auto\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);

  const headOk = await headObject('gic/u/f/doc.pdf', {
    config,
    fetch: async () => new Response(null, {status: 200, headers: {'content-length': '2048', 'content-type': 'application/pdf', etag: '"abc"'}})
  });
  assert.deepEqual(headOk, {size: 2048, contentType: 'application/pdf', etag: '"abc"'});

  const headMissing = await headObject('gic/u/f/missing.pdf', {
    config,
    fetch: async () => new Response(null, {status: 404})
  });
  assert.equal(headMissing, null);

  const getOk = await getObject('gic/u/f/doc.pdf', {
    config,
    fetch: async () => new Response('PDFDATA', {status: 200, headers: {'content-length': '7', 'content-type': 'application/pdf'}})
  });
  assert.equal(getOk.statusCode, 200);
  assert.equal(getOk.size, 7);
  assert.ok(getOk.stream);

  const getMissing = await getObject('gic/u/f/missing.pdf', {
    config,
    fetch: async () => new Response(null, {status: 404})
  });
  assert.equal(getMissing, null);
});

test('frontend upload client requests presigned URL and PUTs directly to R2', async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({url, init});
    if (url === '/api/upload') {
      return new Response(JSON.stringify({
        url: 'https://r2.example/bucket/gic/u/f/a.pdf?X-Amz-Signature=deadbeef',
        method: 'PUT',
        headers: {'Content-Type': 'application/pdf'}
      }), {status: 200, headers: {'Content-Type': 'application/json'}});
    }
    return new Response(null, {status: 200});
  };
  try {
    const file = new Blob(['%PDF-1.4'], {type: 'application/pdf'});
    const res = await upload('gic/u/f/a.pdf', file, {handleUploadUrl: '/api/upload'});
    assert.deepEqual(res, {pathname: 'gic/u/f/a.pdf'});
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, '/api/upload');
    assert.equal(calls[0].init.method, 'POST');
    assert.equal(calls[0].init.body, JSON.stringify({pathname: 'gic/u/f/a.pdf'}));
    assert.equal(calls[1].url, 'https://r2.example/bucket/gic/u/f/a.pdf?X-Amz-Signature=deadbeef');
    assert.equal(calls[1].init.method, 'PUT');
    assert.deepEqual(calls[1].init.headers, {'Content-Type': 'application/pdf'});
    assert.equal(calls[1].init.body, file);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
