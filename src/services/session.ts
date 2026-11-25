import { create } from 'zustand'
import { RULES } from '../../supabase/functions/_shared/config.ts'
import { act, createGame } from '../../supabase/functions/_shared/engine.ts'
import { score } from '../../supabase/functions/_shared/scoring.ts'
import { shiftSeed } from '../../supabase/functions/_shared/shift.ts'
import type { Action, Game } from '../../supabase/functions/_shared/types.ts'
import { useProfile } from './profile.ts'
import { savePublication } from './ranking.ts'
import type { RankedSession } from './ranking.ts'

type Session = {
  game: Game; id: string; ranked?: RankedSession; guiding: boolean;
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
  start: (ranked?: RankedSession) => void;
  endGuide: () => void;
  directive: (action: Action) => string | null;
  stop: () => void;
}

const uniqueId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)),value => value.toString(16).padStart(8,'0')).join('')

export const useSession = create<SessionStore>((set,get) => ({
  current:null,
  start: ranked => {
    const seed = ranked?.seed ?? shiftSeed()
    markActive(true)
    set({current:{game:createGame(seed),id:ranked?.id ?? uniqueId(),ranked,guiding:true}})
  },
  endGuide: () => {
    const current=get().current
    if (current?.guiding) set({current:{...current,guiding:false}})
  },
  directive: action => {
    const current = get().current
    if (!current) return 'Смена завершена.'
    const {game} = current
    const error = act(game,action)
    if (error) return error
    if (game.second === RULES.duration) {
      markActive(false)
      const result = score(game)
      useProfile.getState().saveGame({id:current.id,date:new Date().toISOString(),points:result.points,
        rate:result.rate,errors:result.errorRate,title:result.title,mode:current.ranked?'ranked':'offline'})
      if (current.ranked) savePublication({session:current.ranked,actions:game.actions})
    }
    set({current:{...current}})
    return null
  },
  stop: () => { markActive(false); set({current:null}) },
}))
