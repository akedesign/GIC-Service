import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const scripts=['audit-people.js','audit-assignment-notifications.js'].map(name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8'));
// Reuse the browser's recipient matching and identity format so read receipts agree.
export function assignmentNotificationIds(records,actor,contacts){
 const scope={window:{GicAccounts:{current:()=>actor,auditContacts:()=>contacts}},GicCloud:{cacheGet:()=>null},GicPlanNotifications:{READ_KEY:''}};
 vm.createContext(scope);
 for(const script of scripts){vm.runInContext(script,scope);Object.assign(scope,scope.window);}
 return new Set(scope.window.GicAssignmentNotifications.collect(records,actor).map(item=>item.id));
}
