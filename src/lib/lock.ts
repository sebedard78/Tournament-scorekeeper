/**
 * The setup PIN.
 *
 * A device that joins by scanning a tournament code has no business having its
 * tournament number or token changed by whoever is holding it, so its Setup
 * screen asks for the PIN first. Only the hash travels — in the stored settings
 * and in the link the code carries — so the code itself never spells the PIN
 * out.
 *
 * This is a guard against a curious thumb at the scoring table, not a secret:
 * the hash is in the code, and a four-digit PIN can be tried until it matches.
 */

export const PIN_PATTERN = /^\d{4,8}$/;

export async function hashPin(pin: string): Promise<string> {
  const value = `ringer:${pin.trim()}`;
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const bytes = new TextEncoder().encode(value);
    const digest = await subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  }

  // Served over plain http there is no SubtleCrypto; a weaker hash is still
  // better than storing the PIN itself.
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `fnv${hash.toString(16)}`;
}

export async function pinMatches(pin: string, hash: string): Promise<boolean> {
  if (!hash) return true;
  return (await hashPin(pin)) === hash;
}
