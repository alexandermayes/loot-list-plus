import type { PaintedArtName } from '@/components/ui/painted-art'

/**
 * How the guild's raiders build their lists: ranked items, the five gear needs,
 * or both when some raids use one and some the other.
 */
export type OnboardingListMode = 'ranked' | 'needs' | 'mixed'

/** Reads the mode off the guild's raids. No raids yet: say the ranked version. */
export function onboardingListMode(
  tiers: ReadonlyArray<{ list_mode?: string | null }>
): OnboardingListMode {
  const needs = tiers.filter((tier) => tier.list_mode === 'discovery').length
  if (needs === 0) return 'ranked'
  return needs === tiers.length ? 'needs' : 'mixed'
}

interface OnboardingAudience {
  /** Can award loot. Sees the officer version. */
  isOfficer?: boolean
  guildName?: string
  listMode?: OnboardingListMode
}

export interface OnboardingSlide {
  art: PaintedArtName
  /** Plain lead-in, then the one word or name set in the game's own typeface. */
  title: string
  highlight: string
  body: string
}

const RAIDER_LIST_BODY: Record<OnboardingListMode, string> = {
  ranked:
    'Put the items you want in order, from 50 down to 1. 50 is the one you want most. Submit your list and an officer reviews it before it counts.',
  needs:
    'Choose the five gear needs you want most. Submit them and an officer reviews your list before it counts.',
  mixed:
    'Some raids ask for your top five gear needs, others for a ranked list of items. Submit yours and an officer reviews it before it counts.',
}

export function onboardingSlides({
  isOfficer = false,
  guildName,
  listMode = 'ranked',
}: OnboardingAudience): OnboardingSlide[] {
  const welcome = { art: 'chest' as const, title: 'Welcome to', highlight: guildName || 'LootList+' }

  if (isOfficer) {
    return [
      {
        ...welcome,
        body: "LootList+ works out who's next for every drop. You see the score and the reasons behind it, make the call and get back to pulling.",
      },
      {
        art: 'stamp',
        title: 'Raiders write it, you',
        highlight: 'approve',
        body: 'Share an invite code and your raiders send in their loot lists. Nothing counts until an officer approves it.',
      },
      {
        art: 'victory',
        title: 'Boss down, loot',
        highlight: 'out',
        body: 'Open the item on the Master Sheet, see who leads and why, then award it. Same score? Those raiders /roll for it.',
      },
    ]
  }

  return [
    {
      ...welcome,
      body: "Your guild uses LootList+ to see who's next for every drop. Everyone can check where they stand, so there's nothing to argue about.",
    },
    {
      art: 'scroll',
      title: listMode === 'needs' ? 'Pick your' : 'Tell us what you',
      highlight: listMode === 'needs' ? 'five' : 'want',
      body: RAIDER_LIST_BODY[listMode],
    },
    {
      art: 'victory',
      title: 'Show up, climb the',
      highlight: 'list',
      body: 'Your list and your attendance build your score. When an item drops, officers see who leads and award it. Same score? You /roll for it.',
    },
  ]
}
