import {createAssignmentWindow} from './generated/shared-modules.mjs';

// Reuse the browser's recipient matching and identity format so read receipts agree.
export function assignmentNotificationIds(records, actor, contacts) {
  const win = createAssignmentWindow(actor, contacts);
  return new Set(win.GicAssignmentNotifications.collect(records, actor).map(item => item.id));
}
