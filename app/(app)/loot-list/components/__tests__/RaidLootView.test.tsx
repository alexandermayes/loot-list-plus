import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FOREVER_DROPS } from '@/data/expansions/forever/raid-loot'
import { FOREVER_MANIFEST } from '@/data/expansions/forever/manifest'
import { RaidLootView } from '@/app/(app)/loot-list/components/RaidLootView'

const ALL = ['Barrow Deeps', 'Hyjal Summit', "Onyxia's Lair"]
const card = (boss: string) => screen.getByRole('heading', { level: 3, name: boss }).parentElement as HTMLElement
const bosses = () => screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent)

describe('RaidLootView', () => {
  it('lists drops by boss with Forever Wowhead links', () => {
    render(<RaidLootView tierNames={ALL} />)

    const chillhowl = within(card('Chillhowl'))
    expect(chillhowl.getByRole('link', { name: 'Crown of the Hollow Queen' })).toHaveAttribute(
      'href', 'https://www.wowhead.com/forever/item=278615'
    )
    expect(bosses()).toEqual([...FOREVER_MANIFEST.raids[0].bosses.map(boss => boss.name), 'Trash'])
    expect(within(card('Torment of the Sayaad')).getByText('Ravus and Darlissa')).toBeInTheDocument()
  })

  it('says which bosses have no known drops instead of leaving them out', () => {
    const drops = FOREVER_DROPS['Barrow Deeps'] as Record<string, readonly number[]>
    const { 'sonya-darkhallow': sonya, umbrinoth } = drops
    try {
      drops['sonya-darkhallow'] = []
      drops.umbrinoth = []
      render(<RaidLootView tierNames={ALL} />)
      expect(screen.getByText('No drops reported yet: Sonya Darkhallow and Umbrinoth.')).toBeInTheDocument()
    } finally {
      Object.assign(drops, { 'sonya-darkhallow': sonya, umbrinoth })
    }
  })

  it('switches raid, and shows the name raiders know for a renamed boss', async () => {
    const user = userEvent.setup()
    render(<RaidLootView tierNames={ALL} />)
    await user.click(screen.getByRole('button', { name: 'Hyjal Summit' }))

    expect(bosses()).toHaveLength(14)
    expect(within(card('Priestess of the Eclipse')).getByText('Anara Chillwind')).toBeInTheDocument()
    expect(within(card('Trash')).getByRole('link', { name: 'Frost Giant Belt' })).toBeInTheDocument()
    expect(screen.queryByText(/No drops reported yet/)).toBeNull()
  })

  it('switches raid from the dropdown phones get', async () => {
    const user = userEvent.setup()
    render(<RaidLootView tierNames={ALL} />)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Raid' }), "Onyxia's Lair")
    expect(bosses()).toEqual(['Onyxia'])
  })

  it('filters by slot, counting tier tokens as the piece they become', async () => {
    const user = userEvent.setup()
    render(<RaidLootView tierNames={ALL} />)
    await user.click(screen.getByRole('button', { name: 'Hyjal Summit' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Slot' }), 'Shoulder')

    const kathris = within(card('Kathris the Haunted'))
    expect(kathris.getByText('Shoulder token: Hunter, Mage, Druid')).toBeInTheDocument()
    expect(bosses()).not.toContain('Council of Thorns')
  })

  it('says so when a raid has nothing for a slot', async () => {
    const user = userEvent.setup()
    render(<RaidLootView tierNames={ALL} />)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Slot' }), 'Feet')
    await user.click(screen.getByRole('button', { name: "Onyxia's Lair" }))
    expect(screen.getByRole('status')).toHaveTextContent("No known feet drops in Onyxia's Lair.")
  })

  it('shows only the raids the guild has on, and nothing without one', () => {
    const { rerender, container } = render(<RaidLootView tierNames={["Onyxia's Lair"]} />)
    expect(screen.queryByRole('button', { name: 'Barrow Deeps' })).toBeNull()
    expect(bosses()).toEqual(['Onyxia'])
    rerender(<RaidLootView tierNames={['Molten Core']} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('uses no em dash', () => {
    render(<RaidLootView tierNames={ALL} />)
    expect(document.body.textContent).not.toContain('—')
  })
})
