import { get, put } from './client'
import type { AppSetting } from '../types'

export const settingsApi = {
  list: () => get<AppSetting[]>('/settings'),
  get: (key: string) => get<AppSetting>(`/settings/${key}`),
  /** Save several settings atomically (all or none). */
  updateMany: (values: Record<string, string>) =>
    put<AppSetting[]>('/settings', { values }),
  update: (key: string, value: string) =>
    put<AppSetting>(`/settings/${key}`, { value }),
}
