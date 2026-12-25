/**
 * Cross-module background vault index synchronization helper.
 * Broadcasts index updates across active components (Direct PDF Vault, TLM Studio,
 * Question Generator, Student Practice, Resource Library) and open browser tabs.
 */

export const VAULT_INDEX_UPDATED_EVENT = 'sahayata-vault-index-updated';
const VAULT_INDEX_STORAGE_KEY = 'sahayata_vault_index_rev';

export interface VaultIndexUpdateDetail {
  source?: string;
  status?: string;
  timestamp: number;
}

export function notifyVaultIndexUpdated(detail?: { source?: string; status?: string }): void {
  if (typeof window === 'undefined') return;
  const payload: VaultIndexUpdateDetail = {
    source: detail?.source,
    status: detail?.status,
    timestamp: Date.now(),
  };
  try {
    window.localStorage.setItem(VAULT_INDEX_STORAGE_KEY, String(payload.timestamp));
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent<VaultIndexUpdateDetail>(VAULT_INDEX_UPDATED_EVENT, { detail: payload }));
}

export function subscribeVaultIndexUpdates(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let lastTrigger = 0;
  const trigger = () => {
    const now = Date.now();
    if (now - lastTrigger < 250) return;
    lastTrigger = now;
    handler();
  };

  const onStorage = (ev: StorageEvent) => {
    if (ev.key === VAULT_INDEX_STORAGE_KEY) {
      trigger();
    }
  };

  window.addEventListener(VAULT_INDEX_UPDATED_EVENT, trigger);
  window.addEventListener('storage', onStorage);

  return () => {
    window.removeEventListener(VAULT_INDEX_UPDATED_EVENT, trigger);
    window.removeEventListener('storage', onStorage);
  };
}
