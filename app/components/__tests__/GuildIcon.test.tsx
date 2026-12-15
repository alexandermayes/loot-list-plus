import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { GuildIcon } from '../GuildIcon'

const icon = (name: string) => `https://cdn.discordapp.com/icons/1/${name}.png?size=256`
const shows = (name: string) => expect(screen.getByRole('img').getAttribute('src')).toContain(encodeURIComponent(icon(name)))

describe('GuildIcon', () => {
  const fetchMock = vi.fn()
  const answer = (iconUrl: string | null, status = 200) =>
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ icon_url: iconUrl }), { status }))
  // Refreshes are remembered per guild and URL, so each test uses its own guild.
  const draw = (guildId: string, src: string | null) => (
    <GuildIcon guildId={guildId} src={src} alt="Guild icon" size={20} fallback={<span>C</span>} />
  )

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows a logo that loads, and the fallback for a guild with none, without asking the server', () => {
    const { rerender } = render(draw('g-ok', icon('ok')))
    shows('ok')
    expect(screen.queryByText('C')).not.toBeInTheDocument()

    rerender(draw('g-ok', null))
    expect(screen.getByText('C')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('replaces a dead logo with the current one, showing the fallback meanwhile', async () => {
    let respond: (response: Response) => void = () => {}
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => { respond = resolve }))
    render(draw('g-heal', icon('old')))

    fireEvent.error(screen.getByRole('img'))
    expect(screen.getByText('C')).toBeInTheDocument()

    await act(async () => respond(new Response(JSON.stringify({ icon_url: icon('new') }))))
    await waitFor(() => shows('new'))
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/guilds/refresh-icon',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ guild_id: 'g-heal' }) }),
    )
  })

  it.each([
    ['the server has no icon', null, 200],
    ['the saved logo is still the one that failed', icon('old'), 200],
    ['the refresh is refused', icon('new'), 403],
  ])('keeps the fallback when %s', async (label, iconUrl, status) => {
    answer(iconUrl, status)
    render(draw(`g-${label}`, icon('old')))

    fireEvent.error(screen.getByRole('img'))
    await act(async () => {})

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(screen.getByText('C')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('keeps the fallback when the request fails, and does not ask again when the new logo is dead too', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const { unmount } = render(draw('g-offline', icon('old')))
    fireEvent.error(screen.getByRole('img'))
    await act(async () => {})
    expect(screen.getByText('C')).toBeInTheDocument()
    unmount()

    answer(icon('new'))
    render(draw('g-dead-twice', icon('old')))
    fireEvent.error(screen.getByRole('img'))
    await waitFor(() => shows('new'))
    fireEvent.error(screen.getByRole('img'))
    expect(screen.getByText('C')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('asks once when the same dead logo is on the page twice', async () => {
    answer(icon('new'))
    render(<>{draw('g-shared', icon('old'))}{draw('g-shared', icon('old'))}</>)

    for (const image of screen.getAllByRole('img')) fireEvent.error(image)

    await waitFor(() => expect(screen.getAllByRole('img')).toHaveLength(2))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('tries again when the guild gets a different saved logo', async () => {
    answer(null)
    const { rerender } = render(draw('g-new-src', icon('old')))
    fireEvent.error(screen.getByRole('img'))
    await act(async () => {})
    expect(screen.getByText('C')).toBeInTheDocument()

    rerender(draw('g-new-src', icon('changed')))
    shows('changed')
  })
})
