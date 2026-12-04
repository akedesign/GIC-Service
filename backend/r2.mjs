import {createHash, createHmac} from 'node:crypto';

const SERVICE = 's3';
const REGION = 'auto';
const EMPTY_HASH = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

const encode = value =>
  encodeURIComponent(String(value)).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());

const sha256 = data => createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();

export function r2Config(env = process.env) {
  const accessKeyId = (env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucket = (env.R2_BUCKET || '').trim();
  const accountId = (env.R2_ACCOUNT_ID || '').trim();
  const endpointRaw = (env.R2_ENDPOINT || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '')).trim();
  if (!endpointRaw || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error('Cloudflare R2 is not configured (require R2_ACCOUNT_ID or R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)');
  }
  const endpoint = new URL(endpointRaw);
  return {endpoint, bucket, accessKeyId, secretAccessKey};
}

function formatAmzDate(date = new Date()) {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {amzDate: iso, dateStamp: iso.slice(0, 8)};
}

function signingKey(secretAccessKey, dateStamp, region = REGION, service = SERVICE) {
  const kDate = hmac('AWS4' + secretAccessKey, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  return hmac(kService, 'aws4_request');
}

function objectUri(endpoint, bucket, key) {
  const basePath = endpoint.pathname.replace(/\/+$/, '');
  const cleanKey = String(key).replace(/^\/+/, '');
  const encodedKey = cleanKey.split('/').map(encode).join('/');
  return `${basePath}/${encode(bucket)}/${encodedKey}`;
}

function canonicalizeHeaders(headers) {
  const entries = Object.entries(headers)
    .map(([k, v]) => [k.toLowerCase().trim(), String(v).trim().replace(/\s+/g, ' ')])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return {
    canonicalHeaders: entries.map(([k, v]) => `${k}:${v}\n`).join(''),
    signedHeaders: entries.map(([k]) => k).join(';')
  };
}

export function presignPut({key, contentLength, contentType = 'application/octet-stream', expiresIn = 900, now = new Date(), config = r2Config()}) {
  const ttl = Math.max(60, Math.min(3600, Math.trunc(Number(expiresIn) || 900)));
  const {amzDate, dateStamp} = formatAmzDate(now);
  const scope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const canonicalUri = objectUri(config.endpoint, config.bucket, key);
  const headersToSign = {
    host: config.endpoint.host,
    'content-type': contentType,
    ...(Number.isInteger(contentLength) ? {'content-length': String(contentLength)} : {})
  };
  const {canonicalHeaders, signedHeaders} = canonicalizeHeaders(headersToSign);
  const queryParams = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${config.accessKeyId}/${scope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(ttl)],
    ['X-Amz-SignedHeaders', signedHeaders]
  ].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const canonicalQuery = queryParams.map(([k, v]) => `${encode(k)}=${encode(v)}`).join('&');
  const canonicalRequest = ['PUT', canonicalUri, canonicalQuery, canonicalHeaders, signedHeaders, 'UNSIGNED-PAYLOAD'].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest)].join('\n');
  const signature = createHmac('sha256', signingKey(config.secretAccessKey, dateStamp)).update(stringToSign).digest('hex');
  return {
    url: `${config.endpoint.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`,
    method: 'PUT',
    headers: {'Content-Type': contentType}
  };
}

export function signRequest({method, key, now = new Date(), config = r2Config()}) {
  const {amzDate, dateStamp} = formatAmzDate(now);
  const scope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const canonicalUri = objectUri(config.endpoint, config.bucket, key);
  const headersToSign = {
    host: config.endpoint.host,
    'x-amz-content-sha256': EMPTY_HASH,
    'x-amz-date': amzDate
  };
  const {canonicalHeaders, signedHeaders} = canonicalizeHeaders(headersToSign);
  const canonicalRequest = [method.toUpperCase(), canonicalUri, '', canonicalHeaders, signedHeaders, EMPTY_HASH].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest)].join('\n');
  const signature = createHmac('sha256', signingKey(config.secretAccessKey, dateStamp)).update(stringToSign).digest('hex');
  return {
    url: `${config.endpoint.origin}${canonicalUri}`,
    headers: {
      'x-amz-content-sha256': EMPTY_HASH,
      'x-amz-date': amzDate,
      Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
    }
  };
}

export async function headObject(key, options = {}) {
  const {url, headers} = signRequest({method: 'HEAD', key, config: options.config || r2Config()});
  const response = await (options.fetch || fetch)(url, {method: 'HEAD', headers});
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`R2 HEAD failed (${response.status})`);
  const length = Number(response.headers.get('content-length'));
  return {
    size: Number.isFinite(length) ? length : -1,
    contentType: response.headers.get('content-type') || 'application/octet-stream',
    etag: response.headers.get('etag') || ''
  };
}

export async function getObject(key, options = {}) {
  const {url, headers} = signRequest({method: 'GET', key, config: options.config || r2Config()});
  const response = await (options.fetch || fetch)(url, {method: 'GET', headers});
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`R2 GET failed (${response.status})`);
  return {
    statusCode: response.status,
    stream: response.body,
    size: Number(response.headers.get('content-length') || 0),
    contentType: response.headers.get('content-type') || 'application/octet-stream'
  };
}
