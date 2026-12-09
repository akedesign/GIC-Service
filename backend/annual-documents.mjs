import {formatted} from '../dist/company-options.mjs';

const yearFormat = new Intl.DateTimeFormat('en-US-u-ca-buddhist', {
  timeZone: 'Asia/Bangkok', year: '2-digit'
});

export function annualKey(now) {
  return 'impartiality:' + yearFormat.formatToParts(new Date(now)).find(p => p.type === 'year').value;
}

function issued(record) {
  const numbers = new Set();
  if (record?.kind === 'impartiality-meeting') numbers.add(record.documentNumber);
  for (const group of Object.values(record?.impartialityDocuments || {}))
    for (const doc of Object.values(group.people || {})) if (doc.issued) numbers.add(doc.number);
  for (const submission of Object.values(record?.impartialitySubmissions || {}))
    for (const row of submission.rows || []) numbers.add(row.number);
  numbers.delete(undefined);
  return numbers;
}

export function highestIssued(records, key) {
  const prefix = 'ส-' + key.slice(-2) + '-';
  let high = 0;
  for (const record of records)
    for (const number of issued(record))
      if (typeof number === 'string' && number.startsWith(prefix) && /^\d{5}$/.test(number.slice(prefix.length)))
        high = Math.max(high, Number(number.slice(prefix.length)));
  return high;
}

// The browser supplies provisional numbers. Reserve the final block once across all sessions.
export async function assignIssuedNumbers(db, before, next, records, now) {
  const prior = issued(before);
  const additions = [...issued(next)].filter(number => !prior.has(number));
  if (!additions.length) return;
  const key = annualKey(now);
  const high = highestIssued(records, key);
  const count = additions.length;
  const allocation = await db.first(
    `INSERT INTO sequences(name,value) SELECT ?,? + ? WHERE ? + ? <= 99999
     ON CONFLICT(name) DO UPDATE SET value=max(sequences.value,?) + ?
     WHERE max(sequences.value,?) + ? <= 99999 RETURNING value`,
    [key,high,count,high,count,high,count,high,count]
  );
  if (!allocation) throw Object.assign(Error('เลขหนังสือประจำปีเต็มแล้ว'), {status:409});
  const assigned = new Map(additions.map((n,i) => [n,formatted(key,allocation.value-count+i+1)]));
  const replace = n => assigned.get(n) ?? n;
  function updateFields(fields) {
    for (const name of Object.keys(fields || {}))
      if (name.endsWith('_documentNumber')) fields[name] = replace(fields[name]);
  }
  if (next.kind === 'impartiality-meeting') {
    next.documentNumber = replace(next.documentNumber);
    if (next.row) next.row.number = next.documentNumber;
    updateFields(next.fields);
  }
  for (const group of Object.values(next.impartialityDocuments || {}))
    for (const doc of Object.values(group.people || {}))
      if (doc.issued || next.kind === 'impartiality-meeting') doc.number = replace(doc.number);
  for (const submission of Object.values(next.impartialitySubmissions || {}))
    for (const row of submission.rows || []) {
      row.number = replace(row.number);
      updateFields(row.document?.fields);
    }
}
