'use client'

import { useRef, useState, useEffect, type MouseEvent } from 'react'
import { motion } from 'framer-motion'
import Image from 'next/image'
import Link from 'next/link'
import { scrollToSection } from '@/lib/animations'
import { trackClientEvent, trackMarketingPageView, trackMarketingCta } from '@/utils/analytics/client'
import { ForeverAnnouncementBar, ForeverAnnouncementSpacer } from '@/app/components/landing/ForeverAnnouncementBar'

const APP_URL = 'https://www.lootlistplus.com'

// These are real links so crawlers and new tabs can follow them. On the home
// page itself the click scrolls instead; anywhere else the browser navigates.
function scrollIfOnPage(event: MouseEvent<HTMLAnchorElement>, sectionId: string) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  if (!document.getElementById(sectionId)) return
  event.preventDefault()
  scrollToSection(sectionId)
}

export default function LandingNav() {
  const [scrolled, setScrolled] = useState(false)
  const logoLinkRef = useRef<HTMLAnchorElement>(null)

  // LandingNav is on every marketing page, so it owns the standardized
  // acquisition page-view event and first-touch attribution.
  useEffect(() => {
    trackMarketingPageView()
  }, [])

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50)
    }
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <>
      <ForeverAnnouncementSpacer />
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'bg-[#080808]/80 backdrop-blur-xl border-b border-[#383838]/50 shadow-lg'
            : 'bg-transparent'
        }`}
      >
        <ForeverAnnouncementBar onDismiss={() => logoLinkRef.current?.focus()} />
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 lg:px-[120px] py-4">
          <nav className="flex items-center justify-between">
            {/* Logo */}
            <Link
              ref={logoLinkRef}
              href="/"
              onClick={(event) => scrollIfOnPage(event, 'hero')}
              aria-label="LootList+ home"
              className="hover:opacity-80 transition-opacity"
            >
              <Image
                src="/images/landing/logo-landing.svg"
                alt="LootList+"
                width={100}
                height={16}
                className="h-4 w-auto"
              />
            </Link>

            {/* Nav Links + Buttons */}
            <div className="hidden md:flex items-center gap-6">
              {/* Links. The two that only scroll the home page drop out first
                  when the row runs short of room. */}
              <div className="flex items-center gap-8 xl:gap-10 whitespace-nowrap font-poppins font-semibold text-14 text-white">
                <Link
                  href="/#features"
                  onClick={(event) => {
                    trackClientEvent('landing_nav_clicked', { target: 'features', source: 'nav' })
                    scrollIfOnPage(event, 'features')
                  }}
                  className="hidden lg:block text-white hover:text-[#9940ec] transition-colors no-underline"
                >
                  Features
                </Link>
                <Link
                  href="/#how-it-works"
                  onClick={(event) => {
                    trackClientEvent('landing_nav_clicked', { target: 'how-it-works', source: 'nav' })
                    scrollIfOnPage(event, 'how-it-works')
                  }}
                  className="hidden xl:block text-white hover:text-[#9940ec] transition-colors no-underline"
                >
                  How it works
                </Link>
                <a
                  href="/pricing"
                  onClick={() => trackClientEvent('landing_nav_clicked', { target: 'pricing', source: 'nav' })}
                  className="text-white hover:text-[#9940ec] transition-colors no-underline"
                >
                  Pricing
                </a>
                <a
                  href="/compare"
                  onClick={() => trackClientEvent('landing_nav_clicked', { target: 'compare', source: 'nav' })}
                  className="text-white hover:text-[#9940ec] transition-colors no-underline"
                >
                  Compare
                </a>
                <Link
                  href="/docs"
                  onClick={() => trackClientEvent('landing_nav_clicked', { target: 'docs', source: 'nav' })}
                  className="text-white hover:text-[#9940ec] transition-colors no-underline"
                >
                  Docs
                </Link>
                <a
                  href="/blog"
                  onClick={() => trackClientEvent('landing_nav_clicked', { target: 'blog', source: 'nav' })}
                  className="text-white hover:text-[#9940ec] transition-colors no-underline"
                >
                  Blog
                </a>
              </div>

              {/* Buttons */}
              <div className="flex items-center gap-5">
                <a
                  href={APP_URL}
                  onClick={() => trackClientEvent('landing_cta_clicked', { cta: 'nav_login' })}
                  className="flex items-center justify-center h-9 px-4 py-2 rounded-[60px] bg-[#121218] border border-[#383838] font-poppins font-semibold text-14 text-white no-underline hover:bg-[#1a1a22] transition-colors"
                >
                  Log in
                </a>
                <a
                  href={APP_URL}
                  onClick={() => {
                    trackClientEvent('landing_cta_clicked', { cta: 'nav_start_free' })
                    trackMarketingCta({ cta_text: 'Start for free', cta_placement: 'nav', destination: APP_URL })
                  }}
                  className="flex items-center justify-center h-9 px-4 py-2 rounded-[60px] bg-white font-poppins font-semibold text-14 text-black no-underline hover:bg-white/90 transition-colors"
                >
                  Start for free
                </a>
              </div>
            </div>

            {/* Mobile CTA */}
            <div className="md:hidden flex items-center gap-1">
              <a
                href={APP_URL}
                onClick={() => trackClientEvent('landing_cta_clicked', { cta: 'nav_login' })}
                className="flex items-center h-11 px-3 font-poppins font-semibold text-14 text-white no-underline"
              >
                Log in
              </a>
              <a
                href={APP_URL}
                className="flex items-center justify-center h-9 px-4 py-2 rounded-[60px] bg-white font-poppins font-semibold text-14 text-black no-underline"
              >
                Start for free
              </a>
            </div>
          </nav>
        </div>
      </header>
    </>
  )
}
