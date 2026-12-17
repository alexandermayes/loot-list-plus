import { type ClassValue, clsx } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// Every key of theme.extend.fontSize in tailwind.config.js. tailwind-merge only
// knows Tailwind's own names, so an unlisted `text-12` reads as a text colour
// and is dropped beside a real one. The list is a copy because importing the
// config would pull it into the client bundle; lib/__tests__/utils.test.ts fails
// when a size from the config is missing here.
const FONT_SIZES = [
  "xs", "sm", "base", "md", "lg", "xl", "2xl", "3xl", "4xl", "5xl",
  "11", "12", "13", "14", "15", "16", "18", "20", "24", "28", "32",
  "40", "42", "44", "48", "56", "64", "72", "80",
]

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: FONT_SIZES }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
