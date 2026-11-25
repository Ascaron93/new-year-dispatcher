import { RANKS, RULES } from './config.ts'
import { clamp, progress } from './engine.ts'
import type { Game } from './types.ts'

export function score(game: Game) {
  const total = progress(game)
  const correct = total.delivered - total.errors
  const s = RULES.score
  const breakdown = [
    { label:'Доставка', value:s.delivery * total.rate },
    { label:'Качество', value:total.delivered ? s.quality * Math.max(0,1 - total.errorRate / s.maxError) : 0 },
    { label:'Бюджет', value:s.budget * clamp(game.budget / RULES.budget,0,1) },
    { label:'Мораль', value:s.morale * game.morale / 100 },
    { label:'Инциденты', value:s.incidents * (game.negatives ? game.resolved / game.negatives : 1) },
    { label:'Инфраструктура', value:s.integrity * game.integrity / 100 },
  ]
  const bonuses = [
    { label:'Все подарки доставлены правильно', value:correct === total.orders ? s.perfect : 0 },
    { label:'Точная доставка', value:total.rate >= RULES.deliveryGoal && total.errorRate < .01 ? s.precision : 0 },
    { label:'Все регионы без ошибок', value:game.regions.every(r => r.delivered === r.orders && !r.errors) ? s.regions : 0 },
    { label:'Высокий дух команды', value:game.morale > 90 ? s.spirit : 0 },
  ].filter(item => item.value)
  const points = Math.round([...breakdown,...bonuses].reduce((sum,item) => sum + item.value,0))
  const rank = RANKS.find(([level]) => points >= level)![1]
  return {...total,correct,points,rank,breakdown,bonuses,title:profile(game,points,total.rate,total.errorRate)}
}

function profile(g: Game, points: number, rate: number, errors: number) {
  if (points < 3000) return 'Разрушитель Нового года'
  if (g.overtime >= 4) return 'Король переработок'
  if (g.magicSpent >= 65) return 'Магический стратег'
  if (g.morale > 90) return 'Любимец эльфов'
  if (errors < .01 && rate >= .8) return 'Директор по качеству'
  if (g.resolved >= 10 && g.resolved >= g.negatives * .8) return 'Антикризисный управляющий'
  if (g.budget >= 78000 && rate >= .75) return 'Финансовый директор'
  if (g.lateDeliveries >= 2350) return 'Герой финального рывка'
  if (rate >= .95 || g.actions.filter(item => item.action.type === 'elves').length >= 8) return 'Мастер оптимизации'
  return 'Эффективный бюрократ'
}
