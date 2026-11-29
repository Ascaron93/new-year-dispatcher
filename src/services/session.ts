import { create } from 'zustand'
import { buy, createGame, endTurn, setPlan } from '../../supabase/functions/_shared/engine.ts'
import { score } from '../../supabase/functions/_shared/scoring.ts'
import type { Game, Plan, Purchase } from '../../supabase/functions/_shared/types.ts'
import { useProfile } from './profile.ts'
import { savePublication } from './ranking.ts'
import type { RankedSession } from './ranking.ts'

type Session = { game: Game; id: string; ranked?: RankedSession }
type SessionStore = {
  current: Session | null
  start: (ranked?: RankedSession) => void
  buy: (purchase: Purchase) => string | null
  plan: (plan: Plan) => string | null
  endTurn: (expectedTurn: number) => string | null
  stop: () => void
}

const interruptedKey = 'op2027.active'
function markActive(value: boolean) {
  try {
    if (value) sessionStorage.setItem(interruptedKey, 'true')
    else sessionStorage.removeItem(interruptedKey)
  } catch { /* The current shift can continue without browser storage. */ }
}

function readInterrupted() {
  try {
    const active = sessionStorage.getItem(interruptedKey) === 'true'
    markActive(false)
    return active
  } catch { return false }
}
export const interrupted = readInterrupted()
const uniqueId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('')

export const useSession = create<SessionStore>((set, get) => {
  function update(action: (game: Game) => string | null) {
    const session = get().current
    if (!session) return 'Смена завершена.'
    const game = structuredClone(session.game)
    const error = action(game)
    if (error) return error
    if (game.finished) {
      markActive(false)
      useProfile.getState().saveGame({
        id: session.id, date: new Date().toISOString(), happiness: score(game).happiness, mode: session.ranked ? 'ranked' : 'offline',
      })
      if (session.ranked) savePublication({ session: session.ranked, orders: game.orders })
    }
    set({ current: { ...session, game } })
    return null
  }

  return {
    current: null,
    start: ranked => {
      markActive(true)
      set({ current: { game: createGame(), id: ranked?.id ?? uniqueId(), ranked } })
    },
    buy: purchase => update(game => buy(game, purchase)),
    plan: plan => update(game => setPlan(game, plan)),
    endTurn: expectedTurn => update(game => game.turn === expectedTurn ? endTurn(game) : 'Этот ход уже исполнен.'),
    stop: () => { markActive(false); set({ current: null }) },
  }
});
