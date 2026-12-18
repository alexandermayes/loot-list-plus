'use client'

import { useEffect, useRef } from 'react'
import { useInView } from 'framer-motion'

/**
 * A legendary-orange loot beam that rises behind the closing call to action,
 * like loot appearing on the ground (AI-generated clip, Higgsfield, Dec 2026).
 *
 * The clip rises in from black for its first ~2.5s and then holds steady,
 * so it plays once from the start as the beam appears, then loops only its
 * steady stretch. Two copies take turns and crossfade at each seam, so the
 * jump back never shows.
 *
 * People who reduce motion, or ask to save data, get one still frame.
 */
const SRC = '/videos/loot-beam.mp4'
const LOOP_FROM = 2.9 // seconds: where the steady stretch matches the clip's end best
const FADE = 0.6 // seconds of crossfade at each seam
const STILL_AT = 3.5 // the frame shown to people who reduce motion

function prefersStill() {
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
  return Boolean(saveData) || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

export default function LootBeam({ className = '' }: { className?: string }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const firstRef = useRef<HTMLVideoElement>(null)
  const secondRef = useRef<HTMLVideoElement>(null)
  const activeRef = useRef(0)
  const startedRef = useRef(false)

  // Fetch the clip only as the section gets close, and play it only while
  // it's on screen
  const near = useInView(boxRef, { once: true, margin: '400px 0px' })
  const onScreen = useInView(boxRef)

  useEffect(() => {
    const first = firstRef.current
    const second = secondRef.current
    if (!near || !first || !second) return

    if (prefersStill()) {
      const showStill = () => {
        first.currentTime = STILL_AT
      }
      if (first.readyState >= 1) showStill()
      else first.addEventListener('loadedmetadata', showStill, { once: true })
      return () => first.removeEventListener('loadedmetadata', showStill)
    }

    if (!onScreen) {
      first.pause()
      second.pause()
      return
    }

    const videos = [first, second]
    let frame = 0
    let fading = false
    let fadeTimer: ReturnType<typeof setTimeout> | undefined

    const play = (video: HTMLVideoElement) => {
      video.muted = true
      // Autoplay can be refused (battery saver, data saver); the still
      // first frame is black, so a refusal just leaves no beam.
      video.play()?.catch(() => {})
    }

    const tick = () => {
      const current = videos[activeRef.current]
      if (!fading && current.duration && current.currentTime >= current.duration - FADE) {
        fading = true
        const nextIndex = activeRef.current === 0 ? 1 : 0
        const next = videos[nextIndex]
        next.currentTime = LOOP_FROM
        play(next)
        next.style.opacity = '1'
        current.style.opacity = '0'
        activeRef.current = nextIndex
        fadeTimer = setTimeout(() => {
          current.pause()
          fading = false
        }, FADE * 1000)
      }
      frame = requestAnimationFrame(tick)
    }

    if (!startedRef.current) {
      startedRef.current = true
      first.currentTime = 0
    }
    play(videos[activeRef.current])
    frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      if (fadeTimer) clearTimeout(fadeTimer)
      fading = false
      first.pause()
      second.pause()
    }
  }, [near, onScreen])

  const videoProps = {
    src: near ? SRC : undefined,
    muted: true,
    playsInline: true,
    preload: near ? 'auto' : 'none',
    disablePictureInPicture: true,
    disableRemotePlayback: true,
    tabIndex: -1,
    className: 'absolute inset-0 w-full h-full object-cover object-bottom',
    style: { transition: `opacity ${FADE}s linear` },
  } as const

  return (
    <div
      ref={boxRef}
      aria-hidden="true"
      className={`pointer-events-none mix-blend-screen opacity-40 ${className}`}
      style={{
        // The beam rises from the section's base and fades out before the
        // headline, so the white type keeps its contrast
        maskImage: 'linear-gradient(to top, transparent 0%, black 12%, black 35%, transparent 90%)',
        WebkitMaskImage: 'linear-gradient(to top, transparent 0%, black 12%, black 35%, transparent 90%)',
      }}
    >
      <video ref={firstRef} {...videoProps} style={{ ...videoProps.style, opacity: 1 }} />
      <video ref={secondRef} {...videoProps} style={{ ...videoProps.style, opacity: 0 }} />
    </div>
  )
}
