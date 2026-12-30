import type { Metadata } from "next";
import { Poppins, Figtree } from "next/font/google";
import localFont from "next/font/local";
import Script from "next/script";
import { GuildContextProvider } from "./contexts/GuildContext";
import { ExpansionProvider } from "./contexts/ExpansionContext";
import { NotificationProvider } from "./contexts/NotificationContext";
import { ThemeProvider } from "./components/ThemeProvider";
import { SWRProvider } from "./components/SWRProvider";
import { PostHogProviderDeferred } from "./components/PostHogProviderDeferred";
import { ChunkErrorReload } from "./components/ChunkErrorReload";
import { InputModalityTracker } from "./components/InputModalityTracker";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import NotificationContainer from "./components/NotificationContainer";
import { FOREVER_BAR_PREPAINT_SCRIPT } from "@/lib/announcements";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const frizQuadrata = localFont({
  src: "../public/fonts/FrizQuadrata.woff",
  variable: "--font-wow",
  display: "swap",
  weight: "400",
});

// G-11-1: numeral face for .tabular-nums, shipped through the same
// next/font/google pipeline as Poppins above so it downloads at build time
// and serves same-origin under next.config.ts's font-src 'self' policy.
// Chosen at the Task 2 decision checkpoint (2026-09-21) for texture
// coherence with Poppins -- Figtree is the same geometric family of shapes,
// x-height ratio 0.912 and cap-height ratio 1.005 to Poppins, and measured
// uniform digit advance at all four weights with tabular-nums on. Poppins
// itself is unchanged; only app/globals.css's .tabular-nums rule resolves
// to this family.
const figtree = Figtree({
  variable: "--font-tabular",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "LootList+ - Loot Management for World of Warcraft Guilds",
    template: "%s | LootList+",
  },
  // The one definitive product description — keep identical across the
  // homepage, About page, GitHub README, JSON-LD, and directory listings.
  // Never claim "completely free" or "no paid tier": say "free core plan".
  description: "LootList+ is loot management for World of Warcraft guilds. Raiders submit ranked loot lists, officers track attendance, and Loot Scores show who has priority for each item and why. Core features are free; Premium adds multi-team support, an officer activity feed, and reserve runs for $4.99 per month or $39 per year per guild.",
  keywords: ["WoW Forever", "WoW Classic", "loot management", "guild management", "raid loot", "loot tracking", "World of Warcraft", "loot council", "DKP alternative", "TBC Classic", "WotLK Classic"],
  authors: [{ name: "LootList+" }],
  creator: "LootList+",
  publisher: "LootList+",
  metadataBase: new URL("https://www.getlootlist.com"),
  openGraph: {
    siteName: "LootList+",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/og-image.jpg",
        width: 2400,
        height: 1264,
        alt: "LootList+ - Loot Management for World of Warcraft Guilds",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/og-image.jpg"],
  },
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: "/favicon-32x32.png",
  },
  manifest: "/site.webmanifest",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    // Add your Google Search Console verification code here if you have one
    // google: "your-verification-code",
  },
  category: "gaming",
};

// JSON-LD Structured Data
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://www.getlootlist.com/#website",
      "url": "https://www.getlootlist.com",
      "name": "LootList+",
      "alternateName": ["LootList", "LootList Plus", "Loot List Plus"],
      "description": "LootList+ turns ranked loot lists and attendance into a Loot Score, so World of Warcraft guilds can see who has priority for each item and why.",
      "publisher": {
        "@id": "https://www.getlootlist.com/#organization"
      }
    },
    {
      "@type": "Organization",
      "@id": "https://www.getlootlist.com/#organization",
      "name": "LootList+",
      "alternateName": ["LootList", "LootList Plus", "Loot List Plus"],
      "url": "https://www.getlootlist.com",
      "logo": {
        "@type": "ImageObject",
        "url": "https://www.getlootlist.com/lootlist-icon.svg",
        "width": 512,
        "height": 512
      },
      "sameAs": [
        "https://discord.gg/JNJewThYAB",
        "https://github.com/alexandermayes/loot-list-plus",
        "https://www.lootlistplus.com"
      ]
    },
    {
      "@type": "SoftwareApplication",
      "name": "LootList+",
      "operatingSystem": "Web",
      "applicationCategory": "GameApplication",
      "url": "https://www.getlootlist.com",
      "sameAs": ["https://www.lootlistplus.com"],
      "installUrl": "https://www.lootlistplus.com",
      "description": "LootList+ turns ranked loot lists and attendance into a Loot Score, so World of Warcraft guilds can see who has priority for each item and why.",
      "offers": [
        {
          "@type": "Offer",
          "name": "Free",
          "price": "0",
          "priceCurrency": "USD",
          "url": "https://www.getlootlist.com/pricing"
        },
        {
          "@type": "Offer",
          "name": "Premium monthly",
          "price": "4.99",
          "priceCurrency": "USD",
          "url": "https://www.getlootlist.com/pricing"
        },
        {
          "@type": "Offer",
          "name": "Premium annual",
          "price": "39.00",
          "priceCurrency": "USD",
          "url": "https://www.getlootlist.com/pricing"
        }
      ]
    }
  ]
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Runs before the body parses (D-02): if the WoW Forever
            announcement bar was previously dismissed, mark it on <html>
            right away so globals.css hides the bar and its spacer before
            first paint, with no flash and no layout shift. */}
        <script
          id="llp-forever-bar-prepaint"
          dangerouslySetInnerHTML={{ __html: FOREVER_BAR_PREPAINT_SCRIPT }}
        />
        {/* Preconnect to critical third-party origins to shave ~100-300ms off
            the first Supabase/PostHog request by completing DNS+TCP+TLS early */}
        {process.env.NEXT_PUBLIC_SUPABASE_URL && (
          <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} />
        )}
        <link rel="dns-prefetch" href="https://us.i.posthog.com" />
        <link rel="dns-prefetch" href="https://wow.zamimg.com" />

        {/* JSON-LD Structured Data */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {/* Wowhead Tooltip Configuration */}
        <Script id="wowhead-config" strategy="afterInteractive">
          {`
            var wowhead_tooltips = {
              colorlinks: false,
              iconizelinks: false,
              renamelinks: false
            };
          `}
        </Script>
        {/* Wowhead Tooltip Script */}
        <Script
          src="https://wow.zamimg.com/widgets/power.js"
          strategy="lazyOnload"
        />
      </head>
      <body
        // G-11-1: --font-tabular (figtree.variable) is mounted on this same
        // element as the other font variables, or it is undefined at
        // app/globals.css's .tabular-nums rule and the family falls back
        // silently.
        className={`${poppins.variable} ${frizQuadrata.variable} ${figtree.variable} antialiased font-sans`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <SWRProvider>
            <NotificationProvider>
              <GuildContextProvider>
                <ExpansionProvider>
                  <PostHogProviderDeferred>
                    <ChunkErrorReload />
                    <InputModalityTracker />
                    <NotificationContainer />
                    {children}
                    <SpeedInsights />
                    <Analytics />
                  </PostHogProviderDeferred>
                </ExpansionProvider>
              </GuildContextProvider>
            </NotificationProvider>
          </SWRProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
