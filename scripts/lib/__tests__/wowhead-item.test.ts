import { describe, expect, it } from 'vitest'
import { parseWowheadItem } from '../wowhead-item'

// Trimmed from real answers of nether.wowhead.com/forever/tooltip/item/{id}, 2026-12-15.
const POLEARM = '<table><tr><td><!--nstart--><b class="q4">Dreampiercer</b><!--nend--><span class="q"><br>Item Level <!--ilvl-->65</span><br>Binds when picked up<!--ue--><table width="100%"><tr><td>Two-Hand</td><th><!--scstart2:6--><span class="q1">Polearm</span><!--scend--></th></tr></table><table width="100%"><tr>\n<td><span><!--dmg-->147 - 222 Damage</span></td>\n<th>Speed <!--spd-->3.00</th>\n</tr></table></td></tr></table><div class="whtt-extra whtt-droppedby">Dropped by: Bandalar, Summit Guardian</div>'
const RING = '<span class="q"><br>Item Level <!--ilvl-->65</span><table width="100%"><tr><td>Finger</td><th><!--scstart4:-2--><span class="q1"></span><!--scend--></th></tr></table>'
const CLOAK = '<span class="q"><br>Item Level <!--ilvl-->65</span><table width="100%"><tr><td>Back</td></tr></table><span>50 Armor</span>'
const TOKEN = '<span class="q whtt-extra whtt-ilvl"><br>Item Level <!--ilvl-->65</span><div class="wowhead-tooltip-item-classes">Classes: <a href="/forever/class=1/warrior" class="c1">Warrior</a>, <a href="/forever/class=7/shaman" class="c7">Shaman</a></div></td></tr></table>'

const parse = (tooltip: string, name = 'Test') => parseWowheadItem(1, { name, icon: 'x', tooltip })

describe('parseWowheadItem', () => {
  it('reads slot, type, item level and dropper of a weapon', () => {
    expect(parse(POLEARM, 'Dreampiercer')).toEqual({
      id: 1, name: 'Dreampiercer', itemLevel: 65, slot: 'Two-Hand', type: 'Polearm', classes: [],
      droppedBy: 'Bandalar, Summit Guardian',
    })
  })

  it('leaves the type empty for rings and cloaks', () => {
    expect(parse(RING)).toMatchObject({ slot: 'Finger', type: null })
    expect(parse(CLOAK)).toMatchObject({ slot: 'Back', type: null })
  })

  it('reads the classes of a token, which has no slot', () => {
    expect(parse(TOKEN)).toMatchObject({ slot: null, type: null, classes: ['Warrior', 'Shaman'], droppedBy: null })
  })

  it('decodes entities in names', () => {
    expect(parse(RING, 'Eskhandar&#039;s Claw').name).toBe("Eskhandar's Claw")
  })

  it('refuses an answer without an item level', () => {
    expect(() => parse('<b>nothing here</b>')).toThrow('Item 1')
  })
})
