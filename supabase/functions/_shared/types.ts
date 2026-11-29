import type { GIFT_TYPES, PURCHASES, REGIONS } from './config.ts'

export type RegionId = typeof REGIONS[number]['id']
export type GiftType = typeof GIFT_TYPES[number]
export type Purchase = keyof typeof PURCHASES
export type GiftCounts = Record<GiftType, number>
export type RoutePlan = { target: number; gift: GiftType }
export type Plan = { workers: GiftCounts; routes: Record<RegionId, RoutePlan> }
export type TurnOrder = { purchases: Purchase[]; plan: Plan }
export type Crew = { id: number; region: RegionId | null; idle: number; flight: { gift: GiftType; remaining: number } | null }
export type TurnSummary = {
  turn: number
  produced: GiftCounts
  launched: number
  arrived: number
  returned: GiftCounts
  energyUsed: number
  income: number
  closed: RegionId[]
}
export type Game = {
  turn: number
  finished: boolean
  actions: number
  happiness: number
  elves: number
  crews: Crew[]
  crystals: number
  energy: number
  happinessByRegion: Record<RegionId, number>
  stock: GiftCounts
  progress: GiftCounts
  plan: Plan
  purchases: Purchase[]
  orders: TurnOrder[]
  summary: TurnSummary | null
  history: number[]
}
