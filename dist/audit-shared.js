(()=>{
// Only these controls are shared between standards of the same request.
function key(node){const d=node?.dataset||{};if(['audit-contact-email','audit-travel','audit-start','audit-end','audit-start-time','audit-end-time'].includes(d.field))return 'field:'+d.field;if(['audit-method','audit-mode'].includes(d.group))return 'group:'+d.group;if(/^(Observer|Technical) \d+$/.test(d.auditRole||d.auditStar||d.auditMulti||''))return null;if(d.auditRole)return 'team:'+d.auditRole;if(d.auditStar)return 'star:'+d.auditStar;if(d.auditMulti)return 'multi:'+d.auditMulti;return null;}
function controls(entry,k){return [...entry.form.querySelectorAll('input,select,textarea')].filter(n=>key(n)===k);}
function copy(entries,source,node){const k=key(node);if(!k)return [];source.sharedOverrides||=new Set();if(source!==entries[0]){source.sharedOverrides.add(k);return [];}
 const originals=controls(source,k),changed=[];
 for(const target of entries.slice(1)){if(target.saved||target.sharedOverrides?.has(k))continue;const inputs=controls(target,k);let edited=false;
 inputs.forEach((input,i)=>{const origin=originals[i];if(!origin)return;const prop=['checkbox','radio'].includes(input.type)?'checked':'value';if(input[prop]!==origin[prop]){input[prop]=origin[prop];edited=true;}});
 if(edited)changed.push(target);
 }
 return changed;
}
const api={key,copy};if(typeof window!=='undefined')window.GicAuditShared=api;if(typeof module!=='undefined')module.exports=api;
})();
