import { create } from 'zustand'
import { playerName, RULES } from '../../supabase/functions/_shared/config.ts'

export type Settings = { master: number; music: number; effects: number; muted: boolean; motion: boolean }
export type RecordEntry = { id: string; date: string; happiness: number; mode: 'ranked' | 'offline' }
type Profile = {
  name: string; settings: Settings; games: number; total: number; best: number
  history: RecordEntry[]; published: {session: string; result: string}[]
}
type ProfileStore = Profile & {
  rename: (value: string) => void
  configure: (value: Partial<Settings>) => void
  saveGame: (entry: RecordEntry) => void
  clear: () => void
  publish: (session: string, result: string) => void
}

const preferencesKey = 'op2027.preferences.v1'
const resultsKey = 'op2027.happiness.profile.' + RULES.version
const defaultSettings: Settings = { master: .65, music: .55, effects: .7, muted: false, motion: true }
const emptyResults = (): Omit<Profile, 'name' | 'settings'> => ({ games: 0, total: 0, best: 0, history: [], published: [] })
const natural = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

function load<T>(key: string): Partial<T> | undefined {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? undefined }
  catch { return undefined }
}

function preferences() {
  const saved = load<Profile>(preferencesKey) ?? load<Profile>('op2027.profile.v1')
  const settings = { ...defaultSettings }
  for (const key of ['master', 'music', 'effects'] as const) {
    const value = saved?.settings?.[key]
    if (typeof value === 'number' && value >= 0 && value <= 1) settings[key] = value
  }
  for (const key of ['muted', 'motion'] as const) {
    const value = saved?.settings?.[key]
    if (typeof value === 'boolean') settings[key] = value
  }
  return { name: typeof saved?.name === 'string' ? saved.name.slice(0, 48) : '', settings }
}

function results() {
  const saved = load<Profile>(resultsKey)
  const data = emptyResults()
  if (natural(saved?.games)) data.games = saved.games
  if (natural(saved?.total)) data.total = saved.total
  if (natural(saved?.best) && saved.best <= RULES.totalMax) data.best = saved.best
  if (Array.isArray(saved?.history)) data.history = saved.history.filter(entry => entry && typeof entry.id === 'string' &&
    typeof entry.date === 'string' && natural(entry.happiness) && entry.happiness <= RULES.totalMax &&
    ['offline', 'ranked'].includes(entry.mode)).slice(0, 20)
  if (Array.isArray(saved?.published)) data.published = saved.published.filter(entry =>
    typeof entry?.session === 'string' && typeof entry.result === 'string').slice(0, 100)
  return data
}

export const useProfile = create<ProfileStore>(set => ({
  ...preferences(), ...results(),
  rename: name => set({ name }),
  configure: value => set(state => ({ settings: { ...state.settings, ...value } })),
  saveGame: entry => set(state => state.history.some(item => item.id === entry.id) ? state : ({
    games: state.games + 1, total: state.total + entry.happiness, best: Math.max(state.best, entry.happiness),
    history: [entry, ...state.history].slice(0, 20),
  })),
  clear: () => set(emptyResults()),
  publish: (session, result) => set(state => ({
    published: [{ session, result }, ...state.published.filter(item => item.result !== result)].slice(0, 100),
  })),
}))

useProfile.subscribe(({ name, settings, games, total, best, history, published }) => {
  try {
    localStorage.setItem(preferencesKey, JSON.stringify({ name, settings }))
    localStorage.setItem(resultsKey, JSON.stringify({ games, total, best, history, published }))
  } catch { /* Storage may be unavailable in the current browser. */ }
})

export { playerName }
