import { Bot, FolderOpen, Users, Wrench, type LucideIcon } from 'lucide-react'

export type SettingsSectionId = 'ai' | 'buckets' | 'users' | 'maintenance'

export interface SettingsSection {
  id: SettingsSectionId
  label: string
  icon: LucideIcon
  adminOnly: boolean
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  { id: 'ai', label: 'AI', icon: Bot, adminOnly: true },
  { id: 'buckets', label: 'Buckets', icon: FolderOpen, adminOnly: false },
  { id: 'users', label: 'Users', icon: Users, adminOnly: true },
  { id: 'maintenance', label: 'Maintenance', icon: Wrench, adminOnly: true },
]

export function visibleSections(isAdmin: boolean): SettingsSection[] {
  return SETTINGS_SECTIONS.filter((s) => isAdmin || !s.adminOnly)
}
