import {legacyRegister} from './legacy-register.mjs';
import {referrals} from './referrals.mjs';
import {requestPeriod,requestNumber} from '../dist/request-series.mjs';
import {drainCleanup} from './reset-files.mjs';
import {resetJobs} from './reset-jobs.mjs';
import {randomBytes, randomUUID, createHash, pbkdf2Sync, timingSafeEqual} from 'node:crypto';
import {apply as updateCertificateCycles, notices as renewalNotices} from '../dist/renewal-model.mjs';
import {assignIssuedNumbers} from './annual-documents.mjs';
import {companySettings} from './company-settings.mjs';
import {clientChanges} from '../dist/company-options.mjs';
import {annualKpi, recordWithWork} from './annual-kpi.mjs';
import {checkin} from './checkin.mjs';
import {archiveDeparting, notificationHistory} from './notification-history.mjs';
import {teamPresence} from './team-presence.mjs';
import {changeLeave, canReadLeaveNote, leaveListEntry, leaveNotices} from '../dist/leave-rules.mjs';
import {headObject as headR2Signed, getObject as getR2Signed, r2Config} from './r2.mjs';
import {assignmentNotificationIds} from './assignment-notifications.mjs';
import {createDb, parseJson, isoNow, isoOffset, isUniqueConstraintError} from './d1-db.mjs';
import {inboxRecord, applyDecision} from './report-access.mjs';
import {context, visible, mergeVisible, validateMutation, same, refs, fail} from './policy.mjs';

export const SECURITY_HEADERS = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "frame-ancestors 'self'"
});

export const digest = v => createHash('sha256').update(String(v)).digest('hex');
export const isUuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

const hash = (password, salt) => pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
const validHash = (password, salt, expected) => {
  const actual = Buffer.from(hash(password, salt), 'hex');
  const target = Buffer.from(String(expected || ''), 'hex');
  return actual.length === target.length && timingSafeEqual(actual, target);
};
const validPassword = p => {
  if (typeof p !== 'string' || p.length < 10 || p.length > 128) {
    fail('รหัสผ่านต้องมี 10–128 ตัวอักษร');
  }
};
const publicUser = u => ({
  id: u.id,
  username: u.username,
  // Keep compatibility with the original D1 CHECK constraint on users.role.
  role: u.role === 'Freelance' && parseJson(u.profile, {}).auditorRole === true ? 'Auditor' : u.role,
  createdAt: u.created_at,
  ...parseJson(u.profile, {})
});

export function apiHeaders(extra = {}) {
  return {
    ...SECURITY_HEADERS,
    'Cache-Control': 'no-store',
    ...extra
  };
}

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: apiHeaders({'Content-Type': 'application/json; charset=utf-8', ...extraHeaders})
  });
}

export function getCookie(request, name) {
  const cookieHeader = request.headers.get('cookie') || '';
  const prefix = name + '=';
  return cookieHeader.split(';').map(x => x.trim()).find(x => x.startsWith(prefix))?.slice(prefix.length) || '';
}

export function isLocalHttp(request, env) {
  const url = new URL(request.url);
  return env?.GIC_LOCAL_TEST === '1' || url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}

export function checkOrigin(request, env) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || new URL(request.url).host;
  if (origin !== `https://${host}` && !(isLocalHttp(request, env) && origin === `http://${host}`)) {
    fail('คำขอนี้มาจากเว็บไซต์อื่น', 403);
  }
}

export async function actor(request, db) {
  const token = getCookie(request, 'gic_session');
  if (!token) fail('กรุณาเข้าสู่ระบบ', 401);
  const row = await db.first(
    'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.disabled = 0',
    [digest(token), isoNow()]
  );
  if (!row) fail('หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่', 401);
  return publicUser(row);
}

async function createSessionCookie(db, request, env, user) {
  const token = randomBytes(32).toString('base64url');
  await db.run(
    'INSERT INTO sessions(token_hash, user_id, expires_at) VALUES(?, ?, ?)',
    [digest(token), user.id, isoOffset(12 * 3600_000)]
  );
  const secure = isLocalHttp(request, env) ? '' : '; Secure';
  return `gic_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200${secure}`;
}

async function rate(request, db, key) {
  const ip = String(
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for') ||
    'local'
  ).split(',')[0].trim();
  const now = isoNow();
  const nextExpiry = isoOffset(15 * 60_000);
  const row = await db.first(
    `INSERT INTO rate_limits(key, count, expires_at) VALUES(?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN rate_limits.expires_at < ? THEN 1 ELSE rate_limits.count + 1 END,
       expires_at = CASE WHEN rate_limits.expires_at < ? THEN ? ELSE rate_limits.expires_at END
     RETURNING count`,
    [digest(ip + ':' + key), nextExpiry, now, now, nextExpiry]
  );
  if ((row?.count || 0) > 30) fail('ลองเข้าสู่ระบบหลายครั้ง กรุณารอ 15 นาที', 429);
}

export async function state(db, who) {
  const rawSettings = await db.all(
    "SELECT key, payload, revision FROM settings WHERE key NOT LIKE 'leave:%' AND key NOT LIKE 'team-presence:%'"
  );
  const settings = rawSettings.map(s => ({key: s.key, payload: parseJson(s.payload, null), revision: s.revision}));
  const config = settings.find(x => x.key === 'permissions')?.payload;
  const contacts = await db.all("SELECT id, username, json_extract(profile, '$.auditName') AS name FROM users WHERE disabled = 0");
  const ctx = context(who, config, contacts);
  return {settings, ctx, P: ctx.GicPermissions};
}

async function rows(db) {
  const list = await db.all("SELECT id, payload, revision FROM records WHERE kind = 'request' ORDER BY id");
  return list.map(r => ({...parseJson(r.payload, {}), _cloudRevision: r.revision}));
}

async function event(db, who, kind, id, type, payload = {}) {
  await db.run(
    'INSERT INTO events(id, entity_kind, entity_id, event_type, actor_id, payload) VALUES(?, ?, ?, ?, ?, ?)',
    [randomUUID(), kind, String(id), type, who.id, JSON.stringify(payload)]
  );
}

// A reset reuses human-readable job numbers. Old forms must never write into the new register.
const jobGeneration = settings => settings.find(s => s.key === 'job-reset')?.revision || 0;
function checkJobGeneration(expected, current) {
  if ((expected ?? 0) !== current) {
    fail('มีการรีเซ็ตงานจากอีกหน้าต่าง กรุณาโหลดหน้าใหม่ก่อนดำเนินการ', 409);
  }
}

async function sequence(db, name, prefix, max = 9999) {
  const row = await db.first(
    'INSERT INTO sequences(name, value) VALUES(?, 1) ON CONFLICT(name) DO UPDATE SET value = sequences.value + 1 RETURNING value',
    [name]
  );
  if ((row?.value || 0) > max) fail('เลขทะเบียนเต็มแล้ว');
  return prefix + String(row.value).padStart(4, '0');
}

function replaceExact(value, from, to) {
  if (value === from) return to;
  if (Array.isArray(value)) return value.map(v => replaceExact(v, from, to));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, replaceExact(v, from, to)]));
  }
  return value;
}

async function validateFiles(db, who, before, after) {
  const previous = refs(before);
  const ids = [...refs(after)];
  if (!ids.length) return;
  if (ids.some(id => !isUuid(id))) fail('ไม่มีสิทธิ์ใช้ไฟล์นี้ หรืออัปโหลดยังไม่สำเร็จ', 403);
  const placeholders = ids.map(() => '?').join(',');
  const found = await db.all(`SELECT id, owner_id, verified FROM files WHERE id IN (${placeholders})`, ids);
  for (const id of ids) {
    const file = found.find(f => f.id === id);
    if (!file || !file.verified || (!previous.has(id) && file.owner_id !== who.id)) {
      fail('ไม่มีสิทธิ์ใช้ไฟล์นี้ หรืออัปโหลดยังไม่สำเร็จ', 403);
    }
  }
}

async function notificationIds(db, records, who) {
  const contacts = await db.all(
    "SELECT id, json_extract(profile, '$.auditName') AS name FROM users WHERE disabled = 0"
  );
  const ids = assignmentNotificationIds(records, who, contacts);
  const norm = v => String(v || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  for (const r of records) {
    for (const notice of r.review?.correctionNotices || []) {
      if (!r.requestCancellation && notice.recipientId === who.id) ids.add(notice.id);
    }
    for (const [slot, j] of Object.entries(r.auditJobs || {})) {
      if (![who.auditName, who.username].filter(Boolean).some(n => norm(n) === norm(j.team?.['Lead Auditor']))) {
        continue;
      }
      for (const n of [...(j.auditPlanReviewHistory || []), j.documentReviews?.['audit-plan'] || j.auditPlanReview].filter(Boolean)) {
        if (n.status === 'rejected' && n.at && (!n.notification?.recipientId || n.notification.recipientId === who.id)) {
          ids.add(n.notification?.id || `audit-plan:${r.id}:${slot}:${n.at}`);
        }
      }
    }
  }
  return ids;
}

async function headStoredFile(env, pathname) {
  if (env.BUCKET) {
    const obj = await env.BUCKET.head(pathname);
    if (!obj) return null;
    return {
      size: Number(obj.size),
      contentType: obj.httpMetadata?.contentType || 'application/octet-stream',
      etag: obj.etag || ''
    };
  }
  return await headR2Signed(pathname, {config: r2Config(env)});
}

async function getStoredFile(env, pathname) {
  if (env.BUCKET) {
    const obj = await env.BUCKET.get(pathname);
    if (!obj) return null;
    return {
      statusCode: 200,
      stream: obj.body,
      size: Number(obj.size),
      contentType: obj.httpMetadata?.contentType || 'application/octet-stream'
    };
  }
  return await getR2Signed(pathname, {config: r2Config(env)});
}

export async function handleGicApi(request, env) {
  try {
    if (request.method !== 'GET' && request.method !== 'POST') {
      fail('Method not allowed', 405);
    }
    if (request.method === 'POST') checkOrigin(request, env);

    const url = new URL(request.url);
    const action = url.searchParams.get('action');
    let input = {};
    if (request.method === 'POST') {
      const contentType = request.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        input = (await request.json().catch(() => null)) || {};
      }
    }

    if (request.method === 'GET' && !['health', 'bootstrap', 'records', 'file', 'notification-history'].includes(action)) {
      fail('Method not allowed', 405);
    }

    const db = createDb(env.DB);

    if (action === 'health') {
      await db.first('SELECT 1 AS ok');
      return jsonResponse({ok: true, storage: 'd1', version: 502, release: 'v148'});
    }

    if (action === 'login') {
      await rate(request, db, 'login');
      const username = String(input.username || '').trim().toLowerCase();
      const password = String(input.password || '');
      if (password.length > 128) fail('Username หรือ Password ไม่ถูกต้อง', 401);
      const u = await db.first('SELECT * FROM users WHERE lower(username) = ? AND disabled = 0', [username]);
      const ok = validHash(password, u?.salt || 'invalid-salt', u?.password_hash);
      if (!u || !ok) fail('Username หรือ Password ไม่ถูกต้อง', 401);
      const cookie = await createSessionCookie(db, request, env, u);
      return jsonResponse({user: publicUser(u)}, 200, {'Set-Cookie': cookie});
    }

    if (action === 'setup') {
      await rate(request, db, 'setup');
      validPassword(input.password);
      const now = isoNow();
      const tokenHash = digest(input.token);
      const existingUser = await db.first('SELECT 1 AS x FROM users LIMIT 1');
      if (existingUser) fail('ลิงก์ตั้งค่าถูกใช้แล้วหรือหมดอายุ', 403);
      const salt = randomBytes(16).toString('hex');
      const passwordHash = hash(input.password, salt);
      const id = randomUUID();
      const claim = await db.run(
        'UPDATE setup SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?',
        [now, tokenHash, now]
      );
      if (claim.changes !== 1) fail('ลิงก์ตั้งค่าถูกใช้แล้วหรือหมดอายุ', 403);
      await db.run(
        "INSERT INTO users(id, username, role, password_hash, salt) VALUES(?, 'akedesign', 'Manager', ?, ?)",
        [id, passwordHash, salt]
      );
      await event(db, {id}, 'user', id, 'owner.setup');
      const result = {id, username: 'akedesign', role: 'Manager'};
      const cookie = await createSessionCookie(db, request, env, result);
      return jsonResponse({user: result}, 200, {'Set-Cookie': cookie});
    }

    const who = await actor(request, db);
    if (action === 'company-settings') {
      const result = await companySettings(db, who, input, path => getStoredFile(env, path));
      return result instanceof Response ? result : jsonResponse(result);
    }

    if (action === 'reset-jobs') {
      if (who.role !== 'Manager') fail('เฉพาะ Manager เท่านั้นที่ Reset ข้อมูลได้', 403);
      if (input.confirmed !== true || !Number.isSafeInteger(input.generation)) {
        fail('กรุณายืนยันการล้างงาน');
      }
      return jsonResponse(await resetJobs(db, who, input.generation, input.resetMonthlyStats === true, new Date(), env.BUCKET));
    }

    if (action === 'retry-reset-files') {
      if (who.role !== 'Manager') fail('เฉพาะ Manager เท่านั้น', 403);
      const row = await db.first("SELECT revision,payload FROM settings WHERE key='job-reset'");
      if (!row || !parseJson(row.payload)?.pending || input.generation !== row.revision) {
        fail('สถานะการล้างไฟล์เปลี่ยนไป กรุณาโหลดหน้าใหม่', 409);
      }
      return jsonResponse(await drainCleanup(db, env.BUCKET, row.revision));
    }

    if (action === 'checkin') return jsonResponse(await checkin(db, who, input));
    const {settings, ctx, P} = await state(db, who);
    if (action === 'legacy-register') {
      return jsonResponse(await legacyRegister(env.BUCKET, who, P, input));
    }
    if (action === 'referrals') {
      checkJobGeneration(input.generation,jobGeneration(settings));
      return jsonResponse(await referrals(db,who,P,input.generation,await rows(db),input.ops,false,input.scope));
    }
    if (action === 'annual-kpi') return jsonResponse(await annualKpi(db, who, input, P));
    if (action === 'team-presence') {
      return jsonResponse(await teamPresence(db, who, input, P));
    }

    if (action === 'leave') {
      const internal = user => ['Manager', 'Admin', 'Staff'].includes(user.role);
      if (!internal(who)) fail('สำหรับพนักงานภายในเท่านั้น', 403);
      if (input.operation === 'detail') {
        if (!P.can('teamPresence') || !canReadLeaveNote(who, input.userId)) fail('ไม่มีสิทธิ์ดูหมายเหตุการลา', 403);
        const record = await db.first('SELECT payload FROM settings WHERE key = ?', ['leave:' + input.userId]);
        const row = parseJson(record?.payload, []).find(item => item.id === input.id);
        if (!row) fail('ไม่พบรายการลานี้ อาจถูกยกเลิกแล้ว', 404);
        return jsonResponse({id: row.id, type: row.type, start: row.start, end: row.end, note: row.note || ''});
      }
      if (input.operation === 'list') {
        const notices = input.scope === 'notices';
        if (notices) P.manager();
        const presence = input.scope === 'presence';
        if (presence && !P.can('teamPresence')) fail('ไม่มีสิทธิ์ดูสถานะทีม', 403);
        const team = presence || input.scope === 'team';
        if (team && !presence && who.role !== 'Manager' && !P.can('jobs')) fail('ไม่มีสิทธิ์ดูปฏิทินทีม', 403);
        const list = await db.all(
          `SELECT u.id, u.username, u.profile, s.payload FROM users u
           JOIN settings s ON s.key = 'leave:' || u.id
           WHERE (? = 1 OR u.id = ?) AND u.role IN ('Manager', 'Admin', 'Staff')`,
          [team || notices ? 1 : 0, who.id]
        );
        return jsonResponse({
          rows: list.flatMap(u => {
            const prof = parseJson(u.profile, {});
            const items = parseJson(u.payload, []);
            if (notices) return leaveNotices(items, u);
            const scope = presence ? 'presence' : team ? 'team' : 'mine';
            return items.map(row => leaveListEntry(row, {...u, auditName: prof?.auditName}, who, scope));
          })
        });
      }
      const key = 'leave:' + who.id;
      const resetRevision = (await db.first("SELECT revision FROM settings WHERE key='monthly-stats-reset'"))?.revision || 0;
      const oldRow = await db.first('SELECT payload, revision FROM settings WHERE key = ?', [key]);
      const old = oldRow ? parseJson(oldRow.payload, []) : [];
      let next;
      try {
        next = changeLeave(old, input);
      } catch (e) {
        fail(e.message, 400);
      }
      const saved = await db.run(
        `INSERT INTO settings(key, payload, revision) SELECT ?, ?, 1
         WHERE COALESCE((SELECT revision FROM settings WHERE key='monthly-stats-reset'),0)=?
         AND COALESCE((SELECT revision FROM settings WHERE key=?),0)=?
         ON CONFLICT(key) DO UPDATE SET payload=excluded.payload, revision=settings.revision+1`,
        [key, JSON.stringify(next), resetRevision, key, oldRow?.revision || 0]
      );
      if (!saved.changes) fail('ข้อมูลวันลาเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่', 409);
      await event(db, who, 'leave', input.operation === 'cancel' ? input.id : next.at(-1).id, 'leave.' + input.operation);
      return jsonResponse({ok: true});
    }

    if (action === 'logout') {
      const token = getCookie(request, 'gic_session');
      if (token) await db.run('DELETE FROM sessions WHERE token_hash = ?', [digest(token)]);
      const secure = isLocalHttp(request, env) ? '' : '; Secure';
      return jsonResponse({ok: true}, 200, {
        'Set-Cookie': `gic_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`
      });
    }

    const visibleClient = client => {
      if (!P.canRenewals()) delete client.certificateCycles;
      return client;
    };
    if (action === 'bootstrap') {
      const users = (await db.all('SELECT * FROM users WHERE disabled = 0 ORDER BY created_at')).map(publicUser);
      const clients = (P.can('clients', 'view') || P.can('requests', 'view'))
        ? (await db.all("SELECT payload, revision FROM records WHERE kind = 'client' ORDER BY id"))
            .map(r => visibleClient({...parseJson(r.payload, {}), _cloudRevision: r.revision}))
        : [];
      const readRows = await db.all('SELECT notification_id FROM reads WHERE user_id = ?', [who.id]);
      const cache = {
        renewalAlerts: P.canRenewals() ? settings.find(s => s.key === 'renewal-alerts')?.payload : undefined,
        clients,
        permissions: settings.find(s => s.key === 'permissions')?.payload || null,
        people: settings.find(s => s.key === 'people')?.payload || [],
        profiles: {},
        reads: {[who.id]: Object.fromEntries(readRows.filter(r => P.canRenewals() || !r.notification_id.startsWith('renewal:')).map(r => [r.notification_id, true]))}
      };
      const own = settings.find(s => s.key === 'profile:' + who.id);
      if (own) cache.profiles[ctx.GicSigningIdentity.name(who)] = own.payload;
      for (const item of settings) {
        if (item.key === 'profile:' + who.id || (who.role === 'Manager' && item.key.startsWith('profile:'))) {
          cache.profiles['account:' + item.key.slice(8)] = item.payload;
        }
      }
      return jsonResponse({
        user: who,
        jobGeneration: jobGeneration(settings),
        resetFilesPending: who.role === 'Manager' && !!settings.find(s => s.key === 'job-reset')?.payload?.pending,
        registerCounters: Object.fromEntries((await db.all("SELECT name,value FROM sequences WHERE name='job' OR name GLOB 'request:[0-9][0-9][0-9][0-9]'")).filter(r => P.can(r.name==='job'?'jobs':'requests','create')).map(r=>[r.name,r.value])),
        clientSequence: P.can('clients','create') ? (await db.first("SELECT value FROM sequences WHERE name='client'"))?.value || 0 : 0,
        users: users.map(u => (P.can('users', 'view')
          ? u
          : {id: u.id, username: u.username, role: u.role, auditName: u.auditName, avatar: u.avatar, email: u.email})),
        cache,
        settingsRevisions: Object.fromEntries(
          settings.filter(s => ['permissions', 'people', 'profile:' + who.id].includes(s.key) || (who.role === 'Manager' && s.key.startsWith('profile:'))).map(s => [s.key, s.revision])
        )
      });
    }

    if (action === 'impartiality-witness') {
      const identity = ctx.GicSigningIdentity;
      const {requestId, slot, number, witness, documentNumber} = input;
      if (!requestId || typeof slot !== 'string' || typeof witness !== 'string' || witness.length > 180) fail('ข้อมูลพยานไม่ถูกต้อง');
      const accountId = identity.witnessAccount(witness);
      if (!accountId) fail('ไม่พบพยานที่ผูกกับบัญชี', 404);
      const row = await db.first("SELECT payload FROM records WHERE kind = 'request' AND id = ?", [String(requestId)]);
      const record = row && parseJson(row.payload, null);
      const selected = fields => Object.entries(fields || {}).some(([key, value]) =>
        /_witness[12]Name$/.test(key) && identity.witnessKey(value) === identity.witnessKey(witness));
      let allowed = false;
      if (slot === 'meeting') {
        if (!record && !documentNumber && /^impartiality-meeting:[0-9a-f-]{36}$/i.test(requestId)) {
          allowed = P.can('impartiality', 'edit');
        } else if (record?.kind === 'impartiality-meeting' && record.documentNumber === documentNumber) {
          allowed = P.can('impartiality', 'view', record) && selected(record.fields);
        }
      } else if (record && Object.hasOwn(record.auditJobs || {}, slot)) {
        const job = record.auditJobs[slot];
        if (number && job.number === number) {
          const issued = record.impartialitySubmissions?.[slot];
          const document = issued?.number === number && issued.rows?.find(item => item.number === documentNumber);
          if (documentNumber && document) {
            allowed = P.can('impartiality', 'view', record, job) &&
              selected(document.document?.fields || job.auditImpartiality?.fields);
          } else if (!documentNumber && job.status === 'confirmed' && !record.requestCancellation) {
            allowed = P.can('pack', 'edit', record, job) ||
              (P.can('pack', 'view', record, job) && selected(job.auditImpartiality?.fields));
          }
        }
      }
      if (!allowed) fail('ไม่มีสิทธิ์ใช้ลายเซ็นสำหรับหนังสือนี้', 403);
      const image = settings.find(item => item.key === 'profile:' + accountId)?.payload?.image;
      return jsonResponse({image: /^data:image\/(png|jpeg|webp);base64,/.test(image || '') ? image : ''});
    }

    if (action === 'notification-history') return jsonResponse({items: await notificationHistory(db, who.id)});

    if (action === 'records') {
      const all = await rows(db);
      const reportInbox = input?.inbox ? all.map(r => inboxRecord(r,ctx,who)).filter(Boolean) : undefined;
      return jsonResponse({records: all.map(r => visible(r, P)).filter(Boolean), reportInbox});
    }

    if (action === 'commit') {
      if (!Array.isArray(input.operations) || input.operations.length > 100 || !/^[0-9a-f-]{36}$/.test(input.mutationId || '')) {
        fail('คำขอบันทึกไม่ถูกต้อง');
      }
      checkJobGeneration(input.generation, jobGeneration(settings));
      if (input.referrals && (input.operations.length!==1||input.operations[0]?.type!=='put'||!input.operations[0].expected||!input.referrals.length)) fail('คำขอไม่ถูกต้อง');
      const receipt = await db.first(
        'SELECT result FROM receipts WHERE user_id = ? AND mutation_id = ?',
        [who.id, input.mutationId]
      );
      if (receipt) return jsonResponse(parseJson(receipt.result, {}));

      const all = await rows(db);
      const permissionSettings = settings.find(s => s.key === 'permissions')?.payload;
      const saved = [];
      for (const op of input.operations) {
        if (op.type === 'clear') {
          fail('การล้างงานทั้งหมดปิดไว้สำหรับฐานข้อมูลกลาง กรุณาลบเฉพาะงานที่ต้องการ', 403);
        }
        if (op.expected !== null && (!Number.isInteger(op.expected) || op.expected < 1)) {
          fail('Record revision required');
        }
        const before = op.expected === null ? null : all.find(r => String(r.id) === String(op.id));
        const deciding = op.type === 'review';
        const shown = before && (deciding ? inboxRecord(before,ctx,who) : visible(before, P));
        if (before && !shown) fail('ไม่มีสิทธิ์เข้าถึงคำขอนี้', 403);
        if ((before ? before._cloudRevision : null) !== op.expected) {
          fail('ข้อมูลถูกแก้จากเครื่องอื่น กรุณาเปิดรายการใหม่ก่อนบันทึก', 409);
        }
        if (op.type === 'delete') {
          P.manager();
          if (!before) fail('ไม่พบรายการ', 404);
          await archiveDeparting(db, before, null, permissionSettings);
          if(await recordWithWork(db,"DELETE FROM records WHERE kind = 'request' AND id = ? AND revision = ?",[String(op.id),op.expected],before,null,who,isoNow())!==1)fail('ข้อมูลถูกแก้จากเครื่องอื่น',409);
          await event(db, who, 'request', op.id, 'request.deleted', {snapshot: before});
          saved.push({id: op.id, deleted: true});
          continue;
        }
        if (!deciding && (op.type !== 'put' || !op.data || typeof op.data !== 'object')) {
          fail('รายการบันทึกไม่ถูกต้อง');
        }
        const now = isoNow();
        let next = deciding ? applyDecision(before,ctx,op.decision,randomUUID(),now) : structuredClone(op.data);
        delete next._cloudRevision;
        if (before && String(next.id) !== String(before.id)) {
          fail('ไม่สามารถเปลี่ยนหมายเลขคำขอ');
        }
        validateMutation(deciding ? before : shown, next, ctx, who);
        await validateFiles(db, who, deciding ? before : shown, next);
        if (before && !deciding) next = mergeVisible(before, shown, next);
        delete next._scheduleHolds; // view-only holds for partially visible groups
        if (!before) {
          if (next.kind === 'impartiality-meeting') {
            if (next.id !== undefined && !/^impartiality-meeting:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(next.id))) {
              fail('รหัสเอกสารประชุมไม่ถูกต้อง');
            }
            next.id = next.id || 'impartiality-meeting:' + randomUUID();
            if (all.some(r => String(r.id) === String(next.id))) {
              fail('หมายเลขรายการนี้มีอยู่แล้ว', 409);
            }
          } else {
            const old = next.id;
            const period = requestPeriod(new Date(now));
            const serial = await db.first(
              `INSERT INTO sequences(name,value) VALUES(?,1)
               ON CONFLICT(name) DO UPDATE SET value=value+1 WHERE value<999 RETURNING value`,
              ['request:'+period]
            );
            if (!serial) fail('เลขคำขอเดือนนี้ครบ 999 รายการแล้ว',409);
            next.id = requestNumber(period,serial.value);
            const clientId = next.clientId;
            next = replaceExact(next, old, next.id);
            next.clientId = clientId;
          }
          next.createdAt = now;
          next.createdById = who.id;
        } else {
          next.createdAt = before.createdAt;
          next.createdById = before.createdById;
        }
        next.updatedAt = now;
        for (const [slot, j] of Object.entries(next.auditJobs || {})) {
          const old = before?.auditJobs?.[slot];
          if (same(old, j)) continue;
          if (old?.number && j.number !== old.number) fail('ไม่สามารถเปลี่ยนเลข Job');
          if (j.number && !old?.number) next.auditJobs[slot].number = await sequence(db, 'job', '2027-');
          const job = next.auditJobs[slot];
          job.createdById = old?.createdById || who.id;
          job.createdAt = old?.createdAt || now;
          job.updatedAt = now;
          if (job.reportCompletion && !same(old?.reportCompletion, job.reportCompletion)) {
            job.reportCompletion.at = now;
            job.reportCompletion.by = who.username;
            job.reportCompletion.actorId = who.id;
          }
          for (const [key, stamp] of Object.entries(job.driveSteps || {})) {
            if (!old?.driveSteps?.[key]) {
              stamp.at = now;
              stamp.by = who.username;
              stamp.actorId = who.id;
            }
          }
          if (job.confirmedAt && !old?.confirmedAt) job.confirmedAt = now;
          for (const k of ['auditPlanSubmittedAt', 'inProgressAt']) {
            if (job[k] !== old?.[k] && job[k]) {
              job[k] = now;
              job[k.replace('At', 'By')] = who.username;
            }
          }
          const review = job.documentReviews?.['audit-plan'] || job.auditPlanReview;
          const previous = old?.documentReviews?.['audit-plan'] || old?.auditPlanReview;
          if (review && !same(review, previous)) {
            review.at = now;
            review.by = who.username;
            if (review.status === 'rejected') {
              const allUsers = await db.all(
                "SELECT id, username, json_extract(profile, '$.auditName') AS name FROM users WHERE disabled = 0"
              );
              const recipients = allUsers.filter(x => [x.name, x.username].includes(job.team?.['Lead Auditor']));
              review.notification = {
                id: randomUUID(),
                recipientId: recipients.length === 1 ? recipients[0].id : null,
                recipientName: job.team?.['Lead Auditor'] || ''
              };
            }
            if (job.documentReviews?.['audit-plan']) job.documentReviews['audit-plan'] = review;
            if (job.auditPlanReview) job.auditPlanReview = review;
            job.auditPlanReviewHistory = [...(old?.auditPlanReviewHistory || []), ...(previous ? [previous] : [])];
          }
          if (job.status === 'confirmed') {
            const conflicts = ctx.GicAuditConflicts.find(
              all.filter(r => r.id !== next.id).concat({
                ...next,
                auditJobs: Object.fromEntries(Object.entries(next.auditJobs).filter(([k]) => k !== slot))
              }),
              next.id,
              [{key: slot}],
              [job]
            );
            if (conflicts.flat().length) fail('ทีมผู้ตรวจมีงานซ้ำ กรุณาตรวจวันเวลาและจำนวน Job', 409);
          }
        }
        if (next.auditEmailNotification && !same(before?.auditJobs, next.auditJobs)) {
          const contacts = await db.all(
            "SELECT id, json_extract(profile, '$.auditName') AS name, json_extract(profile, '$.email') AS email FROM users WHERE disabled = 0"
          );
          next.auditEmailNotification = ctx.GicAuditEmail.buildBatch(
            Object.values(next.auditJobs || {}).filter(j => j.status === 'confirmed'),
            contacts
          );
        }
        for (const [role, n] of Object.entries(next.review?.signRequests || {})) {
          const prior = before?.review?.signRequests?.[role];
          if (same(prior, n)) continue;
          if (n.status === 'accepted' && (!same(n.signature, prior?.signature) || prior?.status !== 'accepted')) {
            const profileRow = await db.first('SELECT payload FROM settings WHERE key = ?', ['profile:' + who.id]);
            const profile = profileRow ? parseJson(profileRow.payload, null) : null;
            if (!profile?.image) fail('กรุณาบันทึกลายเซ็นของตนเองก่อน');
            n.signature = profile.image;
            n.signer = ctx.GicSigningIdentity.name(who);
            n.actedBy = who.username;
            n.decidedAt = now;
            n.testAdmin = false;
          }
          if (n.status === 'pending' && prior?.id !== n.id) {
            n.createdAt = now;
            n.sender = ctx.GicSigningIdentity.name(who);
          }
        }
        await assignIssuedNumbers(db, before, next, all, now);
        // Lifecycle events are produced on the server; client history cannot overwrite them.
        next.jobHistory = before?.jobHistory || [];
        next = ctx.GicJobHistory.capture(before || {}, next, who, now);
        next.jobHistory = next.jobHistory?.map((e, i) => (i >= (before?.jobHistory || []).length ? {...e, clockSource: 'server'} : e));
        const revision = (before ? before._cloudRevision : 0) + 1;
        if (!before) {
          await recordWithWork(db,
            "INSERT INTO records(kind, id, payload, revision, created_at, updated_at) VALUES('request', ?, ?, ?, ?, ?)",
            [String(next.id), JSON.stringify(next), revision, now, now], before, next, who, now
          );
        } else {
          await archiveDeparting(db, before, next, permissionSettings);
          const extra=input.referrals?await referrals(db,who,P,input.generation,[next],input.referrals,true,'names',before):null;
          const updated = await recordWithWork(db,
            "UPDATE records SET payload = ?, revision = ?, updated_at = ? WHERE kind = 'request' AND id = ? AND revision = ?"+(extra?.where||""),
            [JSON.stringify(next), revision, now, String(next.id), before._cloudRevision,...(extra?.args||[])], before, next, who, now,extra?.statement
          );
          if (updated !== 1) fail('ข้อมูลถูกแก้จากเครื่องอื่น กรุณาเปิดรายการใหม่ก่อนบันทึก', 409);
        }
        await event(db, who, 'request', next.id, before ? 'request.updated' : 'request.created', {
          revision,
          clientId: next.clientId,
          changes: before && !!before.requestCancellation!==!!next.requestCancellation
            ? [{field:'สถานะคำขอ',before:before.requestCancellation?'Cancel job':'ใช้งาน',after:next.requestCancellation?'Cancel job':'ใช้งาน'}] : [],
          jobHistory: next.jobHistory.slice((before?.jobHistory || []).length)
        });
        const shownSaved = deciding ? inboxRecord({...next,_cloudRevision:revision},ctx,who) : visible({...next, _cloudRevision: revision}, P);
        saved.push(shownSaved);
        const ix = all.findIndex(r => r.id === next.id);
        if (ix >= 0) all.splice(ix, 1);
        all.push({...next, _cloudRevision: revision});
      }
      const result = {saved};
      await db.run(
        'INSERT INTO receipts(user_id, mutation_id, result) VALUES(?, ?, ?)',
        [who.id, input.mutationId, JSON.stringify(result)]
      );
      return jsonResponse(result);
    }

    if (action === 'delete-client') {
      if (who.role !== 'Manager') fail('เฉพาะ Manager เท่านั้นที่ลบลูกค้าได้', 403);
      if (!/^27\d{4}$/.test(input.id) || !Number.isSafeInteger(input.expected) || input.expected < 1) {
        fail('กรุณาเปิดข้อมูลลูกค้าใหม่ก่อนลบ');
      }
      const removed = await db.run("DELETE FROM records WHERE kind = 'client' AND id = ? AND revision = ?", [input.id, input.expected]);
      if (!removed.changes) fail('ข้อมูลลูกค้าเปลี่ยนแปลงหรือถูกลบแล้ว กรุณาเปิดรายการใหม่', 409);
      await event(db, who, 'client', input.id, 'client.deleted', {revision:input.expected});
      return jsonResponse({deleted:input.id});
    }

    if (action === 'client') {
      if (input.data?.renewalAction && !P.canRenewals('edit')) fail('ไม่มีสิทธิ์แก้ไขรอบตรวจ / ต่ออายุ', 403);
      const beforeRow = input.id
        ? await db.first("SELECT payload, revision FROM records WHERE kind = 'client' AND id = ?", [String(input.id)])
        : null;
      const before = beforeRow ? {payload: parseJson(beforeRow.payload, {}), revision: beforeRow.revision} : null;
      P.assert('clients', before ? 'edit' : 'create');
      if (input.id && !before) fail('ไม่พบลูกค้า', 404);
      if (before && before.revision !== input.expected) fail('ลูกค้าถูกแก้จากเครื่องอื่น กรุณาเปิดรายการใหม่', 409);
      const changes = {};
      if (input.data?.renewalAction) {
        if (!before) fail('ไม่พบลูกค้า', 404);
        try {
          changes.certificateCycles = updateCertificateCycles(before.payload, input.data.renewalAction, who);
        } catch (error) {
          fail(error.message);
        }
      }
      for (const k of ['company', 'address', 'province', 'phone', 'contact', 'status', 'jobCancelled']) {
        if (Object.hasOwn(input.data || {}, k)) changes[k] = input.data[k];
      }
      if (!before) {
        changes.status = 'pending';
        changes.jobCancelled = false;
      }
      if (changes.status === 'cancel-job') {
        changes.status = 'cancelled';
        changes.jobCancelled = true;
      }
      if (Object.hasOwn(changes, 'status') && !Object.hasOwn(changes, 'jobCancelled')) {
        changes.jobCancelled = false;
      }
      const base = {...before?.payload, ...changes};
      for (const k of ['company', 'address', 'phone', 'contact']) {
        if (typeof base[k] !== 'string' || !base[k].trim() || base[k].length > 10000) {
          fail('กรุณากรอกข้อมูลลูกค้าให้ครบถ้วน');
        }
      }
      if ((base.status && !Object.hasOwn(ctx.GicClientHistory.labels, base.status)) ||
          (base.jobCancelled !== undefined && typeof base.jobCancelled !== 'boolean')) {
        fail('สถานะลูกค้าไม่ถูกต้อง');
      }
      const now = isoNow();
      const next = before
        ? ctx.GicClientHistory.update(before.payload, changes, who, now)
        : ctx.GicClientHistory.initialize({...base, id: await sequence(db, 'client', '27'), createdAt: now, createdById: who.id}, who, now);
      const revision = (before?.revision || 0) + 1;
      if (!before) {
        await db.run(
          "INSERT INTO records(kind, id, payload, revision, created_at, updated_at) VALUES('client', ?, ?, ?, ?, ?)",
          [String(next.id), JSON.stringify(next), revision, now, now]
        );
      } else {
        const updated = await db.run(
          "UPDATE records SET payload = ?, revision = ?, updated_at = ? WHERE kind = 'client' AND id = ? AND revision = ?",
          [JSON.stringify(next), revision, now, String(next.id), before.revision]
        );
        if (updated.changes !== 1) fail('ลูกค้าถูกแก้จากเครื่องอื่น กรุณาเปิดรายการใหม่', 409);
      }
      await event(db, who, 'client', next.id, before ? 'client.updated' : 'client.created', {
        revision,
        changes: clientChanges(before?.payload,next),
        history: next.history.slice(before?.payload.history?.length || 0)
      });
      return jsonResponse({saved: visibleClient({...next, _cloudRevision: revision})});
    }

    if (action === 'settings') {
      const key = input.key;
      if (key === 'permissions') P.manager();
      else if (key === 'people') P.assert('jobs', 'create');
      else if (key !== 'profile:' + who.id) {
        if (who.role !== 'Manager' || typeof key !== 'string' || !key.startsWith('profile:')) fail('ไม่มีสิทธิ์แก้การตั้งค่านี้', 403);
        if (!await db.first('SELECT id FROM users WHERE disabled = 0 AND id = ?', [key.slice(8)])) fail('ไม่พบบัญชีผู้ใช้', 404);
      }
      const old = await db.first('SELECT revision FROM settings WHERE key = ?', [key]);
      if ((old?.revision || 0) !== input.expected) fail('การตั้งค่าถูกแก้จากเครื่องอื่น กรุณาเปิดใหม่', 409);
      if (key === 'people' && (!Array.isArray(input.data) || input.data.some(x => typeof x !== 'string' || x.length > 200))) {
        fail('รายชื่อไม่ถูกต้อง');
      }
      if (key.startsWith('profile:') && !/^data:image\/(png|jpeg|webp);base64,/.test(input.data?.image || '')) {
        fail('ลายเซ็นไม่ถูกต้อง');
      }
      if (JSON.stringify(input.data).length > 3000000) fail('ข้อมูลมีขนาดใหญ่เกินไป');
      const revision = (old?.revision || 0) + 1;
      await db.run(
        `INSERT INTO settings(key, payload, revision) VALUES(?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, revision = excluded.revision`,
        [key, JSON.stringify(input.data), revision]
      );
      await event(db, who, 'setting', key, 'setting.updated', {revision});
      return jsonResponse({revision});
    }

    if (action === 'read') {
      const allRecords = await rows(db);
      const visibleRecords = allRecords.map(r => visible(r, P)).filter(Boolean);
      let allowed;
      if (typeof input.id === 'string' && input.id.startsWith('renewal:')) {
        if (!P.canRenewals()) fail('ไม่มีสิทธิ์ดูรอบตรวจ / ต่ออายุ', 403);
        const row = await db.first("SELECT payload FROM records WHERE kind = 'client' AND id = ?", [input.id.split(':')[1]]);
        allowed = row && renewalNotices([parseJson(row.payload, {})], new Date(), settings.find(s=>s.key==='renewal-alerts')?.payload, who.id).some(item => item.id === input.id);
      } else if (typeof input.id === 'string' && input.id.startsWith('audit-schedule:')) {
        allowed = ctx.GicAuditWorkflow.scheduleNotices(visibleRecords, who, P).some(n => n.id === input.id);
      } else if (typeof input.id === 'string' && input.id.startsWith('leave:')) {
        P.manager();
        const [, ownerId] = input.id.split(':');
        const record = await db.first('SELECT payload FROM settings WHERE key = ?', ['leave:' + ownerId]);
        allowed = leaveNotices(parseJson(record?.payload, []), {id: ownerId}).some(item => item.id === input.id);
      } else {
        allowed = (await notificationIds(db, visibleRecords, who)).has(input.id) ||
          allRecords.some(r => !r.requestCancellation && Object.values(r.auditJobs || {}).some(job =>
            job.auditReport?.review?.events?.some(e=>e.id===input.id && e.recipientId===who.id) ||
            job.driveReport?.events?.some(e=>e.id===input.id && ctx.GicDriveReport.recipient(e.recipientId)===who.id)));
      }
      if (!allowed) {
        fail('แจ้งเตือนนี้ไม่ได้ส่งถึงคุณ', 403);
      }
      await db.run(
        'INSERT INTO reads(user_id, notification_id) VALUES(?, ?) ON CONFLICT DO NOTHING',
        [who.id, input.id]
      );
      return jsonResponse({ok: true});
    }

    if (action === 'import') {
      P.manager();
      if (!['client', 'request'].includes(input.kind) || !input.data?.id || !/^[a-f0-9]{64}$/.test(input.sourceHash || '')) {
        fail('ไฟล์นำเข้าไม่ถูกต้อง');
      }
      if (who.role !== 'Manager') fail('เฉพาะ Manager', 403);
      if (input.kind === 'request') checkJobGeneration(input.generation, jobGeneration(settings));
      const oldRow = await db.first('SELECT payload FROM records WHERE kind = ? AND id = ?', [input.kind, String(input.data.id)]);
      if (oldRow) {
        const oldPayload = parseJson(oldRow.payload, {});
        if (oldPayload._importSourceHash === input.sourceHash) return jsonResponse({skipped: true});
        fail('หมายเลข ' + input.data.id + ' มีอยู่แล้ว ระบบจะไม่เขียนทับข้อมูลเดิม', 409);
      }
      let data = structuredClone(input.data);
      delete data._cloudRevision;
      if (input.kind === 'client' && !/^27\d{4}$/.test(data.id)) fail('Client ID ไม่ถูกต้อง');
      if (input.kind === 'request' && data.kind !== 'impartiality-meeting' && !/^(?:27\d{4}|\d{2}(?:0[1-9]|1[0-2])\d{3})$/.test(data.id)) {
        fail('เลขคำขอไม่ถูกต้อง');
      }
      if (input.kind === 'request') {
        const existingNumbers = new Set((await rows(db)).flatMap(r => Object.values(r.auditJobs || {}).map(j => j.number).filter(Boolean)));
        for (const job of Object.values(data.auditJobs || {})) {
          if (job.number) {
            if (existingNumbers.has(job.number)) fail('เลข Job ' + job.number + ' มีอยู่แล้ว ระบบจะไม่เขียนทับ', 409);
            existingNumbers.add(job.number);
          }
        }
      }
      await validateFiles(db, who, null, data);
      const accounts = await db.all('SELECT id, username FROM users WHERE disabled = 0');
      const map = Object.fromEntries(
        (Array.isArray(input.users) ? input.users : [])
          .map(x => [x.id, accounts.find(a => a.username.toLowerCase() === String(x.username || '').toLowerCase())?.id])
          .filter(([, id]) => id)
      );
      const remap = value => {
        if (Array.isArray(value)) return value.map(remap);
        if (value && typeof value === 'object') {
          return Object.fromEntries(
            Object.entries(value).map(([k, v]) => [
              k,
              k === 'createdById' || k === 'recipientId'
                ? map[v] || null
                : k === 'assignedUserIds' && Array.isArray(v)
                  ? v.map(id => map[id]).filter(Boolean)
                  : remap(v)
            ])
          );
        }
        return value;
      };
      data = remap(data);
      data._importSourceHash = input.sourceHash;
      data._importedAt = isoNow();
      data._importedBy = who.id;
      await db.run(
        'INSERT INTO records(kind, id, payload) VALUES(?, ?, ?)',
        [input.kind, String(data.id), JSON.stringify(data)]
      );
      const numbers = [];
      if (/^27\d{4}$/.test(data.id)) numbers.push([input.kind === 'client' ? 'client' : 'request', Number(data.id.slice(2))]);
      if (input.kind === 'request') {
        if (/^\d{7}$/.test(data.id)) numbers.push(['request:'+data.id.slice(0,4),Number(data.id.slice(4))]);
        for (const job of Object.values(data.auditJobs || {})) {
          if (/^2027-\d{4}$/.test(job.number || '')) numbers.push(['job', Number(job.number.slice(5))]);
        }
      }
      for (const [name, value] of numbers) {
        await db.run(
          'INSERT INTO sequences(name, value) VALUES(?, ?) ON CONFLICT(name) DO UPDATE SET value = max(sequences.value, excluded.value)',
          [name, value]
        );
      }
      await event(db, who, input.kind, data.id, 'legacy.imported', {sourceHash: input.sourceHash});
      return jsonResponse({imported: true});
    }

    if (action === 'user') {
      if (input.operation === 'password') await rate(request, db, 'password');
      const list = (await db.all('SELECT * FROM users WHERE disabled = 0')).map(row => ({
        ...row,
        role: publicUser(row).role,
        profile: parseJson(row.profile, {})
      }));
      const old = input.id ? list.find(x => x.id === input.id) : null;
      if (input.id && !old) fail('ไม่พบผู้ใช้', 404);
      const self = old?.id === who.id;
      if (!['password', 'avatar'].includes(input.operation) || !self) {
        P.assert('users', old ? 'edit' : 'create');
      }
      if (input.operation === 'password') {
        const oldPassword = String(input.oldPassword || '');
        if (!self || oldPassword.length > 128 || !validHash(oldPassword, old.salt, old.password_hash)) {
          fail('รหัสผ่านปัจจุบันไม่ถูกต้อง', 403);
        }
        validPassword(input.password);
        const salt = randomBytes(16).toString('hex');
        await db.run('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?', [hash(input.password, salt), salt, who.id]);
        await db.run('DELETE FROM sessions WHERE user_id = ?', [who.id]);
        return jsonResponse({ok: true});
      }
      if (input.operation === 'avatar') {
        if (!self && who.role !== 'Manager' && !['Staff', 'Auditor', 'Freelance'].includes(old.role)) {
          fail('เฉพาะ Manager แก้บัญชีนี้ได้', 403);
        }
        if (input.avatar !== null && (typeof input.avatar !== 'string' || input.avatar.length > 700000 || !/^data:image\/(png|jpeg|webp);base64,/.test(input.avatar))) {
          fail('รูปไม่ถูกต้อง');
        }
        const nextProfile = {...old.profile, avatar: input.avatar};
        await db.run('UPDATE users SET profile = ? WHERE id = ?', [JSON.stringify(nextProfile), old.id]);
        return jsonResponse({ok: true});
      }
      const creatingAdmin = who.role === 'Admin' && input.operation === 'create' && !old && input.role === 'Admin';
      if (who.role !== 'Manager' && !creatingAdmin && (!['Staff', 'Auditor', 'Freelance'].includes(input.role || old?.role) || (old && !['Staff', 'Auditor', 'Freelance'].includes(old.role)))) {
        fail('เฉพาะ Manager จัดการสิทธิ์ระดับนี้ได้', 403);
      }
      if (input.operation === 'remove') {
        if (self) fail('ไม่สามารถลบบัญชีตนเอง');
        if (old.role === 'Manager' && list.filter(x => x.role === 'Manager').length === 1) {
          fail('ต้องมี Manager อย่างน้อย 1 คน');
        }
        await db.run('UPDATE users SET disabled = 1 WHERE id = ?', [old.id]);
        await db.run('DELETE FROM sessions WHERE user_id = ?', [old.id]);
        await event(db, who, 'user', old.id, 'user.disabled');
        return jsonResponse({ok: true});
      }
      if (!['create', 'edit'].includes(input.operation)) fail('คำสั่งไม่ถูกต้อง');
      if (!/^[A-Za-z0-9._-]{2,50}$/.test(input.username || '') || !['Manager', 'Admin', 'Staff', 'Auditor', 'Freelance'].includes(input.role)) {
        fail('ชื่อผู้ใช้หรือสิทธิ์ไม่ถูกต้อง');
      }
      if (old?.role === 'Manager' && input.role !== 'Manager' && list.filter(x => x.role === 'Manager').length === 1) {
        fail('ต้องมี Manager อย่างน้อย 1 คน');
      }
      if (input.auditName && list.some(x => x.id !== old?.id && x.profile.auditName === input.auditName)) {
        fail('ชื่อนี้ผูกกับผู้ใช้อื่นแล้ว');
      }
      const profile = {
        ...old?.profile,
        auditorRole: input.role === 'Auditor',
        email: String(input.email || '').slice(0, 254),
        auditName: String(input.auditName || '').slice(0, 200)
      };
      if (!old && input.avatar) {
        if (typeof input.avatar !== 'string' || input.avatar.length > 700000 || !/^data:image\/(png|jpeg|webp);base64,/.test(input.avatar)) {
          fail('รูปไม่ถูกต้อง');
        }
        profile.avatar = input.avatar;
      }
      let passwordHash = old?.password_hash;
      let salt = old?.salt;
      if (!old || input.password) {
        validPassword(input.password);
        salt = randomBytes(16).toString('hex');
        passwordHash = hash(input.password, salt);
      }
      const id = old?.id || randomUUID();
      await db.run(
        `INSERT INTO users(id, username, role, password_hash, salt, profile) VALUES(?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           username = excluded.username,
           role = excluded.role,
           password_hash = excluded.password_hash,
           salt = excluded.salt,
           profile = excluded.profile`,
        [id, input.username, input.role === 'Auditor' ? 'Freelance' : input.role, passwordHash, salt, JSON.stringify(profile)]
      );
      if (old && (input.password || old.role !== input.role)) {
        await db.run('DELETE FROM sessions WHERE user_id = ?', [id]);
      }
      await event(db, who, 'user', id, old ? 'user.updated' : 'user.created');
      return jsonResponse({ok: true});
    }

    if (action === 'file-init') {
      if (!['requests', 'pack', 'impartiality', 'nc', 'reports'].some(m => P.can(m, 'edit') || P.can(m, 'create')) &&
          !(input.type === 'application/pdf' && (await rows(db)).some(r => !r.requestCancellation && Object.values(r.auditJobs || {}).some(j =>
            j.auditReport?.review?.reviewerId === who.id && j.auditReport.review.status === 'pending')))) {
        fail('ไม่มีสิทธิ์อัปโหลด', 403);
      }
      const name = String(input.name || 'file').slice(0, 180);
      const size = Number(input.size);
      const rawMime = String(input.type || '').trim();
      const mime = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(rawMime) ? rawMime.toLowerCase() : 'application/octet-stream';
      const pdf = /\.pdf$/i.test(name);
      const limit = pdf ? 100_000_000 : 20 * 1024 * 1024;
      if (!Number.isInteger(size) || size < 1 || size > limit || !/\.(pdf|png|jpe?g|webp|docx?|xlsx?|pptx?|txt|csv)$/i.test(name)) {
        fail(pdf ? 'รองรับไฟล์ PDF ไม่เกิน 100 MB' : 'รองรับไฟล์เอกสารหรือรูปภาพ ไม่เกิน 20 MB');
      }
      const id = randomUUID();
      const pathname = `gic/${who.id}/${id}/${name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      await db.run(
        'INSERT INTO files(id, owner_id, pathname, name, mime, size) VALUES(?, ?, ?, ?, ?, ?)',
        [id, who.id, pathname, name, mime, size]
      );
      return jsonResponse({id, pathname});
    }

    if (action === 'file-complete') {
      if (!isUuid(input.id)) fail('ไม่พบไฟล์', 404);
      const f = await db.first('SELECT * FROM files WHERE id = ? AND owner_id = ?', [input.id, who.id]);
      if (!f) fail('ไม่พบไฟล์', 404);
      const info = await headStoredFile(env, f.pathname);
      if (!info || info.size !== Number(f.size)) fail('ขนาดไฟล์ไม่ตรงกับที่อัปโหลด');
      const completed = await db.run('UPDATE files SET verified = 1 WHERE id = ?', [f.id]);
      if (!completed.changes) fail('งานถูกรีเซ็ตแล้ว กรุณาโหลดหน้าใหม่', 409);
      return jsonResponse({_gicFile: f.id, name: f.name, type: f.mime, size: Number(f.size), lastModified: Date.now()});
    }

    if (action === 'file') {
      const id = url.searchParams.get('id');
      if (!isUuid(id)) fail('ไม่พบไฟล์', 404);
      const f = await db.first('SELECT * FROM files WHERE id = ? AND verified = 1', [id]);
      if (!f) fail('ไม่พบไฟล์', 404);
      const records = (await rows(db)).flatMap(r => [visible(r,P),inboxRecord(r,ctx,who)]).filter(Boolean);
      if (!records.some(r => refs(r).has(id))) fail('ไม่มีสิทธิ์เปิดไฟล์นี้', 403);
      const file = await getStoredFile(env, f.pathname);
      if (!file || file.statusCode !== 200 || !file.stream) fail('ไม่พบไฟล์', 404);
      const inline = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(f.mime);
      return new Response(file.stream, {
        status: 200,
        headers: apiHeaders({
          'Content-Type': inline ? f.mime : 'application/octet-stream',
          'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
          'Content-Security-Policy': 'sandbox'
        })
      });
    }

    fail('ไม่พบคำสั่ง', 404);
  } catch (e) {
    const status = e.status || (isUniqueConstraintError(e) ? 409 : 500);
    if (status === 500) {
      console.error(JSON.stringify({message: 'GIC API error', code: e.code || e.name, error: e.message}));
    }
    return jsonResponse({
      error: status === 500
        ? 'บันทึกหรือโหลดจากเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่'
        : isUniqueConstraintError(e)
          ? 'ข้อมูลนี้มีอยู่แล้ว'
          : e.message
    }, status);
  }
}
