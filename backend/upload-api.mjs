import {actor, checkOrigin, jsonResponse} from './gic-api.mjs';
import {createDb, isoOffset} from './d1-db.mjs';
import {fail} from './policy.mjs';
import {presignPut, r2Config} from './r2.mjs';

export async function handleUploadApi(request, env) {
  try {
    if (request.method !== 'POST' && request.method !== 'PUT') {
      return jsonResponse({error: 'Method not allowed'}, 405);
    }
    checkOrigin(request, env);
    const db = createDb(env.DB);
    const user = await actor(request, db);
    const cutoff = isoOffset(-3600_000);

    if (request.method === 'POST') {
      const body = (await request.json().catch(() => null)) || {};
      const pathname = String(body.pathname || '');
      if (!pathname) fail('Upload not authorized', 403);
      const f = await db.first(
        'SELECT * FROM files WHERE pathname = ? AND owner_id = ? AND verified = 0 AND created_at > ?',
        [pathname, user.id, cutoff]
      );
      if (!f) fail('Upload not authorized', 403);

      // Prefer native R2 binding on Cloudflare Workers (no S3 keys or CORS required)
      if (env.BUCKET) {
        return jsonResponse({
          url: '/api/upload?pathname=' + encodeURIComponent(f.pathname),
          method: 'PUT',
          headers: {'Content-Type': f.mime || 'application/octet-stream'}
        });
      }

      const signed = presignPut({
        key: f.pathname,
        contentLength: Number(f.size),
        contentType: f.mime || 'application/octet-stream',
        expiresIn: 900,
        config: r2Config(env)
      });
      return jsonResponse(signed);
    }

    // PUT /api/upload?pathname=... streams the file directly into the R2 binding
    if (!env.BUCKET) fail('R2 bucket binding is not configured', 500);
    const url = new URL(request.url);
    const pathname = String(url.searchParams.get('pathname') || '');
    if (!pathname) fail('Upload not authorized', 403);
    const f = await db.first(
      'SELECT * FROM files WHERE pathname = ? AND owner_id = ? AND verified = 0 AND created_at > ?',
      [pathname, user.id, cutoff]
    );
    if (!f) fail('Upload not authorized', 403);
    const contentLengthHeader = request.headers.get('content-length');
    if (contentLengthHeader !== null && Number(contentLengthHeader) !== Number(f.size)) {
      fail('ขนาดไฟล์ไม่ตรงกับที่แจ้งไว้', 400);
    }
    if (!request.body) fail('ไม่พบเนื้อหาไฟล์', 400);

    await env.BUCKET.put(f.pathname, request.body, {
      httpMetadata: {contentType: f.mime || 'application/octet-stream'}
    });
    // A PUT can finish after Reset committed and deleted its key. The ID
    // and path are server-generated and are never reused for another job.
    if (!await db.first('SELECT 1 FROM files WHERE id=? AND pathname=?', [f.id, f.pathname])) {
      try {
        await env.BUCKET.delete(f.pathname);
      } catch {
        await db.raw.batch([
          db.raw.prepare(`INSERT OR IGNORE INTO job_file_cleanup(pathname,generation)
            SELECT ?,revision FROM settings WHERE key='job-reset'`).bind(f.pathname),
          db.raw.prepare(`UPDATE settings SET payload='{"pending":true}' WHERE key='job-reset'`)
        ]);
      }
      fail('งานถูกรีเซ็ตระหว่างอัปโหลด กรุณาโหลดหน้าใหม่', 409);
    }
    return jsonResponse({ok: true});
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) {
      console.error(JSON.stringify({message: 'GIC upload error', code: e.code || e.name, error: e.message}));
    }
    return jsonResponse({
      error: status === 500 ? 'ไม่สามารถเตรียมการอัปโหลดไฟล์ได้' : e.message
    }, status);
  }
}
