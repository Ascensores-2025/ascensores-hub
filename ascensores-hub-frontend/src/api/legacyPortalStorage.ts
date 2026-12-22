export function clearLegacyPortalStorage(
  local?: Pick<Storage, 'length' | 'key' | 'removeItem'>,
  tab?: Pick<Storage, 'removeItem'>,
) {
  try {
    const storage = local ?? window.localStorage;
    for (let i = storage.length - 1; i >= 0; i -= 1) {
      const key = storage.key(i);
      if (key?.startsWith('ascensoresHub.demo.')) storage.removeItem(key);
    }
  } catch {
    // Storage may be unavailable under the browser's privacy settings.
  }
  try {
    (tab ?? window.sessionStorage).removeItem('ascensoresHub.api.token');
  } catch {
    // Try each storage independently.
  }
}
