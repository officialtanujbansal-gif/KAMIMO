export const VAULT_STASH_EVENT = "atheneum:open-vault-stash";

export function openVaultStash() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(VAULT_STASH_EVENT));
  }
}
