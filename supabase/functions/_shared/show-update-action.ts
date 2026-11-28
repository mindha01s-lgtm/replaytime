// Shared-backend sites may ship independently; both names use the same admin-only handler.
export function isShowSaveAction(action: string): boolean {
  return action === 'upsert_active_show' || action === 'update_active_show';
}