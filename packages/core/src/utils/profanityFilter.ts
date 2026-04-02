/**
 * Profanity filter utility for validating team names and other user-generated content.
 * Uses a simple blocked word list approach with common vulgar terms.
 *
 * IMPORTANT: A parallel word list exists in update_team_name_by_captain.sql (the SQL
 * function acts as the authoritative backend check). Keep both lists in sync when adding
 * or removing words.
 */

// Common profanity and vulgar terms to block
const BLOCKED_WORDS = [
  // Common English profanity
  'fuck', 'shit', 'ass', 'bitch', 'damn', 'hell',
  'crap', 'piss', 'dick', 'cock', 'pussy', 'tits',
  'bastard', 'whore', 'slut', 'cunt', 'nigga', 'nigger',
  'retard', 'fag', 'faggot', 'dyke', 'kike', 'spic',
  'chink', 'gook', 'wetback', 'tranny', 'shemale',
  'motherfucker', 'asshole', 'dumbass', 'jackass',
  'bullshit', 'clusterfuck', 'fubar', 'wanker',
  'twat', 'bollocks', 'bugger', 'arsed', 'knob',
  'tosser', 'git', 'wank', 'shag', 'bollock',
  'arse', 'prick', 'minger', 'slag', 'tart',
  // Variations with numbers/symbols replacing letters
  'f4ck', 'sh1t', 'a$$', 'b1tch', 'd1ck', 'c0ck',
  'p$$y', 't1ts', 'fuk', 'fuc', 'fuuk', 'phuck',
  'sheit', 'sheeeit', 'azz', 'a$s', '@ss',
  'beotch', 'bich', 'bytch', 'dyck', 'cok',
  'kock', 'kok', 'pu$$y', 'pussee', 'titties',
  'tiddies', 'boobies', 'nigg', 'nig', 'ret4rd',
  // Drugs/alcohol references
  'weed', 'marijuana', 'cocaine', 'meth', 'heroin',
  'crack', 'bong', 'blunt', 'joint', 'dope',
  // Sexual references
  'sex', 'penis', 'vagina', 'boobs', 'tits',
  'anal', 'oral', 'blowjob', 'handjob', 'rimjob',
  'creampie', 'bukkake', 'facial', 'cum', 'jizz',
  'sperm', 'erect', 'horny', 'rape', 'molest',
  // Violence references
  'kill', 'murder', 'death', 'die', 'suicide',
  'shoot', 'stab', 'bomb', 'terrorist', 'hitler',
  'nazi', 'kkk', 'klan',
  // Body parts (when used offensively)
  'nuts', 'balls', 'scrotum', 'testicles',
];

// Common character substitutions that people use to bypass filters.
// Note: spaces and word-separating punctuation are NOT stripped so that
// word-boundary matching in validateProfanity still works correctly.
const CHAR_SUBSTITUTIONS: Record<string, string> = {
  '0': 'o',
  '1': 'i', 'l': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '6': 'g',
  '7': 't',
  '8': 'b',
  '9': 'g',
  '@': 'a',
  '$': 's',
  '€': 'e',
  '£': 'l',
  '+': 't',
  '#': 'h',
  '!': 'i',
  '¡': 'i',
  '¢': 'c',
  '§': 's',
  '¶': 'p',
  '°': 'o',
  '*': ' ', '_': ' ', '-': ' ', '.': ' ', ',': ' ',
  '/': ' ', '\\': ' ',
};

/**
 * Normalize text by removing/replacing common substitutions
 */
function normalizeText(text: string): string {
  let normalized = text.toLowerCase();
  
  // Replace character substitutions
  for (const [char, replacement] of Object.entries(CHAR_SUBSTITUTIONS)) {
    normalized = normalized.split(char).join(replacement);
  }
  
  // Remove repeated characters (e.g., "fuuuck" -> "fuck")
  normalized = normalized.replace(/(.)\1{2,}/g, '$1$1');
  
  return normalized;
}

/**
 * Check if text contains any blocked words.
 * Uses word-boundary matching (\b) to avoid false positives from blocked words
 * appearing inside legitimate words (e.g. "kill" inside "skills").
 * @returns Object with isValid flag and message if blocked
 */
export function validateProfanity(text: string): { isValid: boolean; message?: string } {
  if (!text || text.trim().length === 0) {
    return { isValid: true };
  }

  const normalized = normalizeText(text);

  for (const word of BLOCKED_WORDS) {
    // \b ensures we only match at a word boundary (start of word or after non-word char)
    if (new RegExp(`\\b${word}`, 'i').test(normalized)) {
      return {
        isValid: false,
        message: `Team name contains inappropriate language. Please choose a different name.`,
      };
    }
  }

  return { isValid: true };
}

/**
 * Simple boolean check for profanity
 */
export function containsProfanity(text: string): boolean {
  return !validateProfanity(text).isValid;
}

/**
 * Clean a string by replacing profanity (and any trailing word characters) with asterisks.
 * Operates on the original text using word-boundary matching — does not attempt to
 * reverse leet-speak substitutions.
 */
export function cleanProfanity(text: string): string {
  if (!text) return text;

  let cleaned = text;
  for (const word of BLOCKED_WORDS) {
    // Match the blocked word at a word boundary followed by any trailing word chars
    const regex = new RegExp(`\\b${word}\\w*`, 'gi');
    cleaned = cleaned.replace(regex, (match) => '*'.repeat(match.length));
  }

  return cleaned;
}

export default {
  validateProfanity,
  containsProfanity,
  cleanProfanity,
};
