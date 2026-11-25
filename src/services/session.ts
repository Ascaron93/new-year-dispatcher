import { create } from 'zustand'
import { RULES } from '../../supabase/functions/_shared/config.ts'
import { act, createGame, tick } from '../../supabase/functions/_shared/engine.ts'
import { score } from '../../supabase/functions/_shared/scoring.ts'
import type { Action, Game } from '../../supabase/functions/_shared/types.ts'
import { useProfile } from './profile.ts'
import { savePublication } from './ranking.ts'
import type { RankedSession } from './ranking.ts'

export type Mode = 'practice' | 'ranked' | 'tutorial'
type Session = {
  game: Game; mode: Mode; id: string; ranked?: RankedSession; anchor: number; offset: number;
  paused: boolean; speed: number; revision: number;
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
  update: (now?: number) => void;
  directive: (action: Action) => string | null;
  speed: (value: number) => void;
  pause: () => void;
  stop: () => void;
  advanceTutorial: () => void;
}

const elapsed = (session: Session, now: number) =>
  session.offset + (session.paused ? 0 : Math.max(0,now - session.anchor) * session.speed)
const uniqueId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)),value => value.toString(16).padStart(8,'0')).join('')

export const useSession = create<SessionStore>((set,get) => ({
  current:null,
  start: (mode,ranked) => {
    const seed = ranked?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]
    markActive(mode !== 'tutorial')
    set({current:{game:createGame(seed),id:ranked?.id ?? uniqueId(),mode,ranked,offset:0,
      anchor:performance.now(),paused:mode === 'tutorial',speed:1,revision:0}})
  },
  update: (now = performance.now()) => {
    const current = get().current
    if (!current || current.game.second >= RULES.duration) return
    const seconds = Math.min(RULES.duration,Math.floor(elapsed(current,now) / 1000))
    if (seconds <= current.game.second) return
    while (current.game.second < seconds) tick(current.game)
    if (seconds === RULES.duration && current.mode !== 'tutorial') {
      markActive(false)
      const result = score(current.game)
      useProfile.getState().saveGame({id:current.id,date:new Date().toISOString(),points:result.points,
        rate:result.rate,errors:result.errorRate,title:result.title,mode:current.mode})
      if (current.ranked) savePublication({session:current.ranked,actions:current.game.actions})
    }
    set({current:{...current,revision:current.revision + 1}})
  },
  directive: action => {
    get().update()
    const current = get().current
    if (!current) return 'Операция завершена.'
    const error = act(current.game,action)
    if (!error) set({current:{...current,revision:current.revision + 1}})
    return error
  },
  speed: speed => {
    if (![1,2,4].includes(speed)) return
    get().update()
    const current = get().current
    if (!current || current.mode !== 'practice') return
    const now = performance.now()
    set({current:{...current,offset:elapsed(current,now),anchor:now,speed}})
  },
  pause: () => {
    get().update()
    const current = get().current
    if (!current || current.mode !== 'practice') return
    const now = performance.now()
    set({current:{...current,offset:elapsed(current,now),anchor:now,paused:!current.paused}})
  },
  advanceTutorial: () => {
    const current = get().current
    if (!current || current.mode !== 'tutorial') return
    for (let i = 0; i < 24; i++) tick(current.game)
    set({current:{...current,revision:current.revision+1}})
  },
  stop: () => { markActive(false); set({current:null}) },
}))
