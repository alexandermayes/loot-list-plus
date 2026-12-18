'use client'

import { MotionConfig } from 'framer-motion'

/**
 * Every Framer Motion animation on the landing page follows the visitor's
 * "reduce motion" setting: movement, scaling and layout shifts are skipped,
 * and fades still play. Scroll-linked and pointer-linked values are not
 * animations, so ParallaxItem and LandingHero turn those off themselves.
 */
export default function LandingMotionConfig({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>
}
