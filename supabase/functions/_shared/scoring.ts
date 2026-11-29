import { RULES } from './config.ts'
import { totalHappiness } from './engine.ts'
import type { Game } from './types.ts'

export function score(game: Game) {
  const happiness = totalHappiness(game)
  return { happiness, rate: happiness / RULES.totalMax, won: happiness === RULES.totalMax }
}
