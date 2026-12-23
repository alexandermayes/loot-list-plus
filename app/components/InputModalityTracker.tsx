'use client'

import { useEffect } from 'react'
import { trackInputModality } from '@/lib/input-modality'

/** Keeps the focus ring for keyboard users only (see lib/input-modality.ts). */
export function InputModalityTracker() {
  useEffect(() => trackInputModality(), [])
  return null
}
