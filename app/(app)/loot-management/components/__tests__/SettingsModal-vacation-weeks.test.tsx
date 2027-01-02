import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsModal } from '../SettingsModal'
import { LOOT_STYLE_PRESETS } from '@/domain/guild/loot-style-presets'

vi.mock('@/app/contexts/NotificationContext', () => {
  const value = { showNotification: vi.fn() }
  return { useNotification: () => value }
})

function renderModal(settings: Record<string, unknown>) {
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
      hasRaidTeams={false}
      lootStyleLoad="ready"
      onRetryLootStyleLoad={vi.fn()}
    />,
  )
  return setSettings
}
const select = (name: string) => screen.getByRole('combobox', { name })

describe('SettingsModal: vacation weeks', () => {
  it.each([undefined, null, false])('are off, with no rules to set, when the setting is %s', async stored => {
    const setSettings = renderModal({ vacation_weeks_enabled: stored, decimal_places: 1 })
    expect(select('Vacation weeks')).toHaveDisplayValue('Off')
    expect(select('Vacation weeks')).toHaveAccessibleDescription('Every missed raid counts, however long a raider has gone without missing one')
    expect(screen.queryByRole('combobox', { name: 'Weeks in a row to bank one' })).not.toBeInTheDocument()
    await userEvent.setup().selectOptions(select('Vacation weeks'), 'Raiders can bank weeks off')
    expect(setSettings.mock.calls).toEqual([[expect.objectContaining({ vacation_weeks_enabled: true, decimal_places: 1 })]])
  })

  it('say the rule, and change it', async () => {
    const user = userEvent.setup()
    const setSettings = renderModal({ vacation_weeks_enabled: true, vacation_weeks_required: 10, vacation_weeks_max_banked: 2 })
    expect(select('Vacation weeks')).toHaveAccessibleDescription('Making every raid for 10 weeks in a row banks a week off. Weeks already raided this expansion count.')
    expect(select('Weeks in a row to bank one')).toHaveValue('10')
    expect(select('Most weeks banked at once')).toHaveValue('2')
    await user.selectOptions(select('Weeks in a row to bank one'), '12')
    await user.selectOptions(select('Most weeks banked at once'), '3')
    expect(setSettings.mock.calls[0][0]).toMatchObject({ vacation_weeks_required: 12, vacation_weeks_max_banked: 2 })
    expect(setSettings.mock.calls[1][0]).toMatchObject({ vacation_weeks_required: 10, vacation_weeks_max_banked: 3 })
  })
})
