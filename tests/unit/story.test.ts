import { expect, it } from 'vitest'
import { createGame, endTurn } from '../../supabase/functions/_shared/engine.ts'
import { guideCues } from '../../src/story/guide.config.ts'
import { advisorStages } from '../../src/story/advisor.config.ts'

it('вступительные подсказки оставляют управление игроку и не исполняют ход', () => {
  const game = createGame()
  expect(guideCues.every(cue=>cue.pages.length>0&&!cue.controls)).toBe(true)
  expect(game.turn).toBe(1)
  expect(game.orders).toEqual([])
  endTurn(game)
  expect(game.summary?.income).toBe(0)
  expect(game.happiness).toBe(75)
  expect(advisorStages).toEqual([])
})
