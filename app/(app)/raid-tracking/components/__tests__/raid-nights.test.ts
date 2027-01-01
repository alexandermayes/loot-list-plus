import { describe, expect, it } from 'vitest'
import { buildRaidRosters, compareRaidTeams, pickRaidsToShow, raidDayKey, withRecordedRaiders } from '../raid-nights'
import type { AttendanceStatus, Member, RaidEvent, RaidLootEntry } from '../types'

const THURSDAY = '2026-12-17'
const TEAMS = ['red', 'blue']

const raid = (id: string, team: string | null, extra: Partial<RaidEvent> = {}): RaidEvent => ({
  id, raid_date: THURSDAY, raid_team_id: team, notes: null, is_skipped: false, skip_reason: null, wcl_report_code: null, ...extra,
})
const member = (name: string, ...teams: string[]): Member => ({
  character_id: name, user_id: `user-${name}`, character_name: name, class_name: 'Mage', class_color: '#3FC7EB', role: 'Member', team_ids: teams,
})
const ids = (raids: RaidEvent[]) => raids.map(r => r.id)
const names = (members: Member[]) => members.map(m => m.character_name)

describe('pickRaidsToShow', () => {
  it('keeps both raids when two teams raid on one night', () => {
    const raids = [raid('r', 'red'), raid('b', 'blue')]
    expect(ids(pickRaidsToShow(raids, new Set(), TEAMS))).toEqual(['r', 'b'])
    expect(ids(pickRaidsToShow(raids, new Set(['r']), TEAMS))).toEqual(['r', 'b'])
    expect(ids(pickRaidsToShow(raids, new Set(['r', 'b']), TEAMS))).toEqual(['r', 'b'])
  })

  it("still shows one card for copies of one team's raid, the one with attendance", () => {
    const raids = [raid('empty', 'red'), raid('marked', 'red', { is_bonus: true }), raid('b', 'blue')]
    expect(ids(pickRaidsToShow(raids, new Set(['marked']), TEAMS))).toEqual(['marked', 'b'])
  })

  it('keeps one raid per date in a guild with no teams', () => {
    const raids = [raid('a', null), raid('b', null), raid('c', null, { raid_date: '2026-12-15' })]
    expect(ids(pickRaidsToShow(raids, new Set(['b']), []))).toEqual(['b', 'c'])
  })

  it("hides an empty raid day with no team next to a team's own raid", () => {
    expect(ids(pickRaidsToShow([raid('none', null), raid('r', 'red')], new Set(), TEAMS))).toEqual(['r'])
  })

  it('keeps a raid day with no team when it holds attendance, or is the only one', () => {
    expect(ids(pickRaidsToShow([raid('none', null), raid('r', 'red')], new Set(['none']), TEAMS))).toEqual(['none', 'r'])
    expect(ids(pickRaidsToShow([raid('none', null)], new Set(), TEAMS))).toEqual(['none'])
  })

  it('keeps a bonus day for every team until each team has its own raid that night', () => {
    const bonus = raid('bonus', null, { is_bonus: true })
    expect(ids(pickRaidsToShow([bonus, raid('r', 'red')], new Set(), TEAMS))).toEqual(['bonus', 'r'])
    expect(ids(pickRaidsToShow([bonus, raid('r', 'red'), raid('b', 'blue')], new Set(), TEAMS))).toEqual(['r', 'b'])
  })
})

describe('raidDayKey and compareRaidTeams', () => {
  it('tells two teams apart only in a guild with teams', () => {
    expect(raidDayKey(raid('r', 'red'), true)).not.toBe(raidDayKey(raid('b', 'blue'), true))
    expect(raidDayKey(raid('r', 'red'), false)).toBe(raidDayKey(raid('b', 'blue'), false))
  })

  it("follows the teams' own order, with no team last", () => {
    const raids = [raid('none', null), raid('b', 'blue'), raid('r', 'red')]
    expect(ids(raids.sort((a, b) => compareRaidTeams(a, b, TEAMS)))).toEqual(['r', 'b', 'none'])
  })
})

describe('buildRaidRosters', () => {
  const aldra = member('Aldra', 'red')
  const borin = member('Borin', 'blue')
  const cass = member('Cass')
  const everyone = [aldra, borin, cass]

  it("lists each team on its own raid, and raiders on no team under both", () => {
    const rosters = buildRaidRosters([raid('r', 'red'), raid('b', 'blue')], everyone)
    expect(names(rosters.r.raiders)).toEqual(['Aldra'])
    expect(names(rosters.r.others)).toEqual(['Cass'])
    expect(names(rosters.b.raiders)).toEqual(['Borin'])
    expect(names(rosters.b.others)).toEqual(['Cass'])
  })

  it('keeps a raider markable when their team has no raid day that night', () => {
    const rosters = buildRaidRosters([raid('r', 'red'), raid('b', 'blue', { raid_date: '2026-12-15' })], everyone)
    expect(names(rosters.r.others)).toEqual(['Borin', 'Cass'])
  })

  it('puts a team with no raid of its own on the raid day for every team, and nowhere else', () => {
    const rosters = buildRaidRosters([raid('r', 'red'), raid('bonus', null, { is_bonus: true })], everyone)
    expect(names(rosters.bonus.raiders)).toEqual(['Borin', 'Cass'])
    expect(names(rosters.r.others)).toEqual(['Cass'])
  })

  describe('for a raider on both teams', () => {
    const dorn = member('Dorn', 'red', 'blue')

    it("lists them with each team that raids that night", () => {
      const rosters = buildRaidRosters([raid('r', 'red'), raid('b', 'blue')], [...everyone, dorn])
      expect(names(rosters.r.raiders)).toEqual(['Aldra', 'Dorn'])
      expect(names(rosters.b.raiders)).toEqual(['Borin', 'Dorn'])
      expect(names([...rosters.r.others, ...rosters.b.others])).toEqual(['Cass', 'Cass'])
    })

    it('leaves them off the cards of other teams when one of theirs raids', () => {
      const rosters = buildRaidRosters([raid('r', 'red'), raid('g', 'green'), raid('none', null)], [...everyone, dorn])
      expect(names(rosters.r.raiders)).toEqual(['Aldra', 'Dorn'])
      expect(names([...rosters.g.raiders, ...rosters.g.others, ...rosters.none.raiders])).not.toContain('Dorn')
    })

    it('keeps them markable on another team\'s card when neither of theirs raids', () => {
      expect(names(buildRaidRosters([raid('g', 'green')], [dorn]).g.others)).toEqual(['Dorn'])
    })
  })

  it('never leaves a raider off every card of a night', () => {
    for (const raids of [
      [raid('r', 'red')], [raid('none', null)], [raid('r', 'red'), raid('b', 'blue')],
      [raid('r', 'red'), raid('none', null)], [raid('r', 'red'), raid('b', 'blue'), raid('none', null)],
    ]) {
      const listed = new Set(Object.values(buildRaidRosters(raids, everyone)).flatMap(r => [...names(r.raiders), ...names(r.others)]))
      expect([...listed].sort()).toEqual(['Aldra', 'Borin', 'Cass'])
    }
  })
})

describe('withRecordedRaiders', () => {
  const aldra = member('Aldra', 'red')
  const borin = member('Borin', 'blue')
  const roster = { raiders: [aldra], others: [member('Cass')] }
  const members = [aldra, borin, roster.others[0]]
  const mark = (extra: Partial<AttendanceStatus>): AttendanceStatus => ({
    signed_up: false, attended: false, no_call_no_show: false, was_late: false, was_benched: false, ...extra,
  })

  it.each([
    ['a mark', { Borin: mark({ attended: true }) }, undefined],
    ['a signup', { Borin: mark({ signed_up: true }) }, undefined],
    ['loot', undefined, [{ id: 'l', character_id: 'Borin', character_name: 'Borin' } as RaidLootEntry]],
  ])("adds another team's raider who has %s here", (_what, marks, loot) => {
    const shown = withRecordedRaiders(roster, members, marks as Record<string, AttendanceStatus> | undefined, loot)
    expect(names(shown.raiders)).toEqual(['Aldra'])
    expect(names(shown.others)).toEqual(['Borin', 'Cass'])
  })

  it('changes nothing when the record is blank or the raider is listed already', () => {
    expect(withRecordedRaiders(roster, members, { Aldra: mark({ attended: true }), Borin: mark({}) }, [])).toBe(roster)
  })
})
