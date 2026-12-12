export function countBell({ approvals = [], decisions = [], unreadNotices = 0, unreadNoticesByPending = {} } = {}) {
  const pending = new Set([...approvals, ...decisions].map(item => item.id).filter(Boolean));
  let total = pending.size + unreadNotices;
  for (const id of pending) total -= unreadNoticesByPending[id] || 0;
  return total;
}
