'use client'

import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Calendar03Icon,
  DiceIcon,
  GiftIcon,
  Layers01Icon,
  Medal01Icon,
  Settings01Icon,
  Settings02Icon,
  UserAdd01Icon,
} from '@hugeicons/core-free-icons'
import { useId, useState } from 'react'
import {
  Modal,
  ModalHeader,
  ModalTitle,
  ModalBody,
} from '@/components/ui/modal'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/loading-spinner'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { InfoTooltip } from '@/components/ui/info-tooltip'
import { useConfirm } from '@/components/ui/confirm-modal'
import { useNotification } from '@/app/contexts/NotificationContext'
import { allRoles, getRoleDisplayName } from '@/domain/loot/spec-role-mapping'
import { toDateString } from '@/utils/date'
import { LootStylePicker } from '@/app/components/LootStylePicker'
import { lootStyleStatus } from '@/domain/guild/loot-style-presets'
import { VACATION_WEEKS_BANKED_MAX, VACATION_WEEKS_REQUIRED_MAX } from '@/domain/scoring/vacation'

interface GuildRole {
  name: string
  position: number
}

interface SettingsModalProps {
  open: boolean
  onClose: () => void
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  settings: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setSettings: (next: any) => void
  saveStatus: 'idle' | 'saving' | 'saved' | 'error'
  advancedExpanded: boolean
  setAdvancedExpanded: (v: boolean) => void
  guildRoles: GuildRole[]
  /** Whether this guild can use raid teams (Premium). */
  hasRaidTeams: boolean
  /** Whether the stored loot style (part of the settings row) has loaded. */
  lootStyleLoad: 'loading' | 'ready' | 'error'
  onRetryLootStyleLoad: () => void
}

export function SettingsModal({
  open,
  onClose,
  settings,
  setSettings,
  saveStatus,
  advancedExpanded,
  setAdvancedExpanded,
  guildRoles,
  hasRaidTeams,
  lootStyleLoad,
  onRetryLootStyleLoad,
}: SettingsModalProps) {
  const { showNotification } = useNotification()
  const { confirm, ConfirmDialog } = useConfirm()

  // Fine-tune starts open when nothing vouches for the knobs (no preset, a
  // Customised one, or a loot style we could not read) and closed when a preset
  // matches, so an existing guild sees today's settings until it picks one. The
  // starting state is fixed once the load settles; after that only the officer
  // moves it, so a pick never opens or closes the knobs under them.
  const fineTuneId = useId()
  const teamAttendanceId = useId()
  const vacationId = useId()
  const vacationWeeksRequired = settings.vacation_weeks_required ?? 8
  const vacationWeeksMaxBanked = settings.vacation_weeks_max_banked ?? 1
  const [fineTuneStart, setFineTuneStart] = useState<boolean | null>(null)
  const [fineTuneChoice, setFineTuneChoice] = useState<boolean | null>(null)
  if (fineTuneStart === null && lootStyleLoad !== 'loading') {
    const status = lootStyleStatus(settings)
    setFineTuneStart(lootStyleLoad === 'error' || status.kind === 'custom' || status.customised)
  }
  const fineTuneOpen = fineTuneChoice ?? fineTuneStart ?? true

  return (
    <>
      {/* Loot System Settings Modal */}
      <Modal open={open} onClose={() => onClose()} size="xl">
        <ModalHeader emblem="levers" onClose={() => onClose()}>
          <div className="flex items-center gap-3">
            <ModalTitle>Loot system settings</ModalTitle>
            {saveStatus === 'saving' && (
              <span className="flex items-center gap-1.5 text-12 text-muted-foreground">
                <Spinner size="xs" />
                Saving…
              </span>
            )}
            {saveStatus === 'saved' && <span className="text-12 text-success">Saved</span>}
            {saveStatus === 'error' && <span className="text-12 text-destructive">Save failed</span>}
          </div>
        </ModalHeader>
        <ModalBody className="space-y-6">
              {/* Loot style presets: one tap sets the scoring knobs below (D-19) */}
              <Card variant="unified">
                <CardHeader>
                  <CardTitle className="text-15 font-semibold flex items-center gap-2">
                    <HugeiconsIcon icon={Medal01Icon} size={18} className="text-muted-foreground" />
                    Loot style
                  </CardTitle>
                  <CardDescription>Pick how loot priority works. You can fine-tune every setting afterwards.</CardDescription>
                </CardHeader>
                <CardContent>
                  <LootStylePicker
                    variant="settings"
                    settings={settings}
                    onApply={setSettings}
                    loading={lootStyleLoad === 'loading'}
                    loadError={lootStyleLoad === 'error'}
                    onRetryLoad={onRetryLootStyleLoad}
                  />
                </CardContent>
              </Card>

              {/* Fine-tune: every existing settings card, unchanged, one tap behind a preset (D-19) */}
              <Button
                type="button"
                variant="ghost"
                aria-expanded={fineTuneOpen}
                aria-controls={fineTuneId}
                onClick={() => setFineTuneChoice(!fineTuneOpen)}
                className="w-full flex items-center justify-between py-3 px-4 bg-background-subtle hover:bg-background-elevated border border-border-strong rounded-xl h-auto"
              >
                <div className="flex items-center gap-2">
                  <HugeiconsIcon icon={Settings02Icon} size={18} className="text-muted-foreground" />
                  <span className="text-16 font-semibold text-foreground">Fine-tune</span>
                  <span className="text-12 text-muted-foreground">(optional)</span>
                </div>
                <HugeiconsIcon
                  icon={fineTuneOpen ? ArrowUp01Icon : ArrowDown01Icon}
                  size={20}
                  className="text-muted-foreground"
                />
              </Button>

              {/* hidden, not unmounted: the controls keep their state and aria-controls always resolves */}
              <div id={fineTuneId} hidden={!fineTuneOpen} className="space-y-6">

              {/* General Settings */}
              <Card variant="unified">
                <CardHeader>
                  <CardTitle className="text-15 font-semibold flex items-center gap-2">
                    <HugeiconsIcon icon={Settings01Icon} size={18} className="text-muted-foreground" />
                    General settings
                  </CardTitle>
                  <CardDescription>How Loot Scores are shown.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div>
                    <Label className="block mb-2">Score precision</Label>
                    <Select
                      variant="pill"
                      value={settings.decimal_places}
                      onChange={(e) => setSettings({ ...settings, decimal_places: Number(e.target.value) })}
                      className="bg-background-elevated"
                    >
                      <option value="0">Whole numbers (e.g., 42)</option>
                      <option value="1">One decimal (e.g., 42.5)</option>
                      <option value="2">Two decimals (e.g., 42.50)</option>
                    </Select>
                    <p className="text-muted-foreground text-12 mt-1">How many decimal places to show</p>
                  </div>
                </CardContent>
              </Card>

              {/* Attendance Settings - Basic */}
              <Card variant="unified">
                <CardHeader>
                  <CardTitle className="text-15 font-semibold flex items-center gap-2">
                    <HugeiconsIcon icon={Calendar03Icon} size={18} className="text-muted-foreground" />
                    Attendance
                  </CardTitle>
                  <CardDescription>How attendance adds to a Loot Score. Raiders who show up more get more points.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="mb-2 inline-flex items-center gap-1"><Label>Type of attendance bonus</Label> <InfoTooltip content="How attendance points are calculated. Points-per-raid gives flat points, linear scales with %, breakpoint gives fixed bonuses at thresholds." iconSize={12} /></div>
                      <Select
                        variant="pill"
                        value={settings.attendance_type}
                        onChange={(e) => setSettings({ ...settings, attendance_type: e.target.value as 'linear' | 'breakpoint' | 'points-per-raid' })}
                        className="bg-background-elevated"
                      >
                        <option value="points-per-raid">Points per raid</option>
                        <option value="linear">Linear (percentage)</option>
                        <option value="breakpoint">Breakpoint</option>
                      </Select>
                      <p className="text-muted-foreground text-12 mt-1">
                        {settings.attendance_type === 'points-per-raid'
                          ? 'Flat points per raid: signup + attendance = 1 point/raid'
                          : settings.attendance_type === 'linear'
                          ? 'Scales with % of raids attended'
                          : 'Fixed bonus at attendance thresholds'}
                      </p>
                    </div>

                    <div>
                      <div className="mb-2 inline-flex items-center gap-1"><Label>Rolling attendance period (weeks)</Label> <InfoTooltip content="How far back to look when calculating attendance. Only raids within this window count toward a raider's score." iconSize={12} /></div>
                      <Input
                        variant="pill"
                        type="number"
                        inputMode="numeric"
                        min="1"
                        value={settings.rolling_attendance_weeks}
                        onChange={(e) => setSettings({ ...settings, rolling_attendance_weeks: Number(e.target.value) })}
                        className="bg-background-elevated"
                      />
                      <p className="text-muted-foreground text-12 mt-1">How many weeks to track attendance</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="mb-2 inline-flex items-center gap-1"><Label>Minimum raids per week for full credit</Label> <InfoTooltip content="If a raider attends at least this many raids in a calendar week, the week counts as full attendance. Helps shift workers who can't make every raid. Leave blank to require all scheduled raids." iconSize={12} /></div>
                      <Input
                        variant="pill"
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max="7"
                        placeholder="Off"
                        value={settings.weekly_attendance_minimum ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value
                          setSettings({
                            ...settings,
                            weekly_attendance_minimum: raw === '' ? null : Number(raw),
                          })
                        }}
                        className="bg-background-elevated"
                      />
                      <p className="text-muted-foreground text-12 mt-1">
                        {settings.weekly_attendance_minimum
                          ? `Attending ${settings.weekly_attendance_minimum}+ raids in a week = full weekly credit`
                          : 'Off: every scheduled raid counts toward the week'}
                      </p>
                    </div>

                    <div>
                      <div className="mb-2 inline-flex items-center gap-1"><Label>Weekly raid reset day</Label> <InfoTooltip content="Anchors the attendance week to your region's raid lockout reset. Raids in the current reset week don't count toward scoring until the next reset, so officers can finish entering attendance without it shifting priorities mid-evening." iconSize={12} /></div>
                      <Select
                        variant="pill"
                        value={String(settings.week_reset_day ?? 2)}
                        onChange={(e) => setSettings({ ...settings, week_reset_day: Number(e.target.value) })}
                        className="bg-background-elevated"
                      >
                        <option value="2">Tuesday (NA)</option>
                        <option value="3">Wednesday (EU)</option>
                        <option value="4">Thursday (KR/TW/CN)</option>
                        <option value="0">Sunday</option>
                        <option value="1">Monday</option>
                        <option value="5">Friday</option>
                        <option value="6">Saturday</option>
                      </Select>
                      <p className="text-muted-foreground text-12 mt-1">In-progress reset weeks are excluded until the next reset</p>
                    </div>
                  </div>

                  {/* A guild that left Premium keeps its teams and this setting, so it can still turn it off. */}
                  {(hasRaidTeams || settings.combined_team_attendance) && (
                    <div>
                      <div className="mb-2 inline-flex items-center gap-1"><Label htmlFor={teamAttendanceId}>Raiders on several raid teams</Label> <InfoTooltip content="For guilds whose raiders are on more than one team, such as a 10-man and a 40-man. Scoring teams together gives each raider the same attendance on every team's Master Sheet." iconSize={12} /></div>
                      <Select
                        id={teamAttendanceId}
                        variant="pill"
                        value={settings.combined_team_attendance ? 'together' : 'separate'}
                        onChange={(e) => setSettings({ ...settings, combined_team_attendance: e.target.value === 'together' })}
                        className="bg-background-elevated"
                        aria-describedby={`${teamAttendanceId}-hint`}
                      >
                        <option value="separate">Score teams separately</option>
                        <option value="together">Score teams together</option>
                      </Select>
                      <p id={`${teamAttendanceId}-hint`} className="text-muted-foreground text-12 mt-1">
                        {!settings.combined_team_attendance
                          ? "Missing one team's raid doesn't lower a raider's score with their other teams"
                          : settings.attendance_type === 'points-per-raid'
                          ? "Raids with any of their teams add points. A raider at the most points can still miss raids, so choose Linear to make every miss count."
                          : "Missing a raid with any of their teams counts against a raider on all of them"}
                      </p>
                    </div>
                  )}

                  <div>
                    <div className="mb-2 inline-flex items-center gap-1"><Label htmlFor={vacationId}>Vacation weeks</Label> <InfoTooltip content="A reward for steady attendance. An officer uses a raider's banked week for them on the Attendance page, and the raids they miss that week count as made." iconSize={12} /></div>
                    <Select
                      id={vacationId}
                      variant="pill"
                      value={settings.vacation_weeks_enabled ? 'on' : 'off'}
                      onChange={(e) => setSettings({ ...settings, vacation_weeks_enabled: e.target.value === 'on' })}
                      className="bg-background-elevated"
                      aria-describedby={`${vacationId}-hint`}
                    >
                      <option value="off">Off</option>
                      <option value="on">Raiders can bank weeks off</option>
                    </Select>
                    <p id={`${vacationId}-hint`} className="text-muted-foreground text-12 mt-1">
                      {settings.vacation_weeks_enabled
                        ? `Making every raid for ${vacationWeeksRequired === 1 ? 'a week' : `${vacationWeeksRequired} weeks in a row`} banks a week off. Weeks already raided this expansion count.`
                        : 'Every missed raid counts, however long a raider has gone without missing one'}
                    </p>
                    {settings.vacation_weeks_enabled && (
                      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor={`${vacationId}-required`} className="block mb-2">Weeks in a row to bank one</Label>
                          <Select
                            id={`${vacationId}-required`}
                            variant="pill"
                            value={String(vacationWeeksRequired)}
                            onChange={(e) => setSettings({ ...settings, vacation_weeks_required: Number(e.target.value) })}
                            className="bg-background-elevated"
                          >
                            {Array.from({ length: VACATION_WEEKS_REQUIRED_MAX }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
                          </Select>
                        </div>
                        <div>
                          <Label htmlFor={`${vacationId}-banked`} className="block mb-2">Most weeks banked at once</Label>
                          <Select
                            id={`${vacationId}-banked`}
                            variant="pill"
                            value={String(vacationWeeksMaxBanked)}
                            onChange={(e) => setSettings({ ...settings, vacation_weeks_max_banked: Number(e.target.value) })}
                            className="bg-background-elevated"
                          >
                            {Array.from({ length: VACATION_WEEKS_BANKED_MAX }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
                          </Select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Linear: show max bonus */}
                  {settings.attendance_type === 'linear' && (
                    <Card variant="nested" className="p-4">
                      <div className="w-full sm:w-1/3">
                        <Label className="block mb-2">Maximum attendance bonus</Label>
                        <Input
                          variant="pill"
                          type="number"
                          inputMode="numeric"
                          value={settings.max_attendance_bonus}
                          onChange={(e) => setSettings({ ...settings, max_attendance_bonus: Number(e.target.value) })}
                          placeholder="Points"
                          className="bg-background-elevated"
                        />
                        <p className="text-muted-foreground text-12 mt-1">Bonus at 100% attendance</p>
                      </div>
                    </Card>
                  )}

                  {/* Breakpoint: show all tiers */}
                  {settings.attendance_type === 'breakpoint' && (
                    <Card variant="nested" className="p-4">
                      <p className="text-muted-foreground text-12 mb-3">Configure bonus points for different attendance thresholds (points | threshold %)</p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <Label size="sm" className="block text-muted-foreground mb-1">Max attendance</Label>
                          <div className="flex gap-2">
                            <Input
                              variant="pill"
                              size="sm"
                              type="number"
                              inputMode="numeric"
                              value={settings.max_attendance_bonus}
                              onChange={(e) => setSettings({ ...settings, max_attendance_bonus: Number(e.target.value) })}
                              placeholder="Points"
                              className="bg-background-elevated"
                            />
                            <Input
                              variant="pill"
                              size="sm"
                              type="number"
                              inputMode="numeric"
                              step="0.1"
                              value={settings.max_attendance_threshold}
                              onChange={(e) => setSettings({ ...settings, max_attendance_threshold: Number(e.target.value) })}
                              placeholder="Threshold"
                              className="bg-background-elevated"
                            />
                          </div>
                        </div>
                        <div>
                          <Label size="sm" className="block text-muted-foreground mb-1">Middle attendance</Label>
                          <div className="flex gap-2">
                            <Input
                              variant="pill"
                              size="sm"
                              type="number"
                              inputMode="numeric"
                              value={settings.middle_attendance_bonus}
                              onChange={(e) => setSettings({ ...settings, middle_attendance_bonus: Number(e.target.value) })}
                              placeholder="Points"
                              className="bg-background-elevated"
                            />
                            <Input
                              variant="pill"
                              size="sm"
                              type="number"
                              inputMode="numeric"
                              step="0.1"
                              value={settings.middle_attendance_threshold}
                              onChange={(e) => setSettings({ ...settings, middle_attendance_threshold: Number(e.target.value) })}
                              placeholder="Threshold"
                              className="bg-background-elevated"
                            />
                          </div>
                        </div>
                        <div>
                          <Label size="sm" className="block text-muted-foreground mb-1">Bottom attendance</Label>
                          <div className="flex gap-2">
                            <Input
                              variant="pill"
                              size="sm"
                              type="number"
                              inputMode="numeric"
                              value={settings.bottom_attendance_bonus}
                              onChange={(e) => setSettings({ ...settings, bottom_attendance_bonus: Number(e.target.value) })}
                              placeholder="Points"
                              className="bg-background-elevated"
                            />
                            <Input
                              variant="pill"
                              size="sm"
                              type="number"
                              inputMode="numeric"
                              step="0.1"
                              value={settings.bottom_attendance_threshold}
                              onChange={(e) => setSettings({ ...settings, bottom_attendance_threshold: Number(e.target.value) })}
                              placeholder="Threshold"
                              className="bg-background-elevated"
                            />
                          </div>
                        </div>
                      </div>
                    </Card>
                  )}

                  {/* Points-per-raid: show max cap */}
                  {settings.attendance_type === 'points-per-raid' && (
                    <Card variant="nested" className="p-4">
                      <div className="w-full sm:w-1/3">
                        <Label className="block mb-2">Max points cap</Label>
                        <Input
                          variant="pill"
                          type="number"
                          inputMode="numeric"
                          value={settings.max_attendance_bonus}
                          onChange={(e) => setSettings({ ...settings, max_attendance_bonus: Number(e.target.value) })}
                          placeholder="Points"
                          className="bg-background-elevated"
                        />
                        <p className="text-muted-foreground text-12 mt-1">
                          Max possible: {settings.rolling_attendance_weeks * 2} pts ({settings.rolling_attendance_weeks} weeks × 2 raids)
                        </p>
                      </div>
                    </Card>
                  )}

                  {/* Raid Signups */}
                  <div className="border-t border-border pt-4">
                    <p className="text-13 font-medium text-foreground mb-3">Raid signups</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label className="block mb-2">Use raid signups for attendance</Label>
                        <Select
                          variant="pill"
                          value={settings.use_signups ? 'yes' : 'no'}
                          onChange={(e) => setSettings({ ...settings, use_signups: e.target.value === 'yes' })}
                          className="bg-background-elevated"
                        >
                          <option value="no">No</option>
                          <option value="yes">Yes</option>
                        </Select>
                        <p className="text-muted-foreground text-12 mt-1">Give bonus for signing up to raids</p>
                      </div>

                      <div>
                        <Label className="block mb-2">
                          {settings.attendance_type === 'points-per-raid'
                            ? 'Signup points (per raid)'
                            : 'Signup % of attendance (decimal)'}
                        </Label>
                        <Input
                          variant="pill"
                          type="number"
                          inputMode="numeric"
                          min="0"
                          max="1"
                          step="0.05"
                          value={settings.signup_weight}
                          onChange={(e) => setSettings({ ...settings, signup_weight: Number(e.target.value) })}
                          disabled={settings.attendance_type !== 'points-per-raid' && !settings.use_signups}
                          className="bg-background-elevated"
                        />
                        <p className="text-muted-foreground text-12 mt-1">
                          {settings.attendance_type === 'points-per-raid'
                            ? `Signup: ${settings.signup_weight} pts, Attend: ${(1 - settings.signup_weight).toFixed(2)} pts per raid`
                            : 'Portion of attendance bonus from signups'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Attendance Penalties */}
                  <div className="border-t border-border pt-4">
                    <p className="text-13 font-medium text-foreground mb-3">Penalties</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label className="block mb-2">Late show / leave early penalty</Label>
                        <Select
                          variant="pill"
                          value={settings.late_early_penalty_enabled ? 'yes' : 'no'}
                          onChange={(e) => setSettings({ ...settings, late_early_penalty_enabled: e.target.value === 'yes' })}
                          className="bg-background-elevated"
                        >
                          <option value="no">No</option>
                          <option value="yes">Yes</option>
                        </Select>
                        <p className="text-muted-foreground text-12 mt-1">Penalize partial attendance</p>
                      </div>

                      <div>
                        <Label className="block mb-2">Penalty value</Label>
                        <Input
                          variant="pill"
                          type="number"
                          inputMode="numeric"
                          step="0.05"
                          value={settings.late_early_penalty_value}
                          onChange={(e) => setSettings({ ...settings, late_early_penalty_value: Number(e.target.value) })}
                          disabled={!settings.late_early_penalty_enabled}
                          className="bg-background-elevated"
                        />
                        <p className="text-muted-foreground text-12 mt-1">Attendance deduction for late/early</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Advanced Settings - Collapsible */}
              <div className="space-y-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setAdvancedExpanded(!advancedExpanded)}
                  className="w-full flex items-center justify-between py-3 px-4 bg-background-subtle hover:bg-background-elevated border border-border-strong rounded-xl h-auto"
                >
                  <div className="flex items-center gap-2">
                    <HugeiconsIcon icon={Settings02Icon} size={18} className="text-muted-foreground" />
                    <span className="text-16 font-semibold text-foreground">Advanced settings</span>
                    <span className="text-12 text-muted-foreground">(optional)</span>
                  </div>
                  <HugeiconsIcon
                    icon={advancedExpanded ? ArrowUp01Icon : ArrowDown01Icon}
                    size={20}
                    className="text-muted-foreground"
                  />
                </Button>

                {advancedExpanded && (
                  <div className="space-y-4 pt-2">
                    {/* New Members - Combined Policy and Trial System */}
                    <Card variant="unified">
                      <CardHeader>
                        <CardTitle className="text-15 font-semibold flex items-center gap-2">
                          <HugeiconsIcon icon={UserAdd01Icon} size={18} className="text-muted-foreground" />
                          New members
                        </CardTitle>
                        <CardDescription>When new members can win loot, and how trials work.</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-6">
                        {/* Attendance Calculation Mode */}
                        <div className="space-y-3">
                          <p className="text-13 font-medium text-foreground">Attendance calculation</p>
                          <label className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${settings.new_member_mode === 'raw' ? 'border-accent bg-accent/5' : 'border-border hover:border-border-strong'}`}>
                            <input
                              type="radio"
                              name="new_member_mode"
                              value="raw"
                              checked={settings.new_member_mode === 'raw'}
                              onChange={() => setSettings({ ...settings, new_member_mode: 'raw' })}
                              className="mt-1"
                            />
                            <div>
                              <div className="font-medium text-foreground">Raw attendance</div>
                              <div className="text-muted-foreground text-13">Scored against the full rolling window. New members have lower priority until they&apos;ve attended enough raids.</div>
                            </div>
                          </label>

                          <label className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${settings.new_member_mode === 'fair' ? 'border-accent bg-accent/5' : 'border-border hover:border-border-strong'}`}>
                            <input
                              type="radio"
                              name="new_member_mode"
                              value="fair"
                              checked={settings.new_member_mode === 'fair'}
                              onChange={() => setSettings({ ...settings, new_member_mode: 'fair' })}
                              className="mt-1"
                            />
                            <div>
                              <div className="font-medium text-foreground">Fair attendance</div>
                              <div className="text-muted-foreground text-13">Only counts raids since the member joined the guild. New members who keep showing up can compete equally.</div>
                            </div>
                          </label>

                          <label className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${settings.new_member_mode === 'minimum_gate' ? 'border-accent bg-accent/5' : 'border-border hover:border-border-strong'}`}>
                            <input
                              type="radio"
                              name="new_member_mode"
                              value="minimum_gate"
                              checked={settings.new_member_mode === 'minimum_gate'}
                              onChange={() => setSettings({ ...settings, new_member_mode: 'minimum_gate' })}
                              className="mt-1"
                            />
                            <div>
                              <div className="font-medium text-foreground">Minimum raids required</div>
                              <div className="text-muted-foreground text-13">Members have to attend a minimum number of raids before they can win loot. After that, they&apos;re scored with fair attendance.</div>
                            </div>
                          </label>

                          {settings.new_member_mode === 'minimum_gate' && (
                            <div className="ml-7 mt-2">
                              <div className="mb-2 inline-flex items-center gap-1"><Label>Minimum raids before eligible</Label> <InfoTooltip content="New members must attend this many raids before they can receive loot. Their score still tracks in the background." iconSize={12} /></div>
                              <Input
                                variant="pill"
                                type="number"
                                inputMode="numeric"
                                min="1"
                                max="20"
                                value={settings.minimum_raid_days}
                                onChange={(e) => setSettings({ ...settings, minimum_raid_days: Number(e.target.value) })}
                                className="bg-background-elevated w-24"
                              />
                              <p className="text-muted-foreground text-12 mt-1">Members must attend this many raids before they can receive loot.</p>
                            </div>
                          )}
                        </div>

                        {/* Trial System */}
                        <div className="space-y-4 pt-2 border-t border-border">
                          <p className="text-13 font-medium text-foreground pt-2">Trial system</p>
                          <p className="text-muted-foreground text-12 -mt-2">Apply a score penalty to members on trial status until promoted to full member.</p>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <div className="mb-2 inline-flex items-center gap-1"><Label>Enable trial penalty</Label> <InfoTooltip content="Applies a score penalty to trial members, giving established raiders priority. Removed when promoted to full member." iconSize={12} /></div>
                              <Select
                                variant="pill"
                                value={settings.trial_penalty_enabled ? 'yes' : 'no'}
                                onChange={(e) => setSettings({ ...settings, trial_penalty_enabled: e.target.value === 'yes' })}
                                className="bg-background-elevated"
                              >
                                <option value="no">No</option>
                                <option value="yes">Yes</option>
                              </Select>
                            </div>

                            <div>
                              <Label className="block mb-2">Trial penalty value</Label>
                              <Input
                                variant="pill"
                                type="number"
                                inputMode="numeric"
                                step="0.5"
                                value={settings.trial_penalty_value}
                                onChange={(e) => setSettings({ ...settings, trial_penalty_value: Number(e.target.value) })}
                                disabled={!settings.trial_penalty_enabled}
                                className="bg-background-elevated"
                              />
                              <p className="text-muted-foreground text-11 mt-1">Negative value reduces trial member scores</p>
                            </div>
                          </div>

                          <div>
                            <Label className="block mb-2">New members start as trial</Label>
                            <Select
                              variant="pill"
                              value={settings.new_members_start_as_trial ? 'yes' : 'no'}
                              onChange={(e) => setSettings({ ...settings, new_members_start_as_trial: e.target.value === 'yes' })}
                              className="bg-background-elevated"
                            >
                              <option value="no">No</option>
                              <option value="yes">Yes</option>
                            </Select>
                            <p className="text-muted-foreground text-11 mt-1">When enabled, new members start on trial status</p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <Label className="block mb-2">Auto-promote trials</Label>
                              <Select
                                variant="pill"
                                value={settings.trial_auto_promote_enabled ? 'yes' : 'no'}
                                onChange={(e) => setSettings({ ...settings, trial_auto_promote_enabled: e.target.value === 'yes' })}
                                className="bg-background-elevated"
                              >
                                <option value="no">No</option>
                                <option value="yes">Yes</option>
                              </Select>
                            </div>

                            <div>
                              <Label className="block mb-2">Weeks until promotion</Label>
                              <Input
                                variant="pill"
                                type="number"
                                inputMode="numeric"
                                min="1"
                                max="52"
                                value={settings.trial_auto_promote_weeks}
                                onChange={(e) => setSettings({ ...settings, trial_auto_promote_weeks: Number(e.target.value) })}
                                disabled={!settings.trial_auto_promote_enabled}
                                className="bg-background-elevated"
                              />
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    {/* Bad Luck Prevention (BLP) */}
                    <Card variant="unified">
                      <CardHeader>
                        <CardTitle className="text-15 font-semibold flex items-center gap-2">
                          <HugeiconsIcon icon={DiceIcon} size={18} className="text-muted-foreground" />
                          Bad luck prevention
                        </CardTitle>
                        <CardDescription>Adds points for raiders who keep losing out on items they want. A raider is &quot;in running&quot; when they ranked the item and attended the raid. If they don&apos;t get it, their BLP bonus goes up. It resets to 0 when they win the item.</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-3 gap-4">
                          <div>
                            <Label className="block mb-2">Enable BLP tracking</Label>
                            <Select
                              variant="pill"
                              value={settings.blp_enabled ? 'yes' : 'no'}
                              onChange={(e) => setSettings({ ...settings, blp_enabled: e.target.value === 'yes' })}
                              className="bg-background-elevated"
                            >
                              <option value="no">No</option>
                              <option value="yes">Yes</option>
                            </Select>
                          </div>

                          <div>
                            <div className="mb-2 inline-flex items-center gap-1"><Label>Bonus per loss</Label> <InfoTooltip content="How many points a raider gains each time they're in running for an item but don't receive it." iconSize={12} /></div>
                            <Input
                              variant="pill"
                              type="number"
                              inputMode="numeric"
                              step="0.01"
                              min="0.01"
                              max="10"
                              value={settings.blp_increment}
                              onChange={(e) => setSettings({ ...settings, blp_increment: Number(e.target.value) })}
                              disabled={!settings.blp_enabled}
                              className="bg-background-elevated"
                            />
                          </div>

                          <div>
                            <div className="mb-2 inline-flex items-center gap-1"><Label>Maximum bonus</Label> <InfoTooltip content="The most bad luck protection a raider can build up. Stops scores from running away after a long absence." iconSize={12} /></div>
                            <Input
                              variant="pill"
                              type="number"
                              inputMode="numeric"
                              step="0.1"
                              min="0.1"
                              max="50"
                              value={settings.blp_maximum}
                              onChange={(e) => setSettings({ ...settings, blp_maximum: Number(e.target.value) })}
                              disabled={!settings.blp_enabled}
                              className="bg-background-elevated"
                            />
                          </div>

                          <div>
                            <div className="mb-2 inline-flex items-center gap-1"><Label>Include benched raiders</Label> <InfoTooltip content="Count benched raiders as in running. They showed up but officers sat them, so they earn BLP even though they couldn't roll." iconSize={12} /></div>
                            <Select
                              variant="pill"
                              value={settings.blp_includes_benched ? 'yes' : 'no'}
                              onChange={(e) => setSettings({ ...settings, blp_includes_benched: e.target.value === 'yes' })}
                              disabled={!settings.blp_enabled}
                              className="bg-background-elevated"
                            >
                              <option value="no">No</option>
                              <option value="yes">Yes</option>
                            </Select>
                          </div>

                          <div>
                            <div className="mb-2 inline-flex items-center gap-1"><Label>Hard reset</Label> <InfoTooltip content="Hides every raid before this anchor from bad luck protection, so accrued BLP restarts at zero. Loot and attendance history are untouched. Clear the anchor to bring the old values back." iconSize={12} /></div>
                            {settings.blp_reset_at && (
                              <p className="text-foreground-secondary text-12 mt-1 mb-1">
                                Anchor: <span className="tabular-nums">{settings.blp_reset_at}</span>
                              </p>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              className="w-full"
                              disabled={!settings.blp_enabled}
                              onClick={() => {
                                const today = toDateString(new Date())
                                confirm({
                                  title: 'Reset bad luck protection?',
                                  description: `Raids before ${today} will no longer count toward BLP, so every raider's bonus restarts at zero. Your loot and attendance history won't change, and you can undo this.`,
                                  confirmLabel: 'Reset BLP',
                                  variant: 'danger',
                                  onConfirm: () => {
                                    setSettings({ ...settings, blp_reset_at: today })
                                    showNotification('success', `Bad luck protection reset to ${today}.`)
                                  },
                                })
                              }}
                            >
                              {settings.blp_reset_at ? 'Reset again' : 'Reset now'}
                            </Button>
                            {settings.blp_reset_at && (
                              <Button
                                variant="link"
                                size="sm"
                                className="mt-1 text-11 h-auto p-0"
                                onClick={() => {
                                  setSettings({ ...settings, blp_reset_at: null })
                                  showNotification('success', 'BLP anchor cleared. Full history counts again.')
                                }}
                              >
                                Clear anchor
                              </Button>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    {/* Loot List Rules */}
                    <Card variant="unified">
                      <CardHeader>
                        <CardTitle className="text-15 font-semibold flex items-center gap-2">
                          <HugeiconsIcon icon={Layers01Icon} size={18} className="text-muted-foreground" />
                          Loot list rules
                        </CardTitle>
                        <CardDescription>What raiders can put in each priority bracket.</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div>
                            <div className="mb-2 inline-flex items-center gap-1"><Label>Allocation points</Label> <InfoTooltip content="How many allocation points (from Reserved and Limited items) a raider can spend in each bracket. Unlimited items cost 0." iconSize={12} /></div>
                            <Select
                              variant="pill"
                              value={settings.max_allocation_points_per_bracket}
                              onChange={(e) => setSettings({ ...settings, max_allocation_points_per_bracket: Number(e.target.value) })}
                              className="bg-background-elevated"
                            >
                              {[1, 2, 3, 4, 5, 6].map(n => (
                                <option key={n} value={n}>{n}</option>
                              ))}
                            </Select>
                            <p className="text-muted-foreground text-12 mt-1">Max per bracket</p>
                          </div>

                          <div>
                            <div className="mb-2 inline-flex items-center gap-1"><Label>Same category</Label> <InfoTooltip content="How many items of the same equipment type (e.g. weapon, chest) a raider can place in each bracket. Tokens are excluded from this limit." iconSize={12} /></div>
                            <Select
                              variant="pill"
                              value={settings.max_category_per_bracket}
                              onChange={(e) => setSettings({ ...settings, max_category_per_bracket: Number(e.target.value) })}
                              className="bg-background-elevated"
                            >
                              {[1, 2, 3, 4, 5, 6].map(n => (
                                <option key={n} value={n}>{n}</option>
                              ))}
                            </Select>
                            <p className="text-muted-foreground text-12 mt-1">Max per bracket</p>
                          </div>

                          <div>
                            <Label className="block mb-2">Limit tier tokens</Label>
                            <Select
                              variant="pill"
                              value={settings.enforce_slot_restrictions ? 'yes' : 'no'}
                              onChange={(e) => setSettings({ ...settings, enforce_slot_restrictions: e.target.value === 'yes' })}
                              className="bg-background-elevated"
                            >
                              <option value="no">No</option>
                              <option value="yes">Yes</option>
                            </Select>
                            <p className="text-muted-foreground text-12 mt-1">Restrict tokens per bracket</p>
                          </div>
                        </div>

                        {settings.enforce_slot_restrictions && (
                          <Card variant="nested" className="p-4">
                            <div className="w-full sm:w-1/3">
                              <div className="mb-2 inline-flex items-center gap-1"><Label>Max tier tokens</Label> <InfoTooltip content="How many tier token items a raider can place in each bracket." iconSize={12} /></div>
                              <Select
                                variant="pill"
                                value={settings.max_tokens_per_bracket}
                                onChange={(e) => setSettings({ ...settings, max_tokens_per_bracket: Number(e.target.value) })}
                                className="bg-background-elevated"
                              >
                                {[1, 2, 3, 4, 5, 6].map(n => (
                                  <option key={n} value={n}>{n}</option>
                                ))}
                              </Select>
                              <p className="text-muted-foreground text-12 mt-1">Per bracket</p>
                            </div>
                          </Card>
                        )}

                        <div>
                          <div className="w-full sm:w-1/3">
                            <Label className="block mb-2">Lock awarded ranks</Label>
                            <Select
                              variant="pill"
                              value={settings.award_slot_lock_enabled ? 'yes' : 'no'}
                              onChange={(e) => setSettings({ ...settings, award_slot_lock_enabled: e.target.value === 'yes' })}
                              className="bg-background-elevated"
                            >
                              <option value="no">No</option>
                              <option value="yes">Yes</option>
                            </Select>
                          </div>
                          <p className="text-muted-foreground text-12 mt-1">Once a raider receives an item from their approved list, the rank it sat in stays locked to that item for the rest of the tier. Officers can release a lock by removing the item.</p>
                        </div>
                      </CardContent>
                    </Card>

                    {/* Rank, Role, Class Bonuses */}
                    <Card variant="unified">
                      <CardHeader>
                        <CardTitle className="text-15 font-semibold flex items-center gap-2">
                          <HugeiconsIcon icon={Medal01Icon} size={18} className="text-muted-foreground" />
                          Rank, role and class bonuses
                        </CardTitle>
                        <CardDescription>Give bonuses for guild rank, raid role, class or individual raiders.</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">

                      <div>
                        <Label className="block mb-2">Guild ranks give bonuses (positive or negative)</Label>
                        <Select
                          variant="pill"
                          value={settings.guild_rank_bonuses_enabled ? 'yes' : 'no'}
                          onChange={(e) => setSettings({ ...settings, guild_rank_bonuses_enabled: e.target.value === 'yes' })}
                          className="bg-background-elevated"
                        >
                          <option value="no">No</option>
                          <option value="yes">Yes</option>
                        </Select>
                      </div>

                      {settings.guild_rank_bonuses_enabled && (
                        <Card variant="nested" className="p-4 space-y-3">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-13 font-medium text-foreground">Rank bonuses</p>
                            <p className="text-11 text-muted-foreground">Can be positive or negative. For negative, use - before number (e.g., -1)</p>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {[...guildRoles].sort((a, b) => b.position - a.position).map((role) => (
                              <div key={role.name}>
                                <Label size="sm" className="block text-foreground-muted mb-1">{role.name}</Label>
                                <Input
                                  variant="pill"
                                  size="sm"
                                  type="number"
                                  inputMode="numeric"
                                  step="0.1"
                                  value={settings.rank_modifiers[role.name] === 0 || settings.rank_modifiers[role.name] === undefined ? '' : settings.rank_modifiers[role.name]}
                                  onChange={(e) => {
                                    const newModifiers = { ...settings.rank_modifiers }
                                    if (e.target.value === '') {
                                      newModifiers[role.name] = 0
                                    } else {
                                      newModifiers[role.name] = Number(e.target.value)
                                    }
                                    setSettings({
                                      ...settings,
                                      rank_modifiers: newModifiers
                                    })
                                  }}
                                  placeholder="0"
                                  className="bg-background-elevated"
                                />
                              </div>
                            ))}
                          </div>
                          <p className="text-11 text-accent mt-2">
                            Give every raider a role in the Master Sheet first, or these bonuses won&apos;t calculate.
                          </p>
                        </Card>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <div className="mb-2 inline-flex items-center gap-1"><Label>Role bonus priority on single item</Label> <InfoTooltip content="When enabled, raiders whose role matches an item's role tag (e.g. Tank) get a score boost for that item." iconSize={12} /></div>
                          <Select
                            variant="pill"
                            value={settings.role_bonus_priority_single_item ? 'yes' : 'no'}
                            onChange={(e) => setSettings({ ...settings, role_bonus_priority_single_item: e.target.value === 'yes' })}
                            className="bg-background-elevated"
                          >
                            <option value="no">No</option>
                            <option value="yes">Yes</option>
                          </Select>
                          <p className="text-muted-foreground text-11 mt-1">Boost priority for the intended role when an item has a role tag (e.g., Tank gear)</p>
                        </div>

                        <div>
                          <Label className="block mb-2">Class bonus priority on single item</Label>
                          <Select
                            variant="pill"
                            value={settings.class_bonus_priority_single_item ? 'yes' : 'no'}
                            onChange={(e) => setSettings({ ...settings, class_bonus_priority_single_item: e.target.value === 'yes' })}
                            className="bg-background-elevated"
                          >
                            <option value="no">No</option>
                            <option value="yes">Yes</option>
                          </Select>
                          <p className="text-muted-foreground text-11 mt-1">Boost priority for specific classes when an item has a class tag</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <Label className="block mb-2">Raid roles overall bonus priority</Label>
                          <Select
                            variant="pill"
                            value={settings.raid_roles_overall_bonus_priority ? 'yes' : 'no'}
                            onChange={(e) => setSettings({ ...settings, raid_roles_overall_bonus_priority: e.target.value === 'yes' })}
                            className="bg-background-elevated"
                          >
                            <option value="no">No</option>
                            <option value="yes">Yes</option>
                          </Select>
                          <p className="text-muted-foreground text-11 mt-1">Give certain raid roles (Tank, Healer, DPS) a global score bonus</p>
                        </div>

                        <div>
                          <Label className="block mb-2">Single raider overall bonus</Label>

                          <Select
                            variant="pill"
                            value={settings.single_raider_overall_bonus ? 'yes' : 'no'}
                            onChange={(e) => setSettings({ ...settings, single_raider_overall_bonus: e.target.value === 'yes' })}
                            className="bg-background-elevated"
                          >
                            <option value="no">No</option>
                            <option value="yes">Yes</option>
                          </Select>
                          <p className="text-muted-foreground text-11 mt-1">Give individual raiders a custom bonus or penalty, permanent or just for the week. Set amounts on the Priorities tab.</p>
                        </div>
                      </div>

                      {settings.raid_roles_overall_bonus_priority && (
                        <Card variant="nested" className="p-4 space-y-3">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-13 font-medium text-foreground">Role bonuses</p>
                            <p className="text-11 text-muted-foreground">Can be positive or negative. For negative, use - before number (e.g., -1)</p>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {allRoles.map((role) => (
                              <div key={role}>
                                <Label size="sm" className="block text-foreground-muted mb-1">{getRoleDisplayName(role)}</Label>
                                <Input
                                  variant="pill"
                                  size="sm"
                                  type="number"
                                  inputMode="numeric"
                                  step="0.1"
                                  value={settings.role_modifiers[role] === 0 || settings.role_modifiers[role] === undefined ? '' : settings.role_modifiers[role]}
                                  onChange={(e) => {
                                    const newModifiers = { ...settings.role_modifiers }
                                    if (e.target.value === '') {
                                      newModifiers[role] = 0
                                    } else {
                                      newModifiers[role] = Number(e.target.value)
                                    }
                                    setSettings({
                                      ...settings,
                                      role_modifiers: newModifiers
                                    })
                                  }}
                                  placeholder="0"
                                  className="bg-background-elevated"
                                />
                              </div>
                            ))}
                          </div>
                          <p className="text-11 text-accent mt-2">
                            Roles come from each raider&apos;s spec, so check that specs are set correctly.
                          </p>
                        </Card>
                      )}

                      {settings.single_raider_overall_bonus && (
                        <Card variant="nested" className="p-4">
                          <p className="text-12 text-muted-foreground">
                            Set each raider&apos;s bonus or penalty on the <span className="text-accent font-medium">Priorities</span> tab, under &quot;Raider bonuses.&quot; You can give a permanent modifier or one that falls off at the next weekly reset.
                          </p>
                        </Card>
                      )}

                      <div>
                        <Label className="block mb-2">Single raider bonus on single item</Label>
                        <Select
                          variant="pill"
                          value={settings.single_raider_bonus_single_item ? 'yes' : 'no'}
                          onChange={(e) => setSettings({ ...settings, single_raider_bonus_single_item: e.target.value === 'yes' })}
                          className="bg-background-elevated"
                        >
                          <option value="no">No</option>
                          <option value="yes">Yes</option>
                        </Select>
                        <p className="text-muted-foreground text-11 mt-1">Allow boosting a specific raider&apos;s priority on a specific item</p>
                      </div>
                      </CardContent>
                    </Card>

                    {/* Donations */}
                    <Card variant="unified">
                      <CardHeader>
                        <CardTitle className="text-15 font-semibold flex items-center gap-2">
                          <HugeiconsIcon icon={GiftIcon} size={18} className="text-muted-foreground" />
                          Donations
                        </CardTitle>
                        <CardDescription>Reward members who donate gold, materials, or consumables to the guild bank.</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-3 gap-4">
                          <div>
                            <Label className="block mb-2">Enable donation bonuses</Label>
                            <Select
                              variant="pill"
                              value={settings.donation_bonuses_enabled ? 'yes' : 'no'}
                              onChange={(e) => setSettings({ ...settings, donation_bonuses_enabled: e.target.value === 'yes' })}
                              className="bg-background-elevated"
                            >
                              <option value="no">No</option>
                              <option value="yes">Yes</option>
                            </Select>
                          </div>

                          <div>
                            <Label className="block mb-2">Cap on donation points</Label>
                            <Select
                              variant="pill"
                              value={settings.donation_cap_enabled ? 'yes' : 'no'}
                              onChange={(e) => setSettings({ ...settings, donation_cap_enabled: e.target.value === 'yes' })}
                              className="bg-background-elevated"
                              disabled={!settings.donation_bonuses_enabled}
                            >
                              <option value="no">No</option>
                              <option value="yes">Yes</option>
                            </Select>
                            <p className="text-muted-foreground text-11 mt-1">Stops raiders from buying their way to the top</p>
                          </div>

                          <div>
                            <div className="mb-2 inline-flex items-center gap-1"><Label>Donation bonus type</Label> <InfoTooltip content="How donation points persist. Permanent stays forever, rolling decays over time, hard reset clears on a schedule." iconSize={12} /></div>
                            <Select
                              variant="pill"
                              value={settings.donation_bonus_type}
                              onChange={(e) => setSettings({ ...settings, donation_bonus_type: e.target.value as 'permanent' | 'rolling' | 'hard-reset' })}
                              className="bg-background-elevated"
                              disabled={!settings.donation_bonuses_enabled}
                            >
                              <option value="permanent">Permanent</option>
                              <option value="rolling">Rolling</option>
                              <option value="hard-reset">Hard reset</option>
                            </Select>
                            <p className="text-muted-foreground text-11 mt-1">How donation points persist over time</p>
                          </div>

                          <div>
                            <div className="mb-2 inline-flex items-center gap-1"><Label>Cap points</Label> <InfoTooltip content="Maximum total donation bonus a raider can accumulate. Applies to all donations including historical ones." iconSize={12} /></div>
                            <Input
                              variant="pill"
                              type="number"
                              min={0}
                              max={1000}
                              step="0.5"
                              value={settings.donation_cap_points ?? 0}
                              onChange={(e) => setSettings({ ...settings, donation_cap_points: Number(e.target.value) || 0 })}
                              disabled={!settings.donation_bonuses_enabled || !settings.donation_cap_enabled}
                            />
                            <p className="text-muted-foreground text-11 mt-1">Max bonus per raider</p>
                          </div>

                          <div>
                            <div className="mb-2 inline-flex items-center gap-1"><Label>Rolling window (weeks)</Label> <InfoTooltip content="Donations older than this are excluded from a raider's bonus. Leave blank to reuse the attendance rolling window." iconSize={12} /></div>
                            <Input
                              variant="pill"
                              type="number"
                              min={1}
                              max={52}
                              step="1"
                              placeholder={`${settings.rolling_attendance_weeks ?? 4} (attendance window)`}
                              value={settings.donation_rolling_weeks ?? ''}
                              onChange={(e) => {
                                const raw = e.target.value
                                const parsed = raw === '' ? null : Math.max(1, Math.min(52, Number(raw) || 1))
                                setSettings({ ...settings, donation_rolling_weeks: parsed })
                              }}
                              disabled={!settings.donation_bonuses_enabled || settings.donation_bonus_type !== 'rolling'}
                            />
                            <p className="text-muted-foreground text-11 mt-1">Only applies in rolling mode</p>
                          </div>

                          <div>
                            <div className="mb-2 inline-flex items-center gap-1"><Label>Hard reset</Label> <InfoTooltip content="Hides all donations dated before this anchor from scoring. Use when starting a new tier or season. Records are preserved in the audit log." iconSize={12} /></div>
                            {settings.donation_reset_at && (
                              <p className="text-foreground-secondary text-12 mt-1 mb-1">
                                Anchor: <span className="tabular-nums">{settings.donation_reset_at}</span>
                              </p>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              className="w-full"
                              disabled={!settings.donation_bonuses_enabled || settings.donation_bonus_type !== 'hard-reset'}
                              onClick={() => {
                                const today = toDateString(new Date())
                                confirm({
                                  title: 'Reset donations?',
                                  description: `Donations dated before ${today} will no longer count toward Loot Score. Records stay in the audit log.`,
                                  confirmLabel: 'Reset donations',
                                  variant: 'danger',
                                  onConfirm: () => {
                                    setSettings({ ...settings, donation_reset_at: today })
                                    showNotification('success', `Donations reset to ${today}.`)
                                  },
                                })
                              }}
                            >
                              {settings.donation_reset_at ? 'Reset again' : 'Reset now'}
                            </Button>
                            <p className="text-muted-foreground text-11 mt-1">Only applies in hard-reset mode</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                  </div>
                )}
              </div>
              </div>
        </ModalBody>
      </Modal>
      {ConfirmDialog}
    </>
  )
}
