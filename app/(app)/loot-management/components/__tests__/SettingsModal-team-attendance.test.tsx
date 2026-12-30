import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsModal } from '../SettingsModal'
import { LOOT_STYLE_PRESETS } from '@/domain/guild/loot-style-presets'

vi.mock('@/app/contexts/NotificationContext', () => {
  const value = { showNotification: vi.fn() }
  return { useNotification: () => value }
})

const LABEL = 'Raiders on several raid teams'

function renderModal(settings: Record<string, unknown>, hasRaidTeams = true) {
  const setSettings = vi.fn()
  render(
    <SettingsModal
      open
      onClose={vi.fn()}
      settings={{ ...LOOT_STYLE_PRESETS.reward_attendance.knobs, loot_style: null, rank_modifiers: {}, role_modifiers: {}, ...settings }}
      setSettings={setSettings}
      saveStatus="idle"
      advancedExpanded={false}
      setAdvancedExpanded={vi.fn()}
      guildRoles={[]}
      hasRaidTeams={hasRaidTeams}
      lootStyleLoad="ready"
      onRetryLootStyleLoad={vi.fn()}
    />,
  )
  return setSettings
}

describe('SettingsModal: raiders on several raid teams', () => {
  it.each([undefined, null, false])('scores each team on its own when the setting is %s', stored => {
    renderModal({ combined_team_attendance: stored })
    const select = screen.getByRole('combobox', { name: LABEL })
    expect(select).toHaveDisplayValue('Score teams separately')
    expect(select).toHaveAccessibleDescription("Missing one team's raid doesn't lower a raider's score with their other teams")
  })

  it('turns on and off, changing nothing else', async () => {
    const user = userEvent.setup()
    const turnOn = renderModal({ combined_team_attendance: false, decimal_places: 1 })
    await user.selectOptions(screen.getByRole('combobox', { name: LABEL }), 'Score teams together')
    expect(turnOn).toHaveBeenCalledTimes(1)
    expect(turnOn.mock.calls[0][0]).toMatchObject({ combined_team_attendance: true, decimal_places: 1 })
  })

  it.each([
    ['linear', 'Missing a raid with any of their teams counts against a raider on all of them'],
    ['points-per-raid', 'Raids with any of their teams add points. A raider at the most points can still miss raids, so choose Linear to make every miss count.'],
  ])('says what a missed raid does with %s attendance', (attendance_type, hint) => {
    renderModal({ combined_team_attendance: true, attendance_type })
    expect(screen.getByRole('combobox', { name: LABEL })).toHaveAccessibleDescription(hint)
  })

  it('is hidden from a guild without raid teams, unless it is on and has to be turned off', async () => {
    renderModal({ combined_team_attendance: false }, false)
    expect(screen.queryByRole('combobox', { name: LABEL })).not.toBeInTheDocument()

    const user = userEvent.setup()
    const turnOff = renderModal({ combined_team_attendance: true }, false)
    await user.selectOptions(screen.getByRole('combobox', { name: LABEL }), 'Score teams separately')
    expect(turnOff.mock.calls[0][0]).toMatchObject({ combined_team_attendance: false })
  })
})
