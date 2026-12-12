const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const GicNCFlow = require('../dist/nc-routing.js');

const source = fs.readFileSync('dist/audit-status.js', 'utf8');
const counts = source.match(/function findingCounts\(job\)\{[\s\S]*?\n  \}/)[0];
const findingCounts = vm.runInNewContext('(' + counts + ')', { GicNCFlow });

function check(document, expected) {
  const { majorCount, minorCount, ofiCount } = findingCounts({ auditMajorNC: document });
  assert.deepEqual([majorCount, minorCount, ofiCount], expected);
}

const ofi = { items: ['ข้อเสนอแรก', '', '  ', 'ข้อเสนอที่สอง', null] };
const major = { fields: { severity: 'major' } };
const minor = { fields: { severity: 'minor' } };
check({ reportMode: 'findings', reports: [major], ofi }, [1, 0, 2]);
check({ reportMode: 'findings', reports: [minor, major, minor], ofi }, [1, 2, 2]);
check({ fields: minor.fields, ofi }, [0, 1, 2]);
check({ reportMode: 'none', ofi }, [0, 0, 2]);
check({ ofi }, [0, 0, 2]);
check({ reports: [major, minor] }, [1, 1, 0]);
console.log('PASS: OFI counts alongside findings, legacy jobs, blank rows and OFI-only jobs');
