export function parseJson(value, fallback = null) {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value.replaceAll('นางสาวปาริจัตร สมรูป','นางสาวปาริฉัตร สมรูป'));
  } catch {
    return fallback;
  }
}

export function isoNow() {
  return new Date().toISOString();
}

export function isoOffset(ms) {
  return new Date(Date.now() + ms).toISOString();
}

export function createDb(d1) {
  if (!d1 || typeof d1.prepare !== 'function') {
    throw new Error('Cloudflare D1 binding (DB) is not configured');
  }
  const bind = (sql, params = []) => (params.length ? d1.prepare(sql).bind(...params) : d1.prepare(sql));
  return {
    raw: d1,
    async all(sql, params = []) {
      const result = await bind(sql, params).all();
      return result.results || [];
    },
    async first(sql, params = []) {
      return await bind(sql, params).first();
    },
    async run(sql, params = []) {
      const result = await bind(sql, params).run();
      return {
        changes: Number(result.meta?.changes || 0),
        meta: result.meta || {}
      };
    }
  };
}

export function isUniqueConstraintError(err) {
  const msg = String(err?.message || '');
  return err?.code === '23505' || /UNIQUE constraint failed/i.test(msg);
}
