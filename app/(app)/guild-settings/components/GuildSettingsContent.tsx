'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useGuildContext } from '@/app/contexts/GuildContext'
import { useNotification } from '@/app/contexts/NotificationContext'
import InviteCodeManager from './InviteCodeManager'
import MemberManager from './MemberManager'
import RoleManager from './RoleManager'
import ExpansionManager from './ExpansionManager'
import ApiKeyManager from './ApiKeyManager'
import { BillingSection } from './BillingSection'
import { SetYourFiveSendRow } from './SetYourFiveSendRow'
import { DiscordServerField, type DiscordFieldError } from './DiscordServerField'
import RealmSelector from '@/app/components/RealmSelector'
import ForeverRulesetSelector from '@/app/components/ForeverRulesetSelector'
import { getRegionForRealm } from '@/data/wow-realms'
import { getGuildGame } from '@/domain/expansion/game'
import { isPro } from '@/domain/guild/feature-flags'
import { GuildSettingsContentSkeleton } from '@/components/ui/skeletons'
import { EmptyState } from '@/components/ui/empty-state'
import {
  Modal,
  ModalHeader,
  ModalTitle,
  ModalDescription,
  ModalBody,
  ModalFooter,
} from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { Heading } from '@/components/ui/typography'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useGuildMembers, useRaidTiers } from '@/app/hooks/use-api'
import { Select } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { RotateClockwiseIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { trackClientEvent } from '@/utils/analytics/client'
import { parseWclGuildUrl } from '@/lib/warcraftlogs'
import { discordGuildIconUrl } from '@/lib/discord-icon-url'
import { DISCORD_EXPIRED_CODE, forgetDiscordServers, type DiscordServer } from '@/lib/discord-server-list'
import { Card } from '@/components/ui/card'
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton'

export default function GuildSettingsContent() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const guildInfoRef = useRef<HTMLDivElement>(null)
  const [guildInfoHeight, setGuildInfoHeight] = useState<number | undefined>(undefined)

  // Form state
  const [guildName, setGuildName] = useState('')
  const [realmRegion, setRealmRegion] = useState('All')
  const [realm, setRealm] = useState('')
  const [faction, setFaction] = useState<'Alliance' | 'Horde'>('Alliance')
  // Picked in the Discord server field and not saved yet
  const [pickedServer, setPickedServer] = useState<DiscordServer | null>(null)
  const [discordLinkError, setDiscordLinkError] = useState<DiscordFieldError | null>(null)
  const [guildIconUrl, setGuildIconUrl] = useState<string | null>(null)

  // Discord integration state
  const [discordChannels, setDiscordChannels] = useState<Array<{ id: string; name: string; type: number; position: number }>>([])
  const [discordChannelsLoading, setDiscordChannelsLoading] = useState(false)
  const [discordChannelsError, setDiscordChannelsError] = useState<string | null>(null)
  const [raidSummaryChannelId, setRaidSummaryChannelId] = useState<string | null>(null)
  const [lootAnnouncementsEnabled, setLootAnnouncementsEnabled] = useState<boolean>(true)
  const [savingLootAnnouncements, setSavingLootAnnouncements] = useState(false)
  const [savingChannel, setSavingChannel] = useState(false)

  // Warcraft Logs integration state
  const [wclGuildUrl, setWclGuildUrl] = useState<string>('')
  const [savingWcl, setSavingWcl] = useState(false)

  // Initial values for change detection
  const [initialValues, setInitialValues] = useState({
    guildName: '',
    realm: '',
    faction: 'Alliance' as 'Alliance' | 'Horde'
  })

  // Check if form has unsaved changes
  const hasChanges =
    guildName !== initialValues.guildName ||
    realm !== initialValues.realm ||
    faction !== initialValues.faction ||
    pickedServer !== null
  const [deleting, setDeleting] = useState(false)
  const [isGuildCreator, setIsGuildCreator] = useState(false)
  const [showRolesModal, setShowRolesModal] = useState(false)
  const [showTransferModal, setShowTransferModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('')
  const [showResetModal, setShowResetModal] = useState(false)
  const [resetConfirmInput, setResetConfirmInput] = useState('')
  const [resetting, setResetting] = useState(false)
  const [resetScope, setResetScope] = useState({ raids: true, loot: true, donations: true })
  const [roleRefreshKey, setRoleRefreshKey] = useState(0)
  const [transferring, setTransferring] = useState(false)
  const [selectedNewOwner, setSelectedNewOwner] = useState<string>('')

  const router = useRouter()
  const { activeGuild, loading: guildLoading, isOfficer, hasPermission, user } = useGuildContext()
  const { showNotification } = useNotification()

  // Forever guild: reads guilds.game only (D-07); never the active expansion's
  // name or a ruleset-shaped realm.
  const isForeverGuild = getGuildGame(activeGuild) === 'forever'

  // Fetch guild members for ownership transfer
  const { data: membersData } = useGuildMembers(activeGuild?.id || null)
  const guildMembers = membersData?.members || []
  // Filter out current user from potential new owners
  const eligibleNewOwners = guildMembers.filter((m) => m.user_id !== user?.id)

  // The Send Set your 5 row exists only for officers who can send it, in a
  // guild whose active expansion has a guild-active Discovery tier in a phase
  // raiders can open (D-23). The tier list endpoint returns guild-active tiers
  // at or below the expansion's current phase, so a Discovery tier in a locked
  // phase does not offer a send that would point raiders at the wrong screen.
  // regression for WR-07 (Phase 4 review).
  const canSendSetYourFive = hasPermission('manage_settings')
  const { data: raidTiersData } = useRaidTiers(
    canSendSetYourFive ? (activeGuild?.active_expansion_id ?? null) : null,
    canSendSetYourFive ? (activeGuild?.id ?? null) : null,
  )
  const hasDiscoveryTier = (raidTiersData?.tiers ?? []).some((tier) => tier.list_mode === 'discovery')

  // Set page title
  useEffect(() => {
    document.title = 'LootList+ • Guild Settings'
  }, [])

  // Track page view
  useEffect(() => {
    if (activeGuild?.id) trackClientEvent('guild_settings_page_viewed', { guild_id: activeGuild.id })
  }, [activeGuild?.id])

  // Match members card height to guild info card
  useEffect(() => {
    const el = guildInfoRef.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      setGuildInfoHeight(entry.contentRect.height + /* border+padding */ (el.offsetHeight - el.clientHeight))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [loading])

  useEffect(() => {
    const loadData = async () => {
      // Wait for guild context to finish loading
      if (guildLoading) {
        return
      }

      try {
        // Check if user has any management permission
        const hasAnyPermission = isOfficer || hasPermission('manage_settings') || hasPermission('manage_members')
        if (!hasAnyPermission) {
          router.push('/overview')
          return
        }

        if (!activeGuild) {
          return
        }

        // Set form values from active guild
        setGuildName(activeGuild.name)
        setRealm(activeGuild.realm || '')
        // Derive region from saved realm so the dropdown filters correctly
        const derivedRegion = activeGuild.realm ? getRegionForRealm(activeGuild.realm) : null
        setRealmRegion(derivedRegion || 'All')
        setFaction(activeGuild.faction as 'Alliance' | 'Horde')
        setGuildIconUrl(activeGuild.icon_url || null)

        // Store initial values for change detection
        setInitialValues({
          guildName: activeGuild.name,
          realm: activeGuild.realm || '',
          faction: activeGuild.faction as 'Alliance' | 'Horde'
        })

        // Check if user is the guild creator
        setIsGuildCreator(activeGuild.created_by === user!.id)
      } catch (error) {
        console.error('Error loading guild settings:', error)
      } finally {
        setLoading(false)
      }
    }

    if (!guildLoading) {
      loadData().catch(console.error)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guildLoading, activeGuild])

  // A server picked for one guild is not a pick for the next one.
  useEffect(() => {
    setPickedServer(null)
    setDiscordLinkError(null)
  }, [activeGuild?.id])

  const handleSaveBasicInfo = async () => {
    if (!activeGuild) return

    // Only guild creator can update basic info
    if (!isGuildCreator) {
      showNotification('error', 'Only the guild owner can modify guild information')
      return
    }

    // Validate required fields
    if (!realm.trim()) {
      showNotification('error', isForeverGuild ? 'Pick a ruleset' : 'Pick a realm')
      return
    }

    setSaving(true)
    setDiscordLinkError(null)

    try {
      const serverId = activeGuild.discord_server_id?.trim()
      // Undefined until Discord answers, and then left out of the save, so a
      // failed read never writes back a URL that may already be dead.
      let freshIconUrl: string | null | undefined

      if (pickedServer) {
        // The picker already knows the new server's icon, also when the bot is
        // not in that server yet.
        freshIconUrl = discordGuildIconUrl(pickedServer.id, pickedServer.icon)
      } else if (serverId) {
        // Read on every save: a server that changes its icon kills the saved URL.
        if (!guildIconUrl) {
          showNotification('info', 'Saving and fetching Discord icon…')
        }

        try {
          const response = await fetch(`/api/discord/guild-icon?serverId=${serverId}`)

          if (response.ok) {
            const data = await response.json()
            freshIconUrl = data.iconUrl ?? null
          }
          // Don't fail the save if icon fetch fails, just continue
        } catch (iconError) {
          console.error('Failed to auto-fetch icon:', iconError)
        }
      }

      // Update guild info via API (requires Guild Master permissions)
      const response = await fetch('/api/guilds/info', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: activeGuild.id,
          name: guildName.trim(),
          realm: realm.trim(),
          faction,
          // Left out unless it changes, so a save never touches the link by accident.
          discord_server_id: pickedServer?.id,
          icon_url: freshIconUrl
        })
      })

      if (!response.ok) {
        const data = await response.json()
        const message = data.error || 'Couldn\'t update guild information. Try again.'
        // The server or Discord refused the link. The reason stays beside the
        // picker, where the owner can act on it, instead of in a passing message.
        if (pickedServer && [403, 429, 502].includes(response.status)) {
          // The kept server list is out of date, unless Discord was only busy.
          if (user && response.status !== 429) forgetDiscordServers(user.id)
          setDiscordLinkError({
            message: `${message} Nothing was saved.`,
            expired: data.code === DISCORD_EXPIRED_CODE,
          })
          setSaving(false)
          return
        }
        throw new Error(message)
      }

      const iconUpdated = Boolean(freshIconUrl) && freshIconUrl !== guildIconUrl
      if (freshIconUrl !== undefined) setGuildIconUrl(freshIconUrl)
      showNotification('success', 'Guild settings saved.' + (
        pickedServer ? ' Discord server linked.' : iconUpdated ? ' Discord icon updated.' : ''
      ))

      // Reload page to show updated guild info in sidebar
      setTimeout(() => {
        window.location.reload()
      }, 800)
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Couldn't update guild. Try again."
      showNotification('error', message)
      setSaving(false)
    }
  }

  const handleDeleteGuild = async () => {
    if (!activeGuild) return

    setDeleting(true)

    try {
      const response = await fetch('/api/guilds', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: activeGuild.id })
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Couldn\'t delete guild. Try again.')
      }

      // Force a full page reload: the overview shows the next guild, or the welcome screen
      window.location.href = '/overview'
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Couldn't delete guild. Try again."
      showNotification('error', message)
      setDeleting(false)
    }
  }

  const deleteConfirmText = activeGuild ? `DELETE ${activeGuild.name}` : ''

  // Wipes the history scores are computed from, keeps the guild itself (GH #148).
  const handleResetSeason = async () => {
    if (!activeGuild) return

    setResetting(true)

    try {
      const response = await fetch('/api/guilds/reset-season', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: activeGuild.id,
          clear_raids: resetScope.raids,
          clear_loot: resetScope.loot,
          clear_donations: resetScope.donations,
        })
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || "Couldn't reset guild data. Try again.")
      }

      const s = data.summary || {}
      const parts = [
        s.raid_events_deleted ? `${s.raid_events_deleted} raids` : null,
        s.loot_awards_deleted ? `${s.loot_awards_deleted} loot awards` : null,
        s.donation_records_deleted ? `${s.donation_records_deleted} donations` : null,
      ].filter(Boolean)

      showNotification('success', parts.length ? `Cleared ${parts.join(', ')}.` : 'Nothing to clear.')
      setShowResetModal(false)
      setResetConfirmInput('')
      setResetting(false)
      router.refresh()
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Couldn't reset guild data. Try again."
      showNotification('error', message)
      setResetting(false)
    }
  }

  const resetConfirmText = activeGuild ? `RESET ${activeGuild.name}` : ''
  const resetScopeSelected = resetScope.raids || resetScope.loot || resetScope.donations

  const handleTransferOwnership = async () => {
    if (!activeGuild || !selectedNewOwner) return

    setTransferring(true)

    try {
      const response = await fetch('/api/guilds/transfer-ownership', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: activeGuild.id,
          new_owner_user_id: selectedNewOwner
        })
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Couldn\'t transfer ownership. Try again.')
      }

      showNotification('success', 'Ownership transferred. You are now an Officer.')
      setShowTransferModal(false)

      // Reload to reflect the changes
      setTimeout(() => {
        window.location.reload()
      }, 800)
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Couldn't transfer ownership. Try again."
      showNotification('error', message)
      setTransferring(false)
    }
  }

  // Load Discord channels when the page mounts with a guild that has a Discord server
  const loadDiscordChannels = async () => {
    if (!activeGuild?.discord_server_id) return
    setDiscordChannelsLoading(true)
    setDiscordChannelsError(null)
    try {
      const res = await fetch(`/api/discord/channels?guild_id=${activeGuild.id}`)
      const data = await res.json()
      if (data.error && !data.channels) {
        setDiscordChannelsError(data.error)
      } else {
        setDiscordChannels(data.channels || [])
        if (data.error) setDiscordChannelsError(data.error)
      }
    } catch {
      setDiscordChannelsError('Couldn\'t load channels. Try again.')
    } finally {
      setDiscordChannelsLoading(false)
    }
  }

  // Load guild settings (for raid_summary_channel_id)
  useEffect(() => {
    if (!activeGuild?.id || guildLoading) return
    const loadGuildSettings = async () => {
      try {
        const res = await fetch(`/api/guild-settings?guild_id=${activeGuild.id}`)
        if (res.ok) {
          const data = await res.json()
          setRaidSummaryChannelId(data.settings?.raid_summary_channel_id || null)
          setLootAnnouncementsEnabled(data.settings?.loot_announcements_enabled ?? true)
          setWclGuildUrl(data.settings?.wcl_guild_url || '')
        }
      } catch {
        // Non-critical, ignore
      }
    }
    loadGuildSettings()
  }, [activeGuild?.id, guildLoading])

  // Load Discord channels when guild has a Discord server
  useEffect(() => {
    if (!activeGuild?.discord_server_id || guildLoading || loading) return
    if (!hasPermission('manage_settings')) return
    loadDiscordChannels()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGuild?.discord_server_id, guildLoading, loading, hasPermission])

  const handleToggleLootAnnouncements = async (enabled: boolean) => {
    if (!activeGuild) return
    setSavingLootAnnouncements(true)
    const previous = lootAnnouncementsEnabled
    setLootAnnouncementsEnabled(enabled) // optimistic
    try {
      const res = await fetch('/api/guild-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: activeGuild.id,
          settings: { loot_announcements_enabled: enabled },
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Couldn't save. Try again.")
      }
      showNotification('success', enabled ? 'Loot announcements on' : 'Loot announcements off')
    } catch (error: unknown) {
      setLootAnnouncementsEnabled(previous) // rollback
      const message = error instanceof Error ? error.message : "Couldn't save. Try again."
      showNotification('error', message)
    } finally {
      setSavingLootAnnouncements(false)
    }
  }

  const handleSaveRaidSummaryChannel = async (channelId: string | null) => {
    if (!activeGuild) return
    setSavingChannel(true)
    try {
      const res = await fetch('/api/guild-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: activeGuild.id,
          settings: { raid_summary_channel_id: channelId || null },
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Couldn\'t save channel. Try again.')
      }
      setRaidSummaryChannelId(channelId)
      showNotification('success', channelId ? 'Raid summary channel saved' : 'Raid summary channel removed')
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Couldn't save channel. Try again."
      showNotification('error', message)
    } finally {
      setSavingChannel(false)
    }
  }

  const handleSaveWclUrl = async (url: string) => {
    if (!activeGuild) return
    const trimmed = url.trim()
    if (trimmed && !parseWclGuildUrl(trimmed)) {
      showNotification('error', "Couldn't read that link. Paste your guild page URL from WCL (e.g. https://classic.warcraftlogs.com/guild/us/faerlina/guild-name).")
      return
    }
    setSavingWcl(true)
    try {
      const res = await fetch('/api/guild-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_id: activeGuild.id,
          settings: { wcl_guild_url: trimmed || null },
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Couldn\'t save WCL URL. Try again.')
      }
      showNotification('success', trimmed ? 'Warcraft Logs URL saved' : 'Warcraft Logs URL removed')
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Couldn\'t save WCL URL. Try again.'
      showNotification('error', message)
    } finally {
      setSavingWcl(false)
    }
  }

  // Show unauthorized message if not officer (after loading completes)
  const hasAnyManagementPermission = isOfficer || hasPermission('manage_settings') || hasPermission('manage_members')
  if (!loading && !guildLoading && (!activeGuild || !hasAnyManagementPermission)) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 flex items-center justify-center min-h-[60vh]">
        <EmptyState
          art="guard"
          title="Officers only"
          description="Guild settings are only accessible to officers and the guild owner."
          action={{
            label: 'Back to overview',
            onClick: () => router.push('/overview'),
            variant: 'outline'
          }}
        />
      </div>
    )
  }

  return (
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 font-poppins">
        {/* Header - Always visible */}
        <div>
          <Heading level={1} emblem="guild-crest">Guild settings</Heading>
          <p className="text-muted-foreground mt-1 text-base">Guild details, members, roles and Discord</p>
        </div>

        {/* Show skeleton while loading */}
        {(loading || guildLoading) ? (
          <LoadingRegion label="Loading guild settings">
            <GuildSettingsContentSkeleton />
          </LoadingRegion>
        ) : (
          <>
        {/* Guild Information and Members - Side by Side */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Basic Information */}
          <Card className="overflow-hidden" ref={guildInfoRef}>
            <div className="p-6 border-b border-border">
              <Heading level={2}>Guild information</Heading>
              <p className="text-muted-foreground text-13 mt-1">
                {isGuildCreator ? "Update your guild's basic details" : "Only the guild owner can edit these settings"}
              </p>
            </div>
            <div className="p-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="guildName">Guild Name</Label>
                <Input
                  id="guildName"
                  value={guildName}
                  onChange={(e) => setGuildName(e.target.value)}
                  placeholder="Enter guild name"
                  disabled={!isGuildCreator || saving}
                  variant="rounded"
                  size="sm"
                  className={!isGuildCreator ? 'opacity-60 cursor-not-allowed' : ''}
                />
              </div>

              <div className="space-y-2">
                <Label>
                  {isForeverGuild ? (
                    <>Ruleset <span className="text-destructive">*</span></>
                  ) : 'Realm'}
                </Label>
                {isForeverGuild ? (
                  <ForeverRulesetSelector
                    value={realm}
                    onChange={setRealm}
                    disabled={!isGuildCreator || saving}
                  />
                ) : (
                  <RealmSelector
                    region={realmRegion}
                    realm={realm}
                    onRegionChange={setRealmRegion}
                    onRealmChange={setRealm}
                    disabled={!isGuildCreator || saving}
                  />
                )}
                {isForeverGuild && (
                  <p className="text-11 text-muted-foreground">
                    WoW Forever has no realms. Pick the region and ruleset your guild plays on.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="faction">Faction</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => isGuildCreator && setFaction('Alliance')}
                    disabled={!isGuildCreator || saving}
                    className={`alliance-btn group relative px-3 py-2.5 rounded-lg border transition-all duration-300 flex items-center justify-center gap-2 overflow-hidden ${
                      faction === 'Alliance'
                        ? 'border-alliance bg-alliance/20'
                        : 'border-border-strong bg-background-elevated hover:bg-muted'
                    } ${!isGuildCreator ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="https://wow.zamimg.com/images/wow/icons/large/inv_bannerpvp_02.jpg"
                      alt="Alliance"
                      className="w-6 h-6 rounded border border-border/50 shadow-sm relative z-10"
                    />
                    <span className={`font-medium text-13 relative z-10 transition-colors duration-300 ${faction === 'Alliance' ? 'text-alliance' : isGuildCreator ? 'text-foreground group-hover:text-alliance' : 'text-foreground'}`}>
                      Alliance
                    </span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => isGuildCreator && setFaction('Horde')}
                    disabled={!isGuildCreator || saving}
                    className={`horde-btn group relative px-3 py-2.5 rounded-lg border transition-all duration-300 flex items-center justify-center gap-2 overflow-hidden ${
                      faction === 'Horde'
                        ? 'border-horde bg-horde/20'
                        : 'border-border-strong bg-background-elevated hover:bg-muted'
                    } ${!isGuildCreator ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="https://wow.zamimg.com/images/wow/icons/large/inv_bannerpvp_01.jpg"
                      alt="Horde"
                      className="w-6 h-6 rounded border border-border/50 shadow-sm relative z-10"
                    />
                    <span className={`font-medium text-13 relative z-10 transition-colors duration-300 ${faction === 'Horde' ? 'text-horde' : isGuildCreator ? 'text-foreground group-hover:text-horde' : 'text-foreground'}`}>
                      Horde
                    </span>
                  </Button>
                </div>
                {isGuildCreator && (
                  <style jsx>{`
                    .alliance-btn:hover:not(:disabled) {
                      border-color: hsl(var(--alliance));
                      box-shadow: 0 0 20px hsl(var(--alliance) / 0.5), 0 0 40px hsl(var(--alliance) / 0.2);
                      background: hsl(var(--alliance) / 0.15);
                    }
                    .horde-btn:hover:not(:disabled) {
                      border-color: hsl(var(--horde));
                      box-shadow: 0 0 20px hsl(var(--horde) / 0.5), 0 0 40px hsl(var(--horde) / 0.2);
                      background: hsl(var(--horde) / 0.15);
                    }
                  `}</style>
                )}
              </div>

              {activeGuild && user && (
                <DiscordServerField
                  key={activeGuild.id}
                  linkedServerId={activeGuild.discord_server_id?.trim() || null}
                  picked={pickedServer}
                  onPick={(server) => {
                    setPickedServer(server)
                    setDiscordLinkError(null)
                  }}
                  canEdit={isGuildCreator}
                  saving={saving}
                  userId={user.id}
                  saveError={discordLinkError}
                />
              )}

              {isGuildCreator && (
                <Button
                  onClick={handleSaveBasicInfo}
                  disabled={!guildName.trim() || !hasChanges}
                  loading={saving}
                  className="w-full"
                >
                  Save changes
                </Button>
              )}
            </div>
          </Card>

          {/* Current Members - with fixed scroll */}
          <Card className="overflow-auto flex flex-col" style={guildInfoHeight ? { maxHeight: guildInfoHeight } : undefined}>
            <div className="p-6 border-b border-border flex-shrink-0">
              <div className="flex items-start justify-between">
                <div>
                  <Heading level={2}>Current members</Heading>
                  <p className="text-muted-foreground text-13 mt-1">See who&apos;s in the guild and change their roles</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setShowRolesModal(true)}>
                  Manage roles
                </Button>
              </div>
            </div>
            <div className="overflow-y-auto flex-1">
              <MemberManager key={roleRefreshKey} />
            </div>
          </Card>
        </div>

        {/* Expansions */}
        <ExpansionManager />

        {/* Invite Codes */}
        <InviteCodeManager />

        {/* Discord & Warcraft Logs Integrations */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Discord Integration */}
          <Card className="overflow-hidden">
            <div className="p-6 border-b border-border">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/discord-icon.svg" alt="" className="w-6 h-6" />
                <div>
                  <Heading level={2}>Discord integration</Heading>
                  <p className="text-muted-foreground text-13 mt-1">Post raid summaries to a Discord channel when you finish logging a raid</p>
                </div>
              </div>
            </div>
            <div className="p-6 space-y-4">
              {!activeGuild?.discord_server_id ? (
                <p className="text-muted-foreground text-13">
                  {isGuildCreator
                    ? 'Link a Discord server in guild information above to enable Discord features.'
                    : 'No Discord server is linked. Ask the guild owner to link one in guild information above.'}
                </p>
              ) : discordChannelsError && discordChannels.length === 0 ? (
                <div className="space-y-3">
                  <p className="text-muted-foreground text-13">{discordChannelsError}</p>
                  <Button variant="outline" size="sm" onClick={loadDiscordChannels} loading={discordChannelsLoading}>
                    Retry
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor="raidSummaryChannel">Raid summary channel</Label>
                    <div className="flex items-center gap-2">
                      {discordChannelsLoading && discordChannels.length === 0 ? (
                        // First read of the channel list: a field-sized bone,
                        // so the saved channel is never shown as "None".
                        <LoadingRegion label="Loading Discord channels" className="flex-1">
                          <Skeleton className="h-11 w-full rounded-pill" />
                        </LoadingRegion>
                      ) : (
                        <Select
                          id="raidSummaryChannel"
                          value={raidSummaryChannelId || ''}
                          onChange={(e) => handleSaveRaidSummaryChannel(e.target.value || null)}
                          disabled={discordChannelsLoading || savingChannel}
                          aria-busy={savingChannel || undefined}
                          className="flex-1"
                        >
                          <option value="">None (disabled)</option>
                          {discordChannels.map(ch => (
                            <option key={ch.id} value={ch.id}>
                              #{ch.name}
                            </option>
                          ))}
                        </Select>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={loadDiscordChannels}
                        loading={discordChannelsLoading}
                        className="shrink-0 px-2"
                        title="Refresh channels"
                        aria-label="Refresh channels"
                      >
                        <HugeiconsIcon icon={RotateClockwiseIcon} size={16} />
                      </Button>
                    </div>
                    <p className="text-muted-foreground text-11">
                      The LootList+ Bot will post raid attendance and loot to this channel. Make sure the bot has permission to send messages there.
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-border">
                    <div className="space-y-1">
                      <Label htmlFor="lootAnnouncements">Announce loot awards</Label>
                      <p className="text-muted-foreground text-11">
                        Post an embed in the channel above each time loot is awarded. Bulk imports collapse into one post.
                      </p>
                    </div>
                    <Switch
                      id="lootAnnouncements"
                      checked={lootAnnouncementsEnabled}
                      onCheckedChange={handleToggleLootAnnouncements}
                      disabled={savingLootAnnouncements || !raidSummaryChannelId}
                    />
                  </div>

                  {canSendSetYourFive && activeGuild && (
                    <SetYourFiveSendRow
                      guildId={activeGuild.id}
                      hasChannel={Boolean(raidSummaryChannelId)}
                      hasDiscoveryTier={hasDiscoveryTier}
                    />
                  )}
                </div>
              )}
            </div>
          </Card>

          {/* Warcraft Logs Integration */}
          <Card className="overflow-hidden">
            <div className="p-6 border-b border-border">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/wcl-icon.png" alt="" className="w-6 h-6" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
                <div>
                  <Heading level={2}>Warcraft Logs</Heading>
                  <p className="text-muted-foreground text-13 mt-1">Auto-link WCL reports to raids when posting summaries to Discord</p>
                </div>
              </div>
            </div>
            <div className="p-6 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="wclGuildUrl">Guild page URL</Label>
                <Input
                  id="wclGuildUrl"
                  type="url"
                  placeholder="https://classic.warcraftlogs.com/guild/us/faerlina/guild-name"
                  value={wclGuildUrl}
                  onChange={(e) => setWclGuildUrl(e.target.value)}
                  onBlur={(e) => handleSaveWclUrl(e.target.value)}
                  disabled={savingWcl}
                />
                <p className="text-muted-foreground text-11">
                  Paste your guild&apos;s Warcraft Logs URL. Reports matching raid dates will be auto-linked to summaries.
                </p>
              </div>
            </div>
          </Card>
        </div>

        <ApiKeyManager />

        {/* LootList+ Premium - Officers with manage_settings */}
        <BillingSection />

        {/* Danger Zone - Only visible to guild creator */}
        {isGuildCreator && (
          <div className="bg-background-elevated border border-destructive/30 rounded-xl overflow-hidden">
            <div className="p-6 border-b border-destructive/30">
              <Heading level={2} className="text-destructive">Danger Zone</Heading>
              <p className="text-muted-foreground text-13 mt-1">
                None of these can be undone
              </p>
            </div>
            <div className="p-6 space-y-4">
              {/* Transfer Ownership */}
              <div className="rounded-lg border border-warning/30 bg-warning/10 p-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex-1">
                    <h3 className="text-16 font-semibold text-warning mb-1">Transfer ownership</h3>
                    <p className="text-13 text-muted-foreground">
                      Transfer guild ownership to another member. You will be demoted to Officer and lose owner privileges.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => setShowTransferModal(true)}
                    className="shrink-0 border-warning/50 text-warning hover:bg-warning/10 w-full sm:w-auto"
                  >
                    Transfer
                  </Button>
                </div>
              </div>

              {/* Reset Guild Data */}
              <div className="rounded-lg border border-warning/30 bg-warning/10 p-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex-1">
                    <h3 className="text-16 font-semibold text-warning mb-1">Reset guild data</h3>
                    <p className="text-13 text-muted-foreground">
                      Clear raid history, attendance, loot awards and donations so every raider starts from zero. Members, their loot lists, roles and settings are kept. Use this after testing, before going live.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => setShowResetModal(true)}
                    className="shrink-0 border-warning/50 text-warning hover:bg-warning/10 w-full sm:w-auto"
                  >
                    Reset data
                  </Button>
                </div>
              </div>

              {/* Delete Guild */}
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex-1">
                    <h3 className="text-16 font-semibold text-destructive mb-1">Delete this guild</h3>
                    <p className="text-13 text-muted-foreground">
                      Permanently deletes the guild and all of its data, including members, loot lists, attendance records and settings.
                    </p>
                  </div>
                  <Button
                    variant="destructive"
                    onClick={() => setShowDeleteModal(true)}
                    className="shrink-0 w-full sm:w-auto"
                  >
                    Delete guild
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

            {/* Roles Management Modal */}
            <Modal open={showRolesModal} onClose={() => setShowRolesModal(false)} size="lg">
              <ModalHeader emblem="game-pieces" onClose={() => setShowRolesModal(false)}>
                <ModalTitle>Guild roles</ModalTitle>
                <ModalDescription>Create roles and choose what each one can do</ModalDescription>
              </ModalHeader>
              <ModalBody className="p-0">
                <RoleManager onRolesChanged={() => setRoleRefreshKey(k => k + 1)} />
              </ModalBody>
            </Modal>

            {/* Reset Guild Data Confirmation Modal */}
            <Modal open={showResetModal} onClose={() => { setShowResetModal(false); setResetConfirmInput(''); }} size="default">
              <ModalHeader onClose={() => { setShowResetModal(false); setResetConfirmInput(''); }}>
                <ModalTitle>Reset {activeGuild?.name} data?</ModalTitle>
                <ModalDescription>
                  Choose what to clear. Members, loot lists, roles, raid teams and settings are always kept. This cannot be undone.
                </ModalDescription>
              </ModalHeader>
              <ModalBody className="space-y-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <Label>Raid events &amp; attendance</Label>
                      <p className="text-12 text-muted-foreground">Zeroes attendance-based Loot Score. Loot awards are kept but lose their raid night.</p>
                    </div>
                    <Switch
                      checked={resetScope.raids}
                      onCheckedChange={(v) => setResetScope(s => ({ ...s, raids: v }))}
                    />
                  </div>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <Label>Loot award history</Label>
                      <p className="text-12 text-muted-foreground">Removes every awarded item and the bad luck protection built from it.</p>
                    </div>
                    <Switch
                      checked={resetScope.loot}
                      onCheckedChange={(v) => setResetScope(s => ({ ...s, loot: v }))}
                    />
                  </div>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <Label>Donation records</Label>
                      <p className="text-12 text-muted-foreground">Removes donation points. Only matters if donation bonuses are enabled.</p>
                    </div>
                    <Switch
                      checked={resetScope.donations}
                      onCheckedChange={(v) => setResetScope(s => ({ ...s, donations: v }))}
                    />
                  </div>
                </div>
                <Alert variant="destructive">
                  <AlertDescription className="text-muted-foreground">
                    Type <span className="font-mono font-semibold text-destructive">{resetConfirmText}</span> to confirm.
                  </AlertDescription>
                </Alert>
                <Input
                  value={resetConfirmInput}
                  onChange={(e) => setResetConfirmInput(e.target.value)}
                  placeholder={resetConfirmText}
                  className="font-mono"
                />
              </ModalBody>
              <ModalFooter>
                <Button
                  variant="outline"
                  onClick={() => { setShowResetModal(false); setResetConfirmInput(''); }}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleResetSeason}
                  disabled={resetConfirmInput !== resetConfirmText || !resetScopeSelected}
                  loading={resetting}
                >
                  Reset data
                </Button>
              </ModalFooter>
            </Modal>

            {/* Delete Guild Confirmation Modal */}
            <Modal open={showDeleteModal} onClose={() => { setShowDeleteModal(false); setDeleteConfirmInput(''); }} size="default">
              <ModalHeader onClose={() => { setShowDeleteModal(false); setDeleteConfirmInput(''); }}>
                <ModalTitle>Delete {activeGuild?.name}?</ModalTitle>
                <ModalDescription>
                  This will permanently delete all guild data including members, loot lists, attendance records and settings. This cannot be undone.
                </ModalDescription>
              </ModalHeader>
              <ModalBody className="space-y-4">
                {isPro(activeGuild) && (
                  <p className="text-13 text-muted-foreground">
                    {"Deleting this guild also cancels its Premium subscription right away. You won't be charged again, and the rest of the current billing period isn't refunded."}
                  </p>
                )}
                <Alert variant="destructive">
                  <AlertDescription className="text-muted-foreground">
                    Type <span className="font-mono font-semibold text-destructive">{deleteConfirmText}</span> to confirm.
                  </AlertDescription>
                </Alert>
                <Input
                  value={deleteConfirmInput}
                  onChange={(e) => setDeleteConfirmInput(e.target.value)}
                  placeholder={deleteConfirmText}
                  className="font-mono"
                />
              </ModalBody>
              <ModalFooter>
                <Button
                  variant="outline"
                  onClick={() => { setShowDeleteModal(false); setDeleteConfirmInput(''); }}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    setShowDeleteModal(false)
                    setDeleteConfirmInput('')
                    handleDeleteGuild()
                  }}
                  disabled={deleteConfirmInput !== deleteConfirmText}
                  loading={deleting}
                >
                  Delete guild
                </Button>
              </ModalFooter>
            </Modal>

            {/* Transfer Ownership Modal */}
            <Modal open={showTransferModal} onClose={() => { setShowTransferModal(false); setSelectedNewOwner(''); }} size="default">
              <ModalHeader emblem="crown" onClose={() => { setShowTransferModal(false); setSelectedNewOwner(''); }}>
                <ModalTitle>Transfer guild ownership</ModalTitle>
                <ModalDescription>
                  Select the member who will become the new guild owner. This action cannot be undone.
                </ModalDescription>
              </ModalHeader>
              <ModalBody className="space-y-4">
                <div className="rounded-lg border border-warning/30 bg-warning/10 p-4">
                  <p className="text-13 text-warning font-medium mb-2">Warning:</p>
                  <ul className="text-13 text-muted-foreground space-y-1 list-disc list-inside">
                    <li>The new owner will have full control over the guild</li>
                    <li>You will be demoted to Officer</li>
                    <li>You will lose the ability to delete the guild or transfer ownership</li>
                    <li>This action cannot be undone by you</li>
                  </ul>
                </div>

                <div className="space-y-2">
                  <Label>Select new owner</Label>
                  {eligibleNewOwners.length > 0 ? (
                    <Select
                      value={selectedNewOwner}
                      onChange={(e) => setSelectedNewOwner(e.target.value)}
                      className="w-full"
                    >
                      <option value="">Select a member...</option>
                      {eligibleNewOwners.map((member) => (
                        <option key={member.user_id} value={member.user_id}>
                          {member.mainCharacter?.name || member.discordName} ({member.role})
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <p className="text-13 text-muted-foreground">No other members available to transfer ownership to.</p>
                  )}
                </div>
              </ModalBody>
              <ModalFooter>
                <Button
                  variant="outline"
                  onClick={() => { setShowTransferModal(false); setSelectedNewOwner(''); }}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleTransferOwnership}
                  disabled={!selectedNewOwner}
                  loading={transferring}
                  className="bg-warning hover:bg-warning/90 text-black"
                >
                  Transfer ownership
                </Button>
              </ModalFooter>
            </Modal>
          </>
        )}
      </div>
  )
}
