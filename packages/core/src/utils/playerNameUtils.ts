/**
 * Player name formatting utilities.
 *
 * Works with both the legacy single `name` field and the new
 * `first_name` / `last_name` columns. Always falls back gracefully.
 */

export interface PlayerNameFields {
  name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
}

/**
 * Returns the player's full display name.
 * Prefers first_name + last_name when available, falls back to name.
 *
 * @example formatPlayerName(player) // "Brick Street"
 */
export function formatPlayerName(player: PlayerNameFields): string {
  if (player.first_name && player.last_name) {
    return `${player.first_name} ${player.last_name}`;
  }
  if (player.first_name) return player.first_name;
  return player.name ?? '';
}

/**
 * Returns "First Initial. Last Name" — ideal for tight UI spaces.
 * Falls back to full name if last name unavailable.
 *
 * @example formatPlayerNameShort(player) // "B. Street"
 */
export function formatPlayerNameShort(player: PlayerNameFields): string {
  const first = player.first_name ?? splitFirst(player.name ?? '');
  const last  = player.last_name  ?? splitLast(player.name ?? '');
  if (first && last) return `${first[0].toUpperCase()}. ${last}`;
  return formatPlayerName(player);
}

/**
 * Returns just the first name.
 *
 * @example formatPlayerFirstName(player) // "Brick"
 */
export function formatPlayerFirstName(player: PlayerNameFields): string {
  return player.first_name ?? splitFirst(player.name ?? '') ?? player.name ?? '';
}

/**
 * Returns just the last name.
 *
 * @example formatPlayerLastName(player) // "Street"
 */
export function formatPlayerLastName(player: PlayerNameFields): string {
  return player.last_name ?? splitLast(player.name ?? '') ?? '';
}

// ── Internal helpers ─────────────────────────────────────────────────────────

function splitFirst(name: string): string {
  return name.split(' ')[0] ?? '';
}

function splitLast(name: string): string {
  const parts = name.trim().split(' ');
  return parts.length > 1 ? parts.slice(1).join(' ') : '';
}
