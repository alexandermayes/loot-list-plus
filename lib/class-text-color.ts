/**
 * A WoW class (or spec) colour made safe to use for text.
 *
 * Class colours were picked for dark backgrounds: on the light theme Priest
 * white is invisible and Rogue yellow nearly so, while Shaman blue is too dark for
 * small text on a dark card. This keeps the hue and holds the lightness between
 * `--class-text-min-l` and `--class-text-max-l` (app/globals.css).
 *
 * Use it for text only. Icons, dots and borders keep the real colour. A browser
 * without relative colour syntax drops the value and the text inherits the
 * normal foreground, which is readable on both themes.
 */
export function classTextColor(hex: string | null | undefined): string | undefined {
  if (!hex) return undefined
  return `oklch(from ${hex} clamp(var(--class-text-min-l), l, var(--class-text-max-l)) c h)`
}
