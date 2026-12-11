import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {requestPeriod} from '../../dist/request-series.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../../src/worker.mjs';
import {digest} from '../gic-api.mjs';

function createMockD1() {
  const sqlite = new DatabaseSync(':memory:');
  const schema = fs.readFileSync(new URL('../d1/001_shared.sql', import.meta.url), 'utf8');
  sqlite.exec(schema);

  return {
    sqlite,
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results=[];
        for(const statement of statements)results.push(await statement.run());
        sqlite.exec('COMMIT');
        return results;
      } catch(error) {sqlite.exec('ROLLBACK');throw error;}
    },
    prepare(sql) {
      let bound = [];
      const stmt = {
        bind(...params) {
          bound = params;
          return stmt;
        },
        async all() {
          const results = sqlite.prepare(sql).all(...bound);
          return {results};
        },
        async first() {
          return sqlite.prepare(sql).get(...bound) ?? null;
        },
        async run() {
          const info = sqlite.prepare(sql).run(...bound);
          return {meta: {changes: Number(info.changes || 0)}};
        }
      };
      return stmt;
    }
  };
}

function createMockR2() {
  const store = new Map();
  return {
    store,
    async put(key, body, options = {}) {
      const chunks = [];
      for await (const chunk of body) {
        chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk));
      }
      const buf = Buffer.concat(chunks);
      store.set(key, {
        buf,
        httpMetadata: options.httpMetadata || {},
        etag: 'mock-etag'
      });
    },
    async head(key) {
      const item = store.get(key);
      if (!item) return null;
      return {size: item.buf.length, httpMetadata: item.httpMetadata, etag: item.etag};
    },
    async get(key) {
      const item = store.get(key);
      if (!item) return null;
      return {
        size: item.buf.length,
        httpMetadata: item.httpMetadata,
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(item.buf));
            controller.close();
          }
        })
      };
    }
  };
}

test('Cloudflare Worker end-to-end: health, setup, login, client, request commit, R2 upload & download', async () => {
  const DB = createMockD1();
  const BUCKET = createMockR2();
  const env = {DB, BUCKET};
  const base = 'https://gic-service.workers.dev';

  // 1. Health check
  const healthRes = await worker.fetch(new Request(`${base}/api/gic?action=health`), env);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.storage, 'd1');
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');

  // 2. Seed one-time setup token and complete owner setup
  const setupToken = randomUUID();
  const ownerPassword = randomUUID();
  const staffPassword = randomUUID();
  const futureIso = new Date(Date.now() + 3600_000).toISOString();
  DB.sqlite.prepare('INSERT INTO setup(token_hash, expires_at) VALUES(?, ?)').run(digest(setupToken), futureIso);

  const setupRes = await worker.fetch(new Request(`${base}/api/gic?action=setup`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Origin: base},
    body: JSON.stringify({token: setupToken, password: ownerPassword})
  }), env);
  assert.equal(setupRes.status, 200);
  const setupData = await setupRes.json();
  assert.equal(setupData.user.username, 'akedesign');
  assert.equal(setupData.user.role, 'Manager');
  const cookie = setupRes.headers.get('set-cookie').split(';')[0];
  assert.match(cookie, /^gic_session=/);

  const post = (path, body) => worker.fetch(new Request(`${base}${path}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Origin: base, Cookie: cookie},
    body: JSON.stringify(body)
  }), env);

  // 3. Bootstrap
  const bootRes = await worker.fetch(new Request(`${base}/api/gic?action=bootstrap`, {
    headers: {Cookie: cookie}
  }), env);
  assert.equal(bootRes.status, 200);
  const boot = await bootRes.json();
  assert.equal(boot.user.username, 'akedesign');
  assert.equal(boot.jobGeneration, 0);

  const adminPassword = randomUUID();
  const userPath = '/api/gic?action=user';
  assert.equal((await post(userPath, {
    operation: 'create', username: 'role-admin', password: adminPassword, role: 'Admin'
  })).status, 200);
  const adminLogin = await post('/api/gic?action=login', {username: 'role-admin', password: adminPassword});
  const adminCookie = adminLogin.headers.get('set-cookie').split(';')[0];
  for (const role of ['Manager', 'Staff', 'Freelance', 'Admin']) {
    const response = await worker.fetch(new Request(base + userPath, {
      method: 'POST', headers: {'Content-Type': 'application/json', Origin: base, Cookie: adminCookie},
      body: JSON.stringify({operation: 'create', username: 'test-' + role, password: randomUUID(), role})
    }), env);
    assert.equal(response.status, role === 'Manager' ? 403 : 200);
  }

  // Exercise the production check-in adapter with an isolated D1 database.
  const point = {latitude: 13.75, longitude: 100.5, accuracy: 5};
  const office = {latitude: point.latitude, longitude: point.longitude, radius: 100};
  assert.equal((await post('/api/gic?action=checkin', {operation: 'setOffice', office, expected: 0})).status, 200);
  assert.equal((await post('/api/gic?action=checkin', {operation: 'setOffice', office, expected: 0})).status, 409);
  assert.equal((await post('/api/gic?action=team-presence', {operation: 'schedule'})).status, 200);
  assert.equal((await post('/api/gic?action=user', {
    operation: 'create', username: 'checkin-test', password: staffPassword, role: 'Staff'
  })).status, 200);
  const login = await post('/api/gic?action=login', {username: 'checkin-test', password: staffPassword});
  const staffCookie = login.headers.get('set-cookie').split(';')[0];
  const staffPost = body => worker.fetch(new Request(base + '/api/gic?action=checkin', {
    method: 'POST', headers: {'Content-Type': 'application/json', Origin: base, Cookie: staffCookie},
    body: JSON.stringify(body)
  }), env);
  assert.equal((await staffPost({operation: 'getOffice'})).status, 403);
  const today = await (await staffPost({operation: 'today'})).json();
  assert.equal(today.officeRadius, 100);
  const confirm = {operation: 'confirm', day: today.day, expected: 0, status: 'office', point};
  assert.equal((await staffPost({...confirm, point: {...point, latitude: 14}})).status, 409);
  assert.equal((await staffPost(confirm)).status, 200);
  const register = await (await post('/api/gic?action=team-presence', {
    operation: 'list', day: today.day, month: today.day.slice(0, 7)
  })).json();
  assert.equal(register.rows[0].status, 'office');
  assert.equal(register.rows[0].revision, 1);

  // 4. Create client
  const clientRes = await post('/api/gic?action=client', {
    data: {company: 'Acme Co.', address: 'Bangkok', phone: '02-123-4567', contact: 'Somchai'}
  });
  assert.equal(clientRes.status, 200);
  const {saved: client} = await clientRes.json();
  assert.equal(client.id, '270001');
  assert.equal(client._cloudRevision, 1);

  // 5. Upload PDF via file-init -> POST /api/upload -> PUT /api/upload -> file-complete
  for (const [name, size, expected] of [['limit.pdf', 100_000_000, 200], ['large.pdf', 100_000_001, 400], ['large.jpg', 20 * 1024 * 1024 + 1, 400]]) {
    const res = await post('/api/gic?action=file-init', {name, size});
    assert.equal(res.status, expected);
  }
  const pdfBytes = Buffer.from('%PDF-1.4\nhello cloudflare r2\n');
  const initRes = await post('/api/gic?action=file-init', {
    name: 'evidence.pdf',
    type: 'application/pdf',
    size: pdfBytes.length
  });
  assert.equal(initRes.status, 200);
  const init = await initRes.json();

  const authUpRes = await post('/api/upload', {pathname: init.pathname});
  assert.equal(authUpRes.status, 200);
  const authUp = await authUpRes.json();
  assert.equal(authUp.method, 'PUT');
  assert.match(authUp.url, /^\/api\/upload\?pathname=/);

  const putRes = await worker.fetch(new Request(`${base}${authUp.url}`, {
    method: 'PUT',
    headers: {...authUp.headers, Origin: base, Cookie: cookie, 'Content-Length': String(pdfBytes.length)},
    body: pdfBytes
  }), env);
  assert.equal(putRes.status, 200);

  const completeRes = await post('/api/gic?action=file-complete', {id: init.id});
  assert.equal(completeRes.status, 200);
  const fileRef = await completeRes.json();
  assert.equal(fileRef._gicFile, init.id);

  // 6. Commit request referencing the uploaded file
  const commitRes = await post('/api/gic?action=commit', {
    mutationId: '11111111-1111-4111-8111-111111111111',
    generation: 0,
    operations: [{
      type: 'put',
      expected: null,
      data: {
        id: 'temp-1',
        clientId: client.id,
        company: client.company,
        workflowStatus: 'draft',
        attachment: fileRef
      }
    }]
  });
  assert.equal(commitRes.status, 200);
  const committed = await commitRes.json();
  assert.equal(committed.saved[0].id, requestPeriod(new Date(committed.saved[0].createdAt))+'001');
  assert.equal(committed.saved[0].clientId,client.id);
  assert.equal(committed.saved[0]._cloudRevision, 1);

  // 7. Download the verified file through /api/gic?action=file&id=...
  const dlRes = await worker.fetch(new Request(`${base}/api/gic?action=file&id=${init.id}`, {
    headers: {Cookie: cookie}
  }), env);
  assert.equal(dlRes.status, 200);
  assert.equal(dlRes.headers.get('content-type'), 'application/pdf');
  assert.equal(dlRes.headers.get('content-security-policy'), 'sandbox');
  assert.equal(await dlRes.text(), pdfBytes.toString('utf8'));
});
