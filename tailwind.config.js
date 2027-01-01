const plugin = require("tailwindcss/plugin")

// The focus ring is for keyboard users only. Browsers match :focus-visible on
// every clicked text field and select, so the variant also checks that a
// pointer was not used last (lib/input-modality.ts sets the attribute).
// :where() keeps the specificity the same as Tailwind's own variant.
const NOT_POINTER = ':where(html:not([data-input-modality="pointer"]))'

const keyboardFocus = plugin(({ addVariant }) => {
  // Replaces Tailwind's built-in focus-visible, so every use of it follows the rule.
  addVariant("focus-visible", `${NOT_POINTER} &:focus-visible`)
  // For a wrapper that draws the focus state of the field inside it.
  addVariant("focus-visible-within", `${NOT_POINTER} &:focus-within`)
})

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      // Typography - Poppins as default
      fontFamily: {
        sans: ["var(--font-poppins)", "system-ui", "sans-serif"],
        poppins: ["var(--font-poppins)", "system-ui", "sans-serif"],
        wow: ["var(--font-wow)", "Georgia", "Garamond", "serif"],
      },

      // Font sizes from design system
      fontSize: {
        'xs': ['11px', { lineHeight: '1.5' }],
        'sm': ['12px', { lineHeight: '1.5' }],
        'base': ['13px', { lineHeight: '1.5' }],
        'md': ['14px', { lineHeight: '1.5' }],
        'lg': ['16px', { lineHeight: '1.5' }],
        'xl': ['18px', { lineHeight: '1.2' }],
        '2xl': ['20px', { lineHeight: '1.2' }],
        '3xl': ['24px', { lineHeight: '1.2' }],
        '4xl': ['32px', { lineHeight: '1.2' }],
        '5xl': ['42px', { lineHeight: '1.02' }],
        // New step between 'base' (13px) and 'lg' (16px); both share 1.5
        // line height, so this step inherits it too (TYPE-01, D-02).
        '15': ['15px', { lineHeight: '1.5' }],

        // Pixel-named aliases (TYPE-01, D-02): each one is a twin of the
        // semantic step above it, not a new size. They exist so the
        // Phase 09 codemod can map an arbitrary text-[Npx] literal onto a
        // scale step by name, mechanically, without inventing a value.
        '11': ['11px', { lineHeight: '1.5' }],
        '12': ['12px', { lineHeight: '1.5' }],
        '13': ['13px', { lineHeight: '1.5' }],
        '14': ['14px', { lineHeight: '1.5' }],
        '16': ['16px', { lineHeight: '1.5' }],
        '18': ['18px', { lineHeight: '1.2' }],
        '20': ['20px', { lineHeight: '1.2' }],
        '24': ['24px', { lineHeight: '1.2' }],
        '32': ['32px', { lineHeight: '1.2' }],
        '42': ['42px', { lineHeight: '1.02' }],

        // Display aliases (D-01): landing hero and sections, pricing, about,
        // the six app stat tiles and the UpgradeModal price. Each maps 1:1
        // onto its exact current pixel value so nothing in the sacred hero
        // H1 shifts. Line-heights follow their neighbours (D-04): 1.2
        // through 48px, 1.02 from 56px up.
        '28': ['28px', { lineHeight: '1.2' }],
        '40': ['40px', { lineHeight: '1.2' }],
        '44': ['44px', { lineHeight: '1.2' }],
        '48': ['48px', { lineHeight: '1.2' }],
        '56': ['56px', { lineHeight: '1.02' }],
        '64': ['64px', { lineHeight: '1.02' }],
        '72': ['72px', { lineHeight: '1.02' }],
        '80': ['80px', { lineHeight: '1.02' }],
      },

      // Colors from design tokens
      colors: {
        border: "hsl(var(--border))",
        "border-strong": "hsl(var(--border-strong))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: {
          DEFAULT: "hsl(var(--background))",
          subtle: "hsl(var(--background-subtle))",
          elevated: "hsl(var(--background-elevated))",
        },
        foreground: {
          DEFAULT: "hsl(var(--foreground))",
          secondary: "hsl(var(--foreground-secondary))",
          muted: "hsl(var(--foreground-muted))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
          subtle: "hsl(var(--accent-subtle))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
        },
        // Standby (COLOR-06, D-07): the benched/needs-revision amber, kept
        // distinct from both --accent and --warning. A full colour object
        // rather than a bare property, because RaidMemberList.tsx consumes
        // it as both text and an alpha-modified background fill.
        standby: {
          DEFAULT: "hsl(var(--standby))",
          foreground: "hsl(var(--standby-foreground))",
        },
        error: {
          DEFAULT: "hsl(var(--error))",
          foreground: "hsl(var(--error-foreground))",
        },
        info: {
          DEFAULT: "hsl(var(--info))",
          foreground: "hsl(var(--info-foreground))",
        },
        discord: {
          DEFAULT: "hsl(var(--discord))",
          foreground: "hsl(var(--discord-foreground))",
        },
        // WoW Faction Colors
        alliance: "hsl(var(--alliance))",
        horde: "hsl(var(--horde))",
        // WoW Class Colors (for character displays)
        "class-warrior": "#C79C6E",
        "class-paladin": "#F58CBA",
        "class-hunter": "#ABD473",
        "class-rogue": "#FFF569",
        "class-priest": "#FFFFFF",
        "class-deathknight": "#C41E3A",
        "class-shaman": "#0070DE",
        "class-mage": "#69CCF0",
        "class-warlock": "#9482C9",
        "class-monk": "#00FF96",
        "class-druid": "#FF7D0A",
        "class-demonhunter": "#A330C9",
        "class-evoker": "#33937F",

        // Quality/brand colours (COLOR-05, D-12/D-13): raw hex values
        // duplicated from lib/design-system/quality-colors.ts. Not a
        // CSS-variable token by design -- a CJS config can't import a TS
        // module, and importing the config into a client bundle would drag
        // the whole design-system module in, so the two copies are proven
        // to agree by __tests__/quality-brand-token-parity.test.ts's
        // deep-equal assertion instead of sharing a single definition.
        "quality-epic": "#a335ee",
        "quality-uncommon": "#1eff00",
        "brand-battlenet": "#0074e0",
        // Disclosed duplicate: the `discord` key above already resolves to
        // hsl(var(--discord)), a different Discord blue than this literal.
        // brand-discord carries the exact hex the product's Discord-brand
        // sites use; reconciling the two is routed to Phase 12's design
        // documentation, not this phase.
        "brand-discord": "#5865f2",
        "brand-wcl": "#e35e15",
      },

      // Splits the `text-accent` utility's colour source from the shared
      // `accent` colour object above (D-06): `text-accent` needs a
      // contrast-safe value in light mode (--accent-text) while
      // `bg-accent`, `border-accent` and `ring-accent` keep resolving to
      // the brand fill colour (--accent) unchanged. Tailwind merges
      // `theme.extend` at the key level, so this must be an object
      // carrying DEFAULT/foreground/subtle, not a bare string — a bare
      // string would replace the whole `accent` entry in the text-colour
      // scale and the 9 existing `text-accent-foreground` sites would stop
      // resolving. This is the same per-utility override mechanism the
      // `accentColor` block below already uses for form controls.
      textColor: {
        accent: {
          DEFAULT: "hsl(var(--accent-text))",
          foreground: "hsl(var(--accent-foreground))",
          subtle: "hsl(var(--accent-subtle))",
        },
        // Same split for the status colours: text-success, text-warning and
        // text-standby read the contrast-safe --*-text tokens, while bg-,
        // border- and ring- keep the fill colour. Dark mode is unchanged,
        // because the text tokens equal the fills there.
        success: {
          DEFAULT: "hsl(var(--success-text))",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning-text))",
          foreground: "hsl(var(--warning-foreground))",
        },
        standby: {
          DEFAULT: "hsl(var(--standby-text))",
          foreground: "hsl(var(--standby-foreground))",
        },
        // Named utilities for the classification badge. text-destructive is not
        // remapped, so red needs its own; the other two match the keys above.
        "destructive-text": "hsl(var(--destructive-text))",
        "success-text": "hsl(var(--success-text))",
        "warning-text": "hsl(var(--warning-text))",
      },

      // Border radius from design tokens
      borderRadius: {
        none: "0px",
        sm: "4px",
        DEFAULT: "8px",
        md: "8px",
        lg: "12px",           // var(--radius) - cards, inputs
        xl: "16px",
        "2xl": "20px",
        full: "9999px",       // Pill buttons
        // Specific pill sizes from Figma
        "pill-sm": "40px",    // Small buttons, nav items
        "pill": "52px",       // Primary buttons
        "pill-lg": "60px",    // Large buttons
      },

      // Spacing scale (extends Tailwind defaults)
      spacing: {
        '4.5': '18px',
        '5.5': '22px',
        '13': '52px',
        '15': '60px',
      },

      // Keyframes
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "spin-pulse": {
          "0%, 100%": {
            transform: "rotate(0deg) scale(1)",
            opacity: "1"
          },
          "50%": {
            transform: "rotate(180deg) scale(1.1)",
            opacity: "0.8"
          },
        },
        "shimmer": {
          "0%": {
            transform: "translateX(-100%)"
          },
          "100%": {
            transform: "translateX(100%)"
          },
        },
        // Loading: a spinner turn, and the delayed fade every placeholder and
        // spinner uses so a quick load never flashes one (DESIGN.md Loading)
        "spinner": {
          to: { transform: "rotate(360deg)" },
        },
        "loading-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "fade-out": {
          "0%": { opacity: "1" },
          "100%": { opacity: "0" },
        },
        "slide-in-from-top": {
          "0%": { transform: "translateY(-10px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        "slide-in-from-bottom": {
          "0%": { transform: "translateY(10px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        "gradient-x": {
          "0%, 100%": {
            "background-size": "200% 200%",
            "background-position": "left center"
          },
          "50%": {
            "background-size": "200% 200%",
            "background-position": "right center"
          },
        },
        "loot-glow": {
          "0%": {
            "background-color": "hsl(var(--accent) / 0.15)",
          },
          "100%": {
            "background-color": "transparent",
          },
        },
      },

      // Animations
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "spin-pulse": "spin-pulse 2s ease-in-out infinite",
        "shimmer": "shimmer 2s ease-in-out infinite",
        "bounce-slow": "bounce 1.5s ease-in-out infinite",
        "pulse-fast": "pulse 0.3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "spinner": "spinner 0.75s linear infinite",
        "loading-in": "loading-in 200ms ease-out 150ms both",
        "fade-in": "fade-in 0.2s ease-out",
        "fade-out": "fade-out 0.2s ease-out",
        "slide-in-top": "slide-in-from-top 0.2s ease-out",
        "slide-in-bottom": "slide-in-from-bottom 0.2s ease-out",
        "gradient-x": "gradient-x 3s ease infinite",
        "loot-glow": "loot-glow 1.5s ease-out forwards",
      },

      // Accent color for form controls (checkboxes, radios, range inputs)
      accentColor: {
        success: "hsl(var(--success))",
        accent: "hsl(var(--accent))",
        destructive: "hsl(var(--destructive))",
      },

      // Box shadows
      boxShadow: {
        'glow-accent': '0 0 20px rgba(255, 128, 0, 0.3)',
        'glow-success': '0 0 20px rgba(34, 197, 94, 0.3)',
        'glow-error': '0 0 20px rgba(239, 68, 68, 0.3)',
      },

      // Transitions
      transitionDuration: {
        'fast': '150ms',
        'normal': '200ms',
        'slow': '300ms',
      },
    },
  },
  plugins: [require("tailwindcss-animate"), keyboardFocus],
}
