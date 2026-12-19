/**
 * Tidies the dots in a person's name as it is typed on registration or edit.
 *
 * Names here are written in capitals with the initials last, and are often typed with a dot where a space belongs:
 * "JOHN SAMUEL.J" and "JAISHNAVI P.M" should be "JOHN SAMUEL J" and "JAISHNAVI P M". A dot is replaced by a space only
 * when it joins a word to a single-letter initial (or one initial to the next, with no dot after the last one).
 *
 * Everything else is left exactly as typed, so a real name is never rewritten by a guess:
 * - initials written the usual way: "A.K. KUMAR", "S. SIVA", "S.";
 * - a dot before a longer word: "S.SIVA", "RAJ.KUMAR" (the person fixes those by hand);
 * - spacing and letter case.
 */

const LETTER = String.raw`\p{L}`
/** A word of two or more letters ("SAMUEL"); hyphens and apostrophes stay inside it ("ANNA-MARIE", "O'NEIL"). */
const WORD = `${LETTER}[${LETTER}'’-]+`

/** A word glued to initials by dots: "SAMUEL.J", "SAMUEL.J.K", "SAMUEL.J." (a trailing dot is kept). */
const WORD_THEN_INITIALS = new RegExp(`^${WORD}(?:\\.${LETTER})+\\.?$`, 'u')
/** Initials with a dot between them but none after the last: "P.M". ("A.K." is the usual way, and is not touched.) */
const BARE_INITIALS = new RegExp(`^${LETTER}(?:\\.${LETTER})+$`, 'u')
/** A dot straight before a single letter that ends the token or is itself followed by a dot. */
const DOT_BEFORE_INITIAL = new RegExp(`(.)\\.(?=${LETTER}(?:\\.|$))`, 'gu')

function tidyToken(token: string): string {
  if (!token.includes('.')) return token
  if (!WORD_THEN_INITIALS.test(token) && !BARE_INITIALS.test(token)) return token
  return token.replace(DOT_BEFORE_INITIAL, '$1 ')
}

export function tidyPersonName(name: string): string {
  return name.replace(/\S+/g, tidyToken)
}
