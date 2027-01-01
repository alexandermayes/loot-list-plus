import { afterEach } from 'vitest'
import { cleanup, configure } from '@testing-library/react'

// Side-effect import: registers @testing-library/jest-dom matchers on
// Vitest's `expect`, AND augments the global Assertion type so .toBeInTheDocument()
// etc. type-check.
import '@testing-library/jest-dom/vitest'

// Auto-unmount + clean the DOM between tests so leaked nodes from one test
// can't leak into the next. React Testing Library doesn't auto-register
// this with Vitest like it does with Jest.
afterEach(() => {
  cleanup()
})

// Some tests run in another timezone with vi.stubEnv('TZ', zone). Unstubbing
// puts back the TZ that was there before, and when there was none it deletes
// TZ. Node 22 on Windows keeps the stubbed zone after a delete (Linux CI did
// not), so with TZ unset every later test in the file ran in Pacific/Auckland,
// often already the next day, unlike the dates the file built when it loaded
// (29 failures in useRaidTeam-pages on a Pacific-time PC, 2026-12-21). Naming the zone the run started in makes the
// unstub set it again, which Node does honour.
process.env.TZ ||= Intl.DateTimeFormat().resolvedOptions().timeZone

// waitFor and findBy* default to 1 s. The shared Modal unmounts 150 ms after
// close, which fits easily alone but not on a loaded CI runner, where the
// ForeverAnnouncementModal close test crossed 1 s twice on 2026-11-10.
// A longer ceiling changes nothing for a passing assertion.
configure({ asyncUtilTimeout: 4000 })
