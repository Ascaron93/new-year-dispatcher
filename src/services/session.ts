import { create } from 'zustand'
import { RULES } from '../../supabase/functions/_shared/config.ts'
import { act, createGame } from '../../supabase/functions/_shared/engine.ts'
import { score } from '../../supabase/functions/_shared/scoring.ts'
import type { Action, Game } from '../../supabase/functions/_shared/types.ts'
import { useProfile } from './profile.ts'
import { savePublication } from './ranking.ts'
import type { RankedSession } from './ranking.ts'

type Mode = 'practice' | 'ranked'
type SessionOptions = {guide:boolean;ranked?:RankedSession}
type Session = {
  game: Game; mode: Mode; id: string; ranked?: RankedSession; guide: boolean;
}

const interruptedKey = 'op2027.active'
function readInterrupted() {
  try {
    const value = sessionStorage.getItem(interruptedKey) === 'true'
    sessionStorage.removeItem(interruptedKey)
    return value
  } catch { return false }
}
export const interrupted = readInterrupted()
function markActive(value: boolean) {
  try { if (value) sessionStorage.setItem(interruptedKey,'true'); else sessionStorage.removeItem(interruptedKey) }
  catch { /* The game can continue without restore hints. */ }
}

type SessionStore = {
  current: Session | null;
  start: (mode: Mode, options: SessionOptions) => void;
  directive: (action: Action) => string | null;
  stop: () => void;
}

const uniqueId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)),value => value.toString(16).padStart(8,'0')).join('')

export const useSession = create<SessionStore>((set,get) => ({
  current:null,
  start: (mode,{guide,ranked}) => {
    const seed = ranked?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]
    if (!guide) useProfile.getState().finishGuide(false)
    markActive(true)
    set({current:{game:createGame(seed),id:ranked?.id ?? uniqueId(),mode,ranked,guide}})
  },
  directive: action => {
    const current = get().current
    if (!current) return 'Операция завершена.'
    const {game} = current
    const error = act(game,action)
    if (error) return error
    if (game.second === RULES.duration) {
      markActive(false)
      const result = score(game)
      useProfile.getState().saveGame({id:current.id,date:new Date().toISOString(),points:result.points,
        rate:result.rate,errors:result.errorRate,title:result.title,mode:current.mode})
      if (current.ranked) savePublication({session:current.ranked,actions:game.actions})
    }
    set({current:{...current}})
    return null
  },
  stop: () => { markActive(false); set({current:null}) },
}))
