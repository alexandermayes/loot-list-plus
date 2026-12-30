/**
 * Character name rules, shared by the create and edit character routes and
 * the create dialog.
 *
 * WoW Classic characters have one name. WoW Forever characters have a first
 * and a last name, and the game and the addon write them with a space
 * between: "Asha Brightvale". Each name is 2 to 12 letters, accents allowed.
 *
 * A character is not tied to a game (it can exist before it joins a guild),
 * so one or two names are accepted for every character.
 */

const MIN_LETTERS = 2
const MAX_LETTERS = 12

export type CharacterNameResult =
  | { valid: true; formatted: string }
  | { valid: false; error: string }

/** First letter uppercase, the rest lowercase, as the game does. */
function capitalize(part: string): string {
  const first = part.charAt(0)
  const upper = first.toUpperCase()
  // Some letters grow when uppercased (ß becomes SS): keep those as typed.
  return (upper.length > 1 ? first : upper) + part.slice(1).toLowerCase()
}

export function validateCharacterName(name: unknown): CharacterNameResult {
  if (typeof name !== 'string' || !name.trim()) {
    return { valid: false, error: 'Character name is required' }
  }

  // NFC: some keyboards and pastes send é as two characters, e plus an accent.
  const parts = name.normalize('NFC').trim().split(/\s+/)

  if (parts.some(part => !/^\p{L}+$/u.test(part))) {
    return { valid: false, error: 'Character name can only contain letters' }
  }
  if (parts.length > 2) {
    return { valid: false, error: 'Enter a first name and a last name only' }
  }

  const twoNames = parts.length === 2
  if (parts.some(part => part.length < MIN_LETTERS)) {
    return {
      valid: false,
      error: twoNames
        ? `First and last name must each be at least ${MIN_LETTERS} letters`
        : `Character name must be at least ${MIN_LETTERS} characters`,
    }
  }
  if (parts.some(part => part.length > MAX_LETTERS)) {
    return {
      valid: false,
      error: twoNames
        ? `First and last name must each be ${MAX_LETTERS} letters or less`
        : `Character name must be ${MAX_LETTERS} characters or less`,
    }
  }

  return { valid: true, formatted: parts.map(capitalize).join(' ') }
}
