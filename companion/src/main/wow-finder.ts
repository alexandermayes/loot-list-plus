import fs from 'fs'
import path from 'path'
import os from 'os'

export interface WowInstall {
  basePath: string
  versions: WowVersion[]
}

export interface WowVersion {
  name: string
  path: string
  savedVarsPath: string | null
  addonPath: string
}

const PLATFORM_PATHS = {
  darwin: ['/Applications/World of Warcraft'],
  win32: [
    'C:\\Program Files (x86)\\World of Warcraft',
    'C:\\Program Files\\World of Warcraft',
    'D:\\World of Warcraft',
  ],
  linux: [
    path.join(os.homedir(), '.wine/drive_c/Program Files (x86)/World of Warcraft'),
    path.join(os.homedir(), 'Games/World of Warcraft'),
  ],
}

const VERSION_FOLDERS: Record<string, string> = {
  '_forever_': 'WoW Forever',
  '_anniversary_': 'Classic Anniversary',
  '_classic_era_': 'Classic Era',
  '_classic_': 'Classic (TBC/Wrath/Cata)',
  '_retail_': 'Retail',
}

export class WowFinder {
  /**
   * Auto-detect WoW installation path
   */
  static detect(): WowInstall | null {
    const platform = os.platform() as 'darwin' | 'win32' | 'linux'
    const searchPaths = PLATFORM_PATHS[platform] || []

    for (const basePath of searchPaths) {
      if (fs.existsSync(basePath)) {
        const versions = this.findVersions(basePath)
        if (versions.length > 0) {
          return { basePath, versions }
        }
      }
    }

    return null
  }

  /**
   * Validate a manually provided WoW path
   */
  static validate(wowPath: string): WowInstall | null {
    if (!fs.existsSync(wowPath)) return null

    const versions = this.findVersions(wowPath)
    if (versions.length === 0) return null

    return { basePath: wowPath, versions }
  }

  /**
   * Find WoW version folders within a base path
   */
  private static findVersions(basePath: string): WowVersion[] {
    const versions: WowVersion[] = []

    for (const [folder, name] of Object.entries(VERSION_FOLDERS)) {
      const versionPath = path.join(basePath, folder)
      if (fs.existsSync(versionPath)) {
        const addonPath = path.join(versionPath, 'Interface', 'AddOns')
        const savedVarsPath = this.findSavedVariables(versionPath)

        versions.push({
          name,
          path: versionPath,
          savedVarsPath,
          addonPath,
        })
      }
    }

    return versions
  }

  /**
   * Find the SavedVariables folder of a WoW version: the account whose
   * LootListPlus.lua the game wrote last, or the first account when the addon
   * has not saved anything yet.
   */
  private static findSavedVariables(versionPath: string): string | null {
    const wtfPath = path.join(versionPath, 'WTF', 'Account')
    if (!fs.existsSync(wtfPath)) return null

    try {
      const folders = fs.readdirSync(wtfPath)
        .filter(account => !account.startsWith('.'))
        .map(account => path.join(wtfPath, account, 'SavedVariables'))
        .filter(folder => fs.existsSync(folder))
      return this.lastPlayed(folders) ?? folders[0] ?? null
    } catch {
      // Permission denied or other fs error
      return null
    }
  }

  /** The folder whose LootListPlus.lua was written last, or null when none has one. */
  private static lastPlayed(folders: string[]): string | null {
    let latest: { folder: string; time: number } | null = null
    for (const folder of folders) {
      const file = this.getSavedVarsFile(folder)
      if (!fs.existsSync(file)) continue
      const time = fs.statSync(file).mtimeMs
      if (!latest || time > latest.time) latest = { folder, time }
    }
    return latest?.folder ?? null
  }

  /**
   * The LootListPlus.lua to sync. People have several WoW versions installed;
   * the one they raid on is the one that saved last. Null when no version has
   * a SavedVariables folder.
   */
  static findSyncFile(install: WowInstall): string | null {
    const folders = install.versions.flatMap(version => version.savedVarsPath ?? [])
    const folder = this.lastPlayed(folders) ?? folders[0]
    return folder ? this.getSavedVarsFile(folder) : null
  }

  /**
   * Get the full path to the addon's SavedVariables file
   */
  static getSavedVarsFile(savedVarsPath: string): string {
    return path.join(savedVarsPath, 'LootListPlus.lua')
  }
}
