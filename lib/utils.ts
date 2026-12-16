import { type ClassValue, clsx } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// tailwind-merge only knows Tailwind's own names. Without these it reads
// `text-11` as a text colour, so `text-11` after `text-primary-foreground`
// dropped the colour (white label on a white button) and `text-20` before
// `text-foreground` dropped the size. lib/__tests__/utils.test.ts checks the
// lists against tailwind.config.js.
export const CUSTOM_FONT_SIZES = [
  'md', '11', '12', '13', '14', '15', '16', '18', '20', '24', '28', '32',
  '40', '42', '44', '48', '56', '64', '72', '80',
]
export const CUSTOM_RADII = ['pill-sm', 'pill', 'pill-lg']
export const CUSTOM_SHADOWS = ['glow-accent', 'glow-success', 'glow-error']

const twMerge = extendTailwindMerge({
  extend: {
    theme: { text: CUSTOM_FONT_SIZES, radius: CUSTOM_RADII, shadow: CUSTOM_SHADOWS },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
