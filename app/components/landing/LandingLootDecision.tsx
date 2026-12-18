'use client'

import { useRef, useEffect, useState, useCallback } from 'react'
import { motion, useInView, useReducedMotion, animate, AnimatePresence, LayoutGroup } from 'framer-motion'
import type { AnimationPlaybackControls } from 'framer-motion'
import { fadeInUp, staggerContainer } from '@/lib/animations'
import { trackClientEvent } from '@/utils/analytics/client'

// WoW class colors: the small authenticity cues matter to this audience
const CLASS_COLORS: Record<string, string> = {
  Warrior: '#C79C6E',
  Hunter: '#ABD473',
}

// Marketing purple, the public pages' accent (DESIGN.md: never inside the app)
const PURPLE = '#9940ec'

// Anonymized example chosen to demonstrate the system: equal list ranks are
// separated by attendance, and a high-attendance raider with a low rank
// still waits their turn. BLP shows it helps without overriding intent.
const CANDIDATES = [
  { name: 'Thorgrim', wowClass: 'Warrior', spec: 'Fury', rank: 1, attendance: '92%', blp: '0', score: 88.4, winner: true },
  { name: 'Kregor', wowClass: 'Warrior', spec: 'Arms', rank: 1, attendance: '64%', blp: '+3', score: 71.9, winner: false },
  { name: 'Sylvara', wowClass: 'Hunter', spec: 'Marksmanship', rank: 4, attendance: '98%', blp: '0', score: 63.5, winner: false },
]

// When the item drops the candidates come in by name, the way a raid sees
// them, then sort themselves once every Loot Score is added up.
const NAME_ORDER = [...CANDIDATES].sort((a, b) => a.name.localeCompare(b.name))
const SCORE_ORDER = [...CANDIDATES].sort((a, b) => b.score - a.score)
const FINAL_SCORES = Object.fromEntries(CANDIDATES.map((c) => [c.name, c.score]))
const ZERO_SCORES = Object.fromEntries(CANDIDATES.map((c) => [c.name, 0]))

/**
 * The replay, one step at a time. The page renders the last step, so the
 * finished decision is what search engines, no-JS visitors and people who
 * reduce motion get.
 */
const STEP = {
  RESET: 0, // everything hidden, ready to drop
  DROPPED: 1, // item name lands, candidates come in by name
  SCORING: 2, // each Loot Score adds up
  SORTED: 3, // the list sorts by score
  AWARDED: 4, // the top score is marked next in line
} as const
type Step = (typeof STEP)[keyof typeof STEP]

// Milliseconds after the drop that each step starts
const TIMELINE: { step: Step; at: number }[] = [
  { step: STEP.DROPPED, at: 60 },
  { step: STEP.SCORING, at: 650 },
  { step: STEP.SORTED, at: 1900 },
  { step: STEP.AWARDED, at: 2450 },
]

const SCORE_TALLY_SECONDS = 0.9
const SCORE_TALLY_STAGGER = 0.12

const STATUS: Record<Step, string> = {
  [STEP.RESET]: '',
  [STEP.DROPPED]: 'Ashkandi dropped. 3 raiders have it on their list.',
  [STEP.SCORING]: 'Adding up each Loot Score…',
  [STEP.SORTED]: 'Sorted by Loot Score.',
  [STEP.AWARDED]: 'Anonymized example. In the app, every score opens into its full calculation.',
}

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]

export default function LandingLootDecision() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: '-100px' })
  const reduceMotion = useReducedMotion()

  const [step, setStep] = useState<Step>(STEP.AWARDED)
  const [scores, setScores] = useState<Record<string, number>>(FINAL_SCORES)
  // Changes on every drop so the one-off shine plays again on a replay
  const [dropId, setDropId] = useState(0)
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const talliesRef = useRef<AnimationPlaybackControls[]>([])

  const stopAll = useCallback(() => {
    timersRef.current.forEach(clearTimeout)
    timersRef.current = []
    talliesRef.current.forEach((t) => t.stop())
    talliesRef.current = []
  }, [])

  const tallyScores = useCallback(() => {
    NAME_ORDER.forEach((c, i) => {
      const controls = animate(0, c.score, {
        duration: SCORE_TALLY_SECONDS,
        delay: i * SCORE_TALLY_STAGGER,
        ease: EASE_OUT,
        onUpdate: (value) => setScores((prev) => ({ ...prev, [c.name]: value })),
      })
      talliesRef.current.push(controls)
    })
  }, [])

  const playDrop = useCallback(() => {
    stopAll()
    const schedule = (at: number, run: () => void) => {
      timersRef.current.push(setTimeout(run, at))
    }
    schedule(0, () => {
      setScores(ZERO_SCORES)
      setStep(STEP.RESET)
      setDropId((id) => id + 1)
    })
    for (const { step: next, at } of TIMELINE) {
      schedule(at, () => {
        setStep(next)
        if (next === STEP.SCORING) tallyScores()
        if (next === STEP.AWARDED) setScores(FINAL_SCORES)
      })
    }
  }, [stopAll, tallyScores])

  useEffect(() => {
    if (!isInView) return
    trackClientEvent('landing_section_viewed', { section: 'loot_decision' })
    // Reduced motion keeps the finished decision the page rendered with
    if (!reduceMotion) playDrop()
  }, [isInView, reduceMotion, playDrop])

  useEffect(() => stopAll, [stopAll])

  const handleReplay = () => {
    trackClientEvent('landing_demo_replayed', { section: 'loot_decision' })
    playDrop()
  }

  const rows = step >= STEP.SORTED ? SCORE_ORDER : NAME_ORDER
  const rowsVisible = step >= STEP.DROPPED
  const awarded = step >= STEP.AWARDED

  return (
    <section id="loot-decision" className="relative pt-20 md:pt-28 pb-8 bg-[#080808]">
      <div ref={ref} className="relative z-10 max-w-[860px] mx-auto px-6 md:px-12">
        <motion.div
          initial="hidden"
          animate={isInView ? 'visible' : 'hidden'}
          variants={staggerContainer}
          className="text-center mb-10 md:mb-12"
        >
          <motion.h2
            variants={fadeInUp}
            className="font-poppins font-bold text-28 md:text-40 leading-[1.1] text-white"
          >
            When an item drops, the decision is already{' '}
            <span className="font-wow text-shimmer-purple text-32 md:text-44">explainable</span>.
          </motion.h2>
          <motion.p
            variants={fadeInUp}
            className="font-poppins font-medium text-16 text-[#bababa] mt-4 max-w-[560px] mx-auto"
          >
            Every candidate&apos;s list rank, attendance, and bad-luck protection roll into one
            Loot Score anyone can inspect. See the real numbers:{' '}
            <a
              href="/research/wow-classic-loot-systems-2026"
              className="text-accent underline underline-offset-2 hover:text-accent/80"
            >
              45.5% of active guilds turn on bad-luck protection
            </a>
            , according to our research report on how guilds actually run loot.
          </motion.p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ delay: 0.2 }}
          className="rounded-[20px] border border-[#383838] overflow-hidden"
          style={{ backgroundImage: 'linear-gradient(190deg, rgb(12, 11, 14) 15%, rgb(23, 21, 27) 83%)' }}
        >
          {/* Item header: the drop. A single epic-purple shine crosses it as
              the item lands, like loot hitting the bag. */}
          <div className="relative px-6 py-4 border-b border-[#383838] overflow-hidden">
            {dropId > 0 && (
              <motion.div
                key={dropId}
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-1/2 pointer-events-none"
                style={{ background: `linear-gradient(90deg, transparent, ${PURPLE}33 45%, ${PURPLE}66 50%, ${PURPLE}33 55%, transparent)` }}
                initial={{ x: '-100%', opacity: 1 }}
                animate={{ x: '220%', opacity: [1, 1, 0] }}
                transition={{ duration: 0.9, ease: EASE_OUT, delay: 0.05 }}
              />
            )}
            <motion.p
              className="relative font-poppins font-bold text-18 text-quality-epic leading-tight"
              animate={rowsVisible ? { opacity: 1, y: 0, filter: 'blur(0px)' } : { opacity: 0, y: -6, filter: 'blur(4px)' }}
              transition={rowsVisible ? { duration: 0.35, ease: EASE_OUT } : { duration: 0 }}
            >
              Ashkandi, Greatsword of the Brotherhood
            </motion.p>
            <p className="relative font-poppins text-12 text-[#bababa] mt-0.5">
              Blackwing Lair · Two-Hand Sword · 3 candidates
            </p>
          </div>

          {/* Column labels */}
          <div className="hidden sm:grid grid-cols-[1fr_repeat(4,minmax(70px,auto))] gap-4 px-6 py-2 border-b border-[#383838]/60">
            {['Candidate', 'List rank', 'Attendance', 'BLP', 'Loot Score'].map((label) => (
              <p key={label} className="font-poppins font-semibold text-11 uppercase tracking-wide text-[#bababa]/60 last:text-right">
                {label}
              </p>
            ))}
          </div>

          {/* Candidates */}
          <LayoutGroup>
            {rows.map((c, i) => {
              const isAwarded = awarded && c.winner
              return (
                <motion.div
                  key={c.name}
                  layout="position"
                  transition={{ layout: { type: 'spring', stiffness: 380, damping: 34 } }}
                  className={`relative grid grid-cols-2 sm:grid-cols-[1fr_repeat(4,minmax(70px,auto))] gap-2 sm:gap-4 items-center px-6 py-3.5 border-b border-[#383838]/40 last:border-b-0 ${
                    isAwarded ? 'z-10' : ''
                  }`}
                >
                  {/* Winner highlight: the wash and the left bar fade in
                      once the list is sorted, so the eye lands on the
                      top score after it has earned it. */}
                  <motion.div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    initial={false}
                    animate={{
                      backgroundColor: isAwarded ? `${PURPLE}1a` : `${PURPLE}00`,
                      boxShadow: isAwarded
                        ? [`inset 0 0 0 1px ${PURPLE}00`, `inset 0 0 0 1px ${PURPLE}aa`, `inset 0 0 0 1px ${PURPLE}00`]
                        : `inset 0 0 0 1px ${PURPLE}00`,
                    }}
                    transition={{ duration: isAwarded ? 0.9 : 0, ease: 'easeOut' }}
                  />
                  <motion.div
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-0.5 origin-top pointer-events-none"
                    style={{ backgroundColor: PURPLE }}
                    initial={false}
                    animate={{ scaleY: isAwarded ? 1 : 0 }}
                    transition={{ duration: isAwarded ? 0.3 : 0, ease: EASE_OUT }}
                  />

                  {/* Row content enters by name order, 90ms apart */}
                  <motion.div
                    className="contents"
                    initial={false}
                    animate={rowsVisible ? 'shown' : 'hidden'}
                  >
                    <motion.div
                      className="relative col-span-2 sm:col-span-1"
                      variants={{ hidden: { opacity: 0, x: -10 }, shown: { opacity: 1, x: 0 } }}
                      transition={rowsVisible ? { duration: 0.3, ease: EASE_OUT, delay: 0.15 + i * 0.09 } : { duration: 0 }}
                    >
                      <p className="font-poppins font-semibold text-14 leading-tight" style={{ color: CLASS_COLORS[c.wowClass] }}>
                        {c.name}
                        <AnimatePresence initial={false}>
                          {isAwarded && (
                            <motion.span
                              key="next-in-line"
                              className="ml-2 inline-block px-1.5 py-0.5 rounded-[60px] font-semibold text-11 uppercase tracking-wide text-white align-middle"
                              style={{ backgroundColor: PURPLE }}
                              initial={{ opacity: 0, scale: 0.6 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, transition: { duration: 0 } }}
                              transition={{ type: 'spring', stiffness: 520, damping: 22, delay: 0.1 }}
                            >
                              Next in line
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </p>
                      <p className="font-poppins text-11 text-[#bababa]">{c.wowClass} · {c.spec}</p>
                    </motion.div>
                    {[
                      { label: 'Rank ', value: `#${c.rank}` },
                      { label: 'Att ', value: c.attendance },
                      { label: 'BLP ', value: c.blp },
                    ].map((cell) => (
                      <motion.p
                        key={cell.label}
                        className="relative font-poppins text-13 text-white"
                        variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }}
                        transition={rowsVisible ? { duration: 0.3, delay: 0.25 + i * 0.09 } : { duration: 0 }}
                      >
                        <span className="sm:hidden text-[#bababa]/60">{cell.label}</span>{cell.value}
                      </motion.p>
                    ))}
                    <motion.p
                      className={`relative font-bold text-15 sm:text-right tabular-nums transition-colors duration-slow ${
                        isAwarded ? 'text-[#9940ec]' : 'text-white'
                      }`}
                      variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }}
                      transition={rowsVisible ? { duration: 0.3, delay: 0.25 + i * 0.09 } : { duration: 0 }}
                    >
                      {(scores[c.name] ?? c.score).toFixed(1)}
                    </motion.p>
                  </motion.div>
                </motion.div>
              )
            })}
          </LayoutGroup>

          {/* Caption: says what the replay is doing, and lets you watch it
              again (a click mid-replay starts over). Hidden for anyone who
              reduces motion, since for them there is nothing to replay. */}
          <div className="flex items-center justify-between gap-4 px-6 py-3 bg-[#080808]/40">
            {/* Every caption sits in the same grid cell and only the current
                one shows, so the card keeps the height of the longest and the
                page below doesn't jump while the replay runs. */}
            <div className="grid font-poppins text-12 text-[#bababa]/60">
              {Object.entries(STATUS).map(([key, text]) => (
                <p key={key} className={`col-start-1 row-start-1 ${Number(key) === step ? '' : 'invisible'}`}>
                  {text}
                </p>
              ))}
            </div>
            <button
              type="button"
              onClick={handleReplay}
              className="shrink-0 inline-flex items-center gap-1.5 h-8 px-3 -mr-3 rounded-full font-poppins font-semibold text-12 text-[#bababa] bg-transparent border-none cursor-pointer hover:text-white hover:bg-white/[0.06] motion-reduce:hidden transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9940ec]"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 12a9 9 0 1 0 3-6.7" />
                <path d="M3 4v5h5" />
              </svg>
              Replay the drop
            </button>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
