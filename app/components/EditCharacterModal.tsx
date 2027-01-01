'use client'

import { useState, useEffect } from 'react'
import { useGuildContext, Character } from '@/app/contexts/GuildContext'
import { createClient } from '@/utils/supabase/client'
import { HugeiconsIcon } from '@hugeicons/react'
import { Delete01Icon, Download04Icon, Link01Icon, Logout01Icon } from '@hugeicons/core-free-icons'
import {
  Modal,
  ModalHeader,
  ModalTitle,
  ModalBody,
  ModalFooter,
} from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useNotification } from '@/app/contexts/NotificationContext'
import { BattlenetCharacterPickerModal } from '@/app/components/BattlenetCharacterPickerModal'
import Image from 'next/image'
import { GuildIcon } from '@/app/components/GuildIcon'
import { trackClientEvent } from '@/utils/analytics/client'
import { Card } from '@/components/ui/card'
import { classTextColor } from '@/lib/class-text-color'

interface WowClass {
  id: string
  name: string
  color_hex: string
}

interface ClassSpec {
  id: string
  class_id: string
  name: string
}

interface EditCharacterModalProps {
  isOpen: boolean
  onClose: () => void
  character: Character | null
  onSuccess?: () => void
}

export function EditCharacterModal({ isOpen, onClose, character, onSuccess }: EditCharacterModalProps) {
  const { user, refreshCharacters, characterMemberships, userCharacters } = useGuildContext()
  const { showNotification } = useNotification()
  const supabase = createClient()

  const [name, setName] = useState('')
  const [classId, setClassId] = useState('')
  const [specId, setSpecId] = useState('')
  const [isMain, setIsMain] = useState(false)

  // Initial values for change detection
  const [initialValues, setInitialValues] = useState({
    name: '',
    classId: '',
    specId: '',
    isMain: false
  })

  // Check if form has unsaved changes
  const hasChanges =
    name !== initialValues.name ||
    classId !== initialValues.classId ||
    specId !== initialValues.specId ||
    isMain !== initialValues.isMain

  const [classes, setClasses] = useState<WowClass[]>([])
  const [classSpecs, setClassSpecs] = useState<ClassSpec[]>([])
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteConfirmName, setDeleteConfirmName] = useState('')
  const [error, setError] = useState('')
  const [hasBattlenet, setHasBattlenet] = useState(false)
  const [showLinkPicker, setShowLinkPicker] = useState(false)
  const [syncingGear, setSyncingGear] = useState(false)
  const [removeGuildId, setRemoveGuildId] = useState<string | null>(null)
  const [removingGuildId, setRemovingGuildId] = useState<string | null>(null)

  // The parent can hold the character as it was when this window opened, so
  // read the Battle.net link from the refreshed list: linking updates it.
  const linkedCharacter = userCharacters.find((c) => c.id === character?.id) ?? character
  // Saving an edit used to erase the realm, and gear sync needs one.
  const needsRelink = !!linkedCharacter?.battle_net_id && !linkedCharacter.realm

  useEffect(() => {
    if (isOpen && character) {
      loadClasses()
      loadClassSpecs()
      checkBattlenetAccount()
      // Set form values from character
      setName(character.name)
      setClassId(character.class_id || '')
      setSpecId(character.spec_id || '')
      setIsMain(character.is_main)
      // Store initial values for change detection
      setInitialValues({
        name: character.name,
        classId: character.class_id || '',
        specId: character.spec_id || '',
        isMain: character.is_main
      })
      setError('')
      setShowDeleteConfirm(false)
      setDeleteConfirmName('')
      setRemoveGuildId(null)
      setRemovingGuildId(null)
    }
  }, [isOpen, character])

  const handleRemoveFromGuild = async (guildId: string) => {
    if (!character) return
    setRemovingGuildId(guildId)
    try {
      const response = await fetch(`/api/characters/${character.id}/guilds`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_id: guildId }),
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        showNotification('error', data.error || 'Couldn\'t remove character from guild. Try again.')
        return
      }

      await refreshCharacters()
      showNotification('success', 'Character removed from guild.')
    } catch {
      showNotification('error', 'Couldn\'t remove character from guild. Check your connection and try again.')
    } finally {
      setRemovingGuildId(null)
      setRemoveGuildId(null)
    }
  }

  const loadClasses = async () => {
    const { data, error } = await supabase
      .from('wow_classes')
      .select('*')
      .order('name', { ascending: true })

    if (!error) {
      setClasses(data || [])
    }
  }

  const loadClassSpecs = async () => {
    const { data, error } = await supabase
      .from('class_specs')
      .select('*')
      .order('name', { ascending: true })

    if (!error) {
      setClassSpecs(data || [])
    }
  }

  const checkBattlenetAccount = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data } = await supabase
      .from('battlenet_accounts')
      .select('id')
      .eq('user_id', user.id)
      .single()

    setHasBattlenet(!!data)
  }

  const getAvailableSpecs = () => {
    if (!classId) return []
    return classSpecs.filter(spec => spec.class_id === classId)
  }

  const handleClassChange = (newClassId: string) => {
    setClassId(newClassId)
    setSpecId('')
  }

  // Same request as the character edit page. That page is not linked from
  // anywhere, so this modal is the only place most players can reach the sync.
  const handleSyncGear = async () => {
    if (!linkedCharacter?.battle_net_id) return

    setSyncingGear(true)

    try {
      const response = await fetch('/api/battlenet/characters/sync-gear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          characterId: linkedCharacter.id,
          version: linkedCharacter.game_version || 'cata-classic',
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        showNotification('error', data.error || 'Couldn\'t sync gear from Battle.net')
        return
      }

      showNotification('success', `Gear synced. ${data.gear_synced} items updated.`)
    } catch {
      showNotification('error', 'Couldn\'t sync gear. Check your connection.')
    } finally {
      setSyncingGear(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!character) return
    setError('')

    if (!name.trim()) {
      setError('Character name is required')
      return
    }

    if (!classId) {
      setError('Character class is required')
      return
    }

    // Spec is required if the class has specs available
    const availableSpecs = classSpecs.filter(spec => spec.class_id === classId)
    if (availableSpecs.length > 0 && !specId) {
      setError('Specialization is required')
      return
    }

    setSaving(true)

    try {
      const response = await fetch(`/api/characters/${character.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        // Only what this window edits. Realm, level and region come from
        // Battle.net, and gear sync needs the realm.
        body: JSON.stringify({
          name: name.trim(),
          class_id: classId,
          spec_id: specId || null,
          is_main: isMain
        })
      })

      const data = await response.json()

      if (!response.ok) {
        setError(data.error || 'Couldn\'t save changes. Check the name and try again.')
        setSaving(false)
        return
      }

      await refreshCharacters()
      setSaving(false)
      onClose()
      onSuccess?.()
    } catch (err) {
      console.error('Error updating character:', err)
      setError('Couldn\'t save changes. Check your connection and try again.')
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!character) return

    if (deleteConfirmName.toLowerCase() !== character.name.toLowerCase()) {
      setError('Character name does not match')
      return
    }

    setDeleting(true)
    setError('')

    try {
      const response = await fetch(`/api/characters/${character.id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          confirmName: deleteConfirmName
        })
      })

      const data = await response.json()

      if (!response.ok) {
        setError(data.error || 'Couldn\'t delete character. Try again or contact an officer.')
        setDeleting(false)
        return
      }

      // Redirect to dashboard to refresh all state
      trackClientEvent('character_deleted')
      window.location.href = '/overview'
    } catch (err) {
      console.error('Error deleting character:', err)
      setError('Couldn\'t delete character. Check your connection and try again.')
      setDeleting(false)
    }
  }

  const handleCancelDelete = () => {
    setShowDeleteConfirm(false)
    setDeleteConfirmName('')
  }

  if (!character) return null

  const selectedClass = classes.find(c => c.id === classId)
  const characterGuildMemberships = characterMemberships.filter(
    m => m.character_id === character.id
  )
  const isLastOwnCharacterInGuild = (guildId: string) =>
    !characterMemberships.some(
      m => m.guild_id === guildId && m.character_id !== character.id
    )
  const pendingRemovalMembership = removeGuildId
    ? characterGuildMemberships.find(m => m.guild_id === removeGuildId)
    : null
  const existingBattleNetIds = userCharacters
    // A character being relinked must be able to pick itself again.
    .filter((c) => !(needsRelink && c.id === character.id))
    .map((c: { battle_net_id?: number | null }) => c.battle_net_id)
    .filter((id): id is number => id != null)

  return (
    <>
    <Modal open={isOpen && !showLinkPicker && !removeGuildId} onClose={onClose} size="default">
      <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
        <ModalHeader emblem="hand-mirror" onClose={onClose}>
          <ModalTitle>Edit character</ModalTitle>
        </ModalHeader>

        <ModalBody className="space-y-5">
          {/* Error Message */}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* Character Name */}
          <div>
            <Label className="mb-2">
              Character name <span className="text-destructive">*</span>
            </Label>
            <Input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter character name"
            />
          </div>

          {/* Class */}
          <div>
            <Label className="mb-2">
              Class <span className="text-destructive">*</span>
            </Label>
            <Select
              value={classId}
              onChange={(e) => handleClassChange(e.target.value)}
              style={selectedClass ? { color: classTextColor(selectedClass.color_hex) } : undefined}
            >
              <option value="" className="text-foreground bg-background-elevated">Select a class</option>
              {classes.map((cls) => (
                <option
                  key={cls.id}
                  value={cls.id}
                  style={{ color: classTextColor(cls.color_hex) }}
                  className="bg-background-elevated"
                >
                  {cls.name}
                </option>
              ))}
            </Select>
          </div>

          {/* Spec */}
          {classId && getAvailableSpecs().length > 0 && (
            <div>
              <Label className="mb-2">
                Specialization <span className="text-destructive">*</span>
              </Label>
              <Select
                value={specId}
                onChange={(e) => setSpecId(e.target.value)}
              >
                <option value="">Select a specialization</option>
                {getAvailableSpecs().map((spec) => (
                  <option key={spec.id} value={spec.id}>
                    {spec.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          {/* Main/Alt Toggle */}
          <div className="flex items-center justify-between">
            <Label>Character type</Label>
            <SegmentedControl
              size="sm"
              options={[
                { value: 'main', label: 'Main' },
                { value: 'alt', label: 'Alt' },
              ]}
              value={isMain ? 'main' : 'alt'}
              onChange={(value) => setIsMain(value === 'main')}
            />
          </div>

          {/* Guild memberships */}
          {characterGuildMemberships.length > 0 && (
            <Card className="border-border-strong p-4">
              <p className="font-medium text-foreground mb-1 text-13">Guild memberships</p>
              <p className="text-12 text-muted-foreground mb-3">
                This character is a member of {characterGuildMemberships.length} guild{characterGuildMemberships.length !== 1 ? 's' : ''}
              </p>
              <div className="space-y-2">
                {characterGuildMemberships.map((membership) => {
                  const guild = membership.guild
                  const isCreator = !!user && guild.created_by === user.id
                  const blockRemove = isCreator && isLastOwnCharacterInGuild(guild.id)
                  return (
                    <Card
                      variant="nested"
                      key={membership.id}
                      className="flex items-center justify-between gap-3 p-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <GuildIcon
                          guildId={guild.id}
                          src={guild.icon_url}
                          alt={guild.name}
                          size={28}
                          className="w-7 h-7 rounded outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10 shrink-0"
                          fallback={
                            <div className="w-7 h-7 rounded bg-accent/20 border border-accent/30 flex items-center justify-center shrink-0">
                              <span className="text-accent text-11 font-bold">{guild.name.charAt(0)}</span>
                            </div>
                          }
                        />
                        <div className="min-w-0">
                          <p className="text-13 font-medium text-foreground truncate">{guild.name}</p>
                          <p className="text-11 text-muted-foreground truncate">{membership.role}</p>
                        </div>
                      </div>
                      {blockRemove ? (
                        <span
                          className="text-11 text-muted-foreground text-right shrink-0"
                          title="You created this guild and this is your last character in it. Add another character first, or delete the guild."
                        >
                          Last creator character
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setRemoveGuildId(guild.id)}
                          disabled={removingGuildId !== null}
                          className="shrink-0 border-destructive/50 text-destructive hover:bg-destructive/10"
                        >
                          <HugeiconsIcon icon={Logout01Icon} size={14} />
                          Remove
                        </Button>
                      )}
                    </Card>
                  )
                })}
              </div>
            </Card>
          )}

          {/* Battle.net gear sync */}
          {!!linkedCharacter?.battle_net_id && !needsRelink && (
            <Card className="flex items-center justify-between gap-3 p-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 bg-brand-battlenet/10 border border-brand-battlenet/30 rounded-lg flex items-center justify-center shrink-0">
                  <Image src="/icons/battlenet.svg" alt="Battle.net" width={20} height={20} className="w-5 h-5" style={{ filter: 'brightness(0) saturate(100%) invert(30%) sepia(93%) saturate(1352%) hue-rotate(196deg) brightness(97%) contrast(101%)' }} />
                </div>
                <div className="min-w-0">
                  <p className="text-13 font-medium text-foreground">Battle.net gear sync</p>
                  <p className="text-12 text-muted-foreground">Replace equipped gear with the latest data from Battle.net</p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSyncGear}
                loading={syncingGear}
                loadingText="Syncing gear…"
                className="shrink-0"
              >
                <HugeiconsIcon icon={Download04Icon} size={14} />
                Sync gear
              </Button>
            </Card>
          )}

          {/* Link to Battle.net */}
          {(!linkedCharacter?.battle_net_id || needsRelink) && hasBattlenet && (
            <Card className="flex items-center justify-between gap-3 p-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 bg-brand-battlenet/10 border border-brand-battlenet/30 rounded-lg flex items-center justify-center shrink-0">
                  <Image src="/icons/battlenet.svg" alt="Battle.net" width={20} height={20} className="w-5 h-5" style={{ filter: 'brightness(0) saturate(100%) invert(30%) sepia(93%) saturate(1352%) hue-rotate(196deg) brightness(97%) contrast(101%)' }} />
                </div>
                <div className="min-w-0">
                  <p className="text-13 font-medium text-foreground">{needsRelink ? 'Relink to Battle.net' : 'Link to Battle.net'}</p>
                  <p className="text-12 text-muted-foreground">
                    {needsRelink
                      ? 'This character has no realm saved. Relink it to sync gear.'
                      : 'Enable gear sync by linking to your account'}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowLinkPicker(true)}
              >
                <HugeiconsIcon icon={Link01Icon} size={14} />
                {needsRelink ? 'Relink' : 'Link'}
              </Button>
            </Card>
          )}

          {/* Delete Section */}
          <div className="border-t border-border-strong pt-5">
            <p className="text-13 font-medium text-destructive mb-2">Danger zone</p>
            <p className="text-12 text-muted-foreground mb-3">
              Deleting a character will remove all loot submissions and guild memberships.
            </p>

            {!showDeleteConfirm ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowDeleteConfirm(true)}
                className="border-destructive/50 text-destructive hover:bg-destructive/10"
              >
                <HugeiconsIcon icon={Delete01Icon} size={16} />
                Delete character
              </Button>
            ) : (
              <div className="space-y-3">
                <div className="p-3 bg-destructive/10 border border-destructive/50 rounded-xl">
                  <p className="text-destructive text-12 mb-2">
                    Type <span className="font-bold text-foreground">{character.name}</span> to confirm:
                  </p>
                  <Input
                    type="text"
                    value={deleteConfirmName}
                    onChange={(e) => setDeleteConfirmName(e.target.value)}
                    placeholder="Type character name"
                    variant="rounded"
                    size="sm"
                    className="border-destructive/50 focus-visible:border-destructive"
                    autoFocus
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleDelete}
                    loading={deleting}
                    disabled={deleteConfirmName.toLowerCase() !== character.name.toLowerCase()}
                  >
                    <HugeiconsIcon icon={Delete01Icon} size={16} />
                    Delete forever
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCancelDelete}
                    disabled={deleting}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>
        </ModalBody>

        <ModalFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            disabled={!hasChanges}
          >
            Save changes
          </Button>
        </ModalFooter>
      </form>
    </Modal>

    <BattlenetCharacterPickerModal
      key={character.id}
      open={showLinkPicker}
      onClose={() => setShowLinkPicker(false)}
      existingBattleNetIds={existingBattleNetIds}
      mode="link"
      linkCharacterId={character.id}
      linkCharacterName={character.name}
      linkGameVersion={linkedCharacter?.game_version}
      onLinkComplete={() => {
        refreshCharacters()
        onSuccess?.()
      }}
    />

    <Modal
      open={!!removeGuildId}
      onClose={() => {
        if (removingGuildId === null) setRemoveGuildId(null)
      }}
      size="sm"
    >
      <ModalHeader>
        <ModalTitle>Remove from guild?</ModalTitle>
      </ModalHeader>
      <ModalBody>
        <p className="text-muted-foreground text-14">
          {character.name} will be removed from {pendingRemovalMembership?.guild.name ?? 'this guild'}. Their loot list and submissions in this guild will no longer be visible until you add them back.
        </p>
      </ModalBody>
      <ModalFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => setRemoveGuildId(null)}
          disabled={removingGuildId !== null}
        >
          Keep in guild
        </Button>
        <Button
          type="button"
          variant="destructive"
          onClick={() => {
            if (removeGuildId) handleRemoveFromGuild(removeGuildId)
          }}
          loading={removingGuildId !== null}
        >
          <HugeiconsIcon icon={Logout01Icon} size={16} />
          Remove from guild
        </Button>
      </ModalFooter>
    </Modal>
    </>
  )
}
