const fs=require('fs'),assert=require('assert'),path=require('path');
const dir=path.join(__dirname,'../dist'),read=n=>fs.readFileSync(path.join(dir,n),'utf8');
const shared=read('document-typography.css'),ui=read('fonts.css');
const roots=[...new Set(shared.match(/\.(?:paper|[a-z]+-(?:sheet|page|print-page))(?![a-z-])/g))];
for(const root of roots)assert(ui.includes(root),'UI font exclusion missing '+root);
assert(ui.includes('body :where('),'UI typography must not override document typography by specificity');
for(const n of fs.readdirSync(dir).filter(n=>n.endsWith('.css'))){
 const css=read(n);if(n!=='document-typography.css')assert(!/@font-face\{[^}]*font-family:GICDocumentThai/.test(css),'Duplicate document font definition in '+n);
}
for(const style of ['Regular','Bold','Italic','BoldItalic'])assert(shared.includes('THSarabunNew'+style+'.ttf'));
for(const n of fs.readdirSync(dir).filter(n=>n.endsWith('.js'))){
 for(const m of read(n).matchAll(/href=\\?"(audit-[a-z-]+\.css)\?v=\d+/g))assert(read(m[1]).includes('document-typography.css'),'Print stylesheet missing shared font: '+m[1]);
}
console.log('Document font coverage, print imports, and UI isolation passed');
