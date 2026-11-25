import { create } from 'zustand'
import { RULES } from '../../supabase/functions/_shared/config.ts'
import { act, createGame, raiseIncident } from '../../supabase/functions/_shared/engine.ts'
import { score } from '../../supabase/functions/_shared/scoring.ts'
import type { Action, Game } from '../../supabase/functions/_shared/types.ts'
import { useProfile } from './profile.ts'
import { savePublication } from './ranking.ts'
import type { RankedSession } from './ranking.ts'

export type Mode = 'practice' | 'ranked' | 'tutorial'
type Session = {
  game: Game; mode: Mode; id: string; ranked?: RankedSession;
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
  start: (mode: Mode, ranked?: RankedSession) => void;
  directive: (action: Action) => string | null;
  stop: () => void;
}

const uniqueId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)),value => value.toString(16).padStart(8,'0')).join('')

export const useSession = create<SessionStore>((set,get) => ({
  current:null,
  start: (mode,ranked) => {
    const seed = ranked?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]
    markActive(mode !== 'tutorial')
    set({current:{game:createGame(seed),id:ranked?.id ?? uniqueId(),mode,ranked}})
  },
  directive: action => {
    const current = get().current
    if (!current) return 'Операция завершена.'
    const {game} = current
    const error = act(game,action)
    if (error) return error
    if (current.mode === 'tutorial' && action.type === 'endTurn' && game.second === RULES.turnMinutes)
      raiseIncident(game,'storm','eu')
    if (game.second === RULES.duration && current.mode !== 'tutorial') {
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
