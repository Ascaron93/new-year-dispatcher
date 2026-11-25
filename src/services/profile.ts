import { create } from 'zustand'
import { playerName } from '../../supabase/functions/_shared/config.ts'

export type Settings = { master: number; music: number; effects: number; muted: boolean; motion: boolean }
export type RecordEntry = { id: string; date: string; points: number; rate: number; errors: number; title: string; mode: 'practice' | 'ranked' | 'offline' }
type Profile = {
  name: string; settings: Settings; games: number; points: number; best: number; titles: string[];
  history: RecordEntry[]; tutorial: boolean; guideSeen: boolean; published: {session:string;result:string}[];
}
type ProfileStore = Profile & {
  rename: (value: string) => void; configure: (value: Partial<Settings>) => void;
  saveGame: (entry: RecordEntry) => void; finishGuide: (completed: boolean) => void; clear: () => void; publish: (session: string,result: string) => void
}
const key = 'op2027.profile.v1'
const defaults: Profile = {
  name:'', settings:{master:.65,music:.55,effects:.7,muted:false,motion:true},
  games:0, points:0, best:0, titles:[], history:[], tutorial:false, guideSeen:false, published:[],
}
const unit = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1
const natural = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0
const isRecord = (entry: RecordEntry) => !!entry && typeof entry.id === 'string' && typeof entry.date === 'string' &&
  natural(entry.points) && unit(entry.rate) && unit(entry.errors) && typeof entry.title === 'string' &&
  ['ranked','practice','offline'].includes(entry.mode)

function load(): Profile {
  try {
    const state = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Profile>
    const settings = {...defaults.settings}
    for (const item of ['master','music','effects'] as const) if (unit(state.settings?.[item])) settings[item] = state.settings[item]
    for (const item of ['muted','motion'] as const) if (typeof state.settings?.[item] === 'boolean') settings[item] = state.settings[item]
    return {
      name: typeof state.name === 'string' ? state.name.slice(0,48) : '',
      settings,
      games: natural(state.games) ? state.games : 0,
      points: natural(state.points) ? state.points : 0,
      best: natural(state.best) ? state.best : 0,
      history: Array.isArray(state.history) ? state.history.filter(isRecord).slice(0,20) : [],
      titles: Array.isArray(state.titles) ? state.titles.filter(title => typeof title === 'string').slice(0,32) : [],
      published: Array.isArray(state.published) ? state.published.flatMap(item => typeof item === 'string'
        ? [{session:'',result:item}] : typeof item?.session === 'string' && typeof item.result === 'string' ? [item] : []).slice(0,100) : [],
      tutorial: state.tutorial === true,
      guideSeen: state.guideSeen === true,
    }
  } catch {
    return defaults
  }
}

export const useProfile = create<ProfileStore>((set) => ({
  ...load(),
  rename: name => set({name}),
  configure: value => set(state => ({settings:{...state.settings,...value}})),
  saveGame: entry => set(state => state.history.some(item => item.id === entry.id) ? {} : ({
    games:state.games+1, points:state.points+entry.points, best:Math.max(state.best,entry.points),
    titles:[...new Set([...state.titles,entry.title])], history:[entry,...state.history].slice(0,20),
  })),
  finishGuide: completed => set(state=>({guideSeen:true,tutorial:state.tutorial||completed})),
  clear: () => set({games:0,points:0,best:0,titles:[],history:[],published:[]}),
  publish: (session,result) => set(state => ({published:[{session,result},...state.published.filter(saved => saved.result !== result)].slice(0,100)})),
}))

useProfile.subscribe(({name,settings,games,points,best,titles,history,tutorial,guideSeen,published}) => {
  try { localStorage.setItem(key,JSON.stringify({name,settings,games,points,best,titles,history,tutorial,guideSeen,published})) }
  catch { /* The current browser session can continue with in-memory preferences. */ }
})

export { playerName }
