import {actor, checkOrigin} from './gic.js';
import {db} from '../backend/db.mjs';
import {fail} from '../backend/policy.mjs';
import {presignPut} from '../backend/r2.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    if (req.method !== 'POST') return res.status(405).json({error: 'Method not allowed'});
    checkOrigin(req);
    const user = await actor(req);
    const pathname = String(req.body?.pathname || '');
    if (!pathname) fail('Upload not authorized', 403);
    const f = (await db().query(
      "SELECT * FROM gic.files WHERE pathname=$1 AND owner_id=$2 AND NOT verified AND created_at>now()-interval '1 hour'",
      [pathname, user.id]
    )).rows[0];
    if (!f) fail('Upload not authorized', 403);
    const signed = presignPut({
      key: f.pathname,
      contentLength: Number(f.size),
      contentType: f.mime || 'application/octet-stream',
      expiresIn: 900
    });
    return res.json(signed);
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error('GIC upload error', e.code || e.name, e.message);
    return res.status(status).json({error: status === 500 ? 'ไม่สามารถเตรียมการอัปโหลดไฟล์ได้' : e.message});
  }
}
