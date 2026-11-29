import { GIFT_TYPES, PURCHASES, REGIONS, RULES } from './config.ts'
import type { Crew, Game, GiftCounts, Plan, Purchase, RegionId, TurnSummary } from './types.ts'

export function byRegion<T>(value: (region: typeof REGIONS[number]) => T): Record<RegionId, T> {
  return Object.fromEntries(REGIONS.map(region => [region.id, value(region)])) as Record<RegionId, T>
}

const emptyGifts = (): GiftCounts => ({ quality: 0, basic: 0 })
const newCrew = (id: number): Crew => ({ id, region: null, idle: 0, flight: null })
export const regionConfig = byRegion(region => region)

export function createGame(): Game {
  const workers = { quality: RULES.startingElvesPerType, basic: RULES.startingElvesPerType }
  return {
    turn: 1, finished: false, actions: RULES.actionsPerTurn, happiness: RULES.startingHappiness,
    elves: workers.quality + workers.basic, crews: [newCrew(1)], crystals: 1, energy: 1,
    happinessByRegion: byRegion(() => 0), stock: emptyGifts(), progress: emptyGifts(),
    plan: { workers, routes: byRegion(region => ({ target: 0, gift: region.quality > region.basic ? 'quality' : 'basic' })) },
    purchases: [], orders: [], summary: null, history: [0],
  }
}

export function purchaseError(game: Game, purchase: Purchase): string | null {
  if (game.finished) return 'Смена завершена.'
  if (!game.actions) return 'Закончились действия.'
  if (game.happiness < PURCHASES[purchase].price) return 'Не хватает счастья.'
  if (purchase === 'sled' && game.crews.length >= game.energy) {
    return game.crystals > game.energy ? 'Новые кристаллы зарядятся после хода.' : 'Нужен ещё один заряженный кристалл.'
  }
  return null
}

export function buy(game: Game, purchase: Purchase): string | null {
  const error = purchaseError(game, purchase)
  if (error) return error
  game.actions--
  game.happiness -= PURCHASES[purchase].price
  game.purchases.push(purchase)
  if (purchase === 'crystal') game.crystals++
  if (purchase === 'sled') game.crews.push(newCrew(game.crews.length + 1))
  if (purchase === 'elf') {
    game.elves++
    game.plan.workers.quality++
  }
  return null
}

const count = (n: number) => Number.isSafeInteger(n) && n >= 0

export function setPlan(game: Game, plan: Plan): string | null {
  if (game.finished) return 'Смена завершена.'
  const { workers, routes } = plan
  if (!GIFT_TYPES.every(type => count(workers[type])) || workers.quality + workers.basic !== game.elves) {
    return 'Распределите всех эльфов между двумя производствами.'
  }
  let targets = 0
  for (const { id } of REGIONS) {
    const route = routes[id]
    if (!route || !count(route.target) || !GIFT_TYPES.includes(route.gift) || (route.target && isClosed(game, id))) {
      return 'Проверьте назначения маршрутов.'
    }
    targets += route.target
  }
  if (targets > game.crews.length) return 'Целевых назначений больше, чем упряжек.'
  game.plan = { workers: { ...workers }, routes: byRegion(({ id }) => ({ ...routes[id] })) }
  return null
}

export const isClosed = (game: Game, id: RegionId) => game.happinessByRegion[id] === RULES.regionMax
export const totalHappiness = (game: Game) => REGIONS.reduce((sum, { id }) => sum + game.happinessByRegion[id], 0)

function assignRoutes(game: Game, eligible: (crew: Crew) => boolean) {
  const actual = byRegion(({ id }) => game.crews.filter(crew => crew.region === id).length)
  for (const crew of game.crews) {
    const id = crew.region
    if (id && eligible(crew) && actual[id] > game.plan.routes[id].target) {
      actual[id]--
      crew.region = null
    }
  }
  const free = game.crews.filter(crew => !crew.region && eligible(crew)).values()
  for (const { id } of REGIONS) {
    while (actual[id] < game.plan.routes[id].target) {
      const crew = free.next().value
      if (!crew) return
      crew.region = id
      actual[id]++
    }
  }
}

function dispatch(game: Game, summary: TurnSummary) {
  for (const gift of GIFT_TYPES) {
    const candidates = game.crews.flatMap(crew => {
      const id = crew.region
      if (!id || crew.flight || isClosed(game, id) || game.plan.routes[id].gift !== gift) return []
      return [{ crew, route: regionConfig[id] }]
    })
    candidates.sort((a, b) => b.crew.idle - a.crew.idle || b.route[gift] * a.route.turns - a.route[gift] * b.route.turns)
    for (const { crew, route } of candidates) {
      if (game.stock[gift] === 0) {
        crew.idle++
      } else {
        game.stock[gift]--
        crew.idle = 0
        crew.flight = { gift, remaining: route.turns }
        summary.launched++
      }
    }
  }
}

export function endTurn(game: Game): string | null {
  if (game.finished) return 'Смена завершена.'
  game.orders.push({
    purchases: [...game.purchases],
    plan: { workers: { ...game.plan.workers }, routes: byRegion(({ id }) => ({ ...game.plan.routes[id] })) },
  })
  const summary: TurnSummary = {
    turn: game.turn, produced: emptyGifts(), launched: 0, arrived: 0, returned: emptyGifts(),
    energyUsed: 0, income: 0, closed: [],
  }

  assignRoutes(game, crew => !crew.flight)
  for (const gift of GIFT_TYPES) {
    const progress = game.progress[gift] + game.plan.workers[gift]
    summary.produced[gift] = Math.floor(progress / RULES.progressPerBatch)
    game.progress[gift] = progress % RULES.progressPerBatch
    game.stock[gift] += summary.produced[gift]
  }
  dispatch(game, summary)

  const arrivals: Crew[] = []
  const income = byRegion(() => 0)
  for (const crew of game.crews) {
    if (!crew.flight || !crew.region) continue
    crew.flight.remaining--
    game.energy--
    summary.energyUsed++
    if (crew.flight.remaining === 0) {
      arrivals.push(crew)
      income[crew.region] += regionConfig[crew.region][crew.flight.gift]
    }
  }

  for (const { id } of REGIONS) {
    if (!income[id]) continue
    summary.income += income[id]
    game.happinessByRegion[id] = Math.min(RULES.regionMax, game.happinessByRegion[id] + income[id])
    if (isClosed(game, id)) {
      summary.closed.push(id)
      game.plan.routes[id].target = 0
    }
  }
  game.happiness += summary.income
  summary.arrived = arrivals.length

  const returning = new Set(arrivals.filter(crew => crew.region && !isClosed(game, crew.region)))
  for (const crew of arrivals) crew.flight = null
  for (const crew of game.crews) {
    if (!crew.region || !isClosed(game, crew.region)) continue
    if (crew.flight) {
      summary.returned[crew.flight.gift]++
      game.stock[crew.flight.gift]++
    }
    crew.region = null
    crew.flight = null
  }
  assignRoutes(game, crew => returning.has(crew))

  game.energy = game.crystals
  game.summary = summary
  const happiness = totalHappiness(game)
  game.history.push(happiness)
  game.purchases = []
  game.finished = happiness === RULES.totalMax || game.turn === RULES.turns
  game.actions = game.finished ? 0 : RULES.actionsPerTurn
  if (!game.finished) game.turn++
  return null
}
