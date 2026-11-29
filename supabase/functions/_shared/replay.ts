import { PURCHASES, RULES } from './config.ts'
import { buy, createGame, endTurn, setPlan } from './engine.ts'
import { score } from './scoring.ts'
import type { Plan, Purchase } from './types.ts'

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

export function replay(orders: unknown) {
  if (!Array.isArray(orders) || orders.length === 0 || orders.length > RULES.turns) {
    throw new Error('Некорректное число ходов.')
  }
  const game = createGame()
  for (const order of orders) {
    if (game.finished) throw new Error('В журнале есть ходы после завершения смены.')
    if (!object(order) || !Array.isArray(order.purchases) || order.purchases.length > RULES.actionsPerTurn ||
        !object(order.plan) || !object(order.plan.workers) || !object(order.plan.routes)) {
      throw new Error('Некорректный план хода.')
    }
    for (const purchase of order.purchases) {
      if (typeof purchase !== 'string' || !Object.hasOwn(PURCHASES, purchase)) throw new Error('Неизвестная покупка.')
      const error = buy(game, purchase as Purchase)
      if (error) throw new Error(error)
    }
    const error = setPlan(game, order.plan as unknown as Plan)
    if (error) throw new Error(error)
    endTurn(game)
  }
  if (!game.finished) throw new Error('Завершите смену перед публикацией.')
  return { game, result: score(game) }
}
