/**
 * Player name formatting utilities (mobile JS mirror of packages/core).
 * Always falls back gracefully to the legacy `name` field.
 */

/**
 * Returns the player's full display name.
 * Prefers first_name + last_name when available, falls back to name.
 *
 * @param {object} player - Object with name, first_name, last_name fields
 * @returns {string}
 */
export function formatPlayerName(player) {
  if (!player) return '';
  if (player.first_name && player.last_name) return `${player.first_name} ${player.last_name}`;
  if (player.first_name) return player.first_name;
  return player.name || '';
}

/**
 * Returns "First Initial. Last Name" — ideal for tight UI spaces.
 * Falls back to full name if last name unavailable.
 *
 * @param {object} player
 * @returns {string}
 */
export function formatPlayerNameShort(player) {
  if (!player) return '';
  const first = player.first_name || (player.name || '').split(' ')[0] || '';
  const last = player.last_name || splitLast(player.name || '');
  if (first && last) return `${first[0].toUpperCase()}. ${last}`;
  return formatPlayerName(player);
}

/**
 * Returns just the first name.
 *
 * @param {object} player
 * @returns {string}
 */
export function formatPlayerFirstName(player) {
  if (!player) return '';
  return player.first_name || (player.name || '').split(' ')[0] || player.name || '';
}

function splitLast(name) {
  const parts = name.trim().split(' ');
  return parts.length > 1 ? parts.slice(1).join(' ') : '';
}
