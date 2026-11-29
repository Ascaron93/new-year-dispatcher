export const RULES = {
  version: '2027.5', turns: 24, actionsPerTurn: 3, regionMax: 270, totalMax: 1620,
  startingHappiness: 75, startingElvesPerType: 4, progressPerBatch: 8,
} as const

export const TOTAL_TURNS = RULES.turns
export const GIFT_TYPES = ['quality', 'basic'] as const
export const GIFTS = {
  quality: { label: 'Дорогие', perBatch: 30 },
  basic: { label: 'Дешевые', perBatch: 100 },
} as const

export const PURCHASES = {
  elf: { label: 'Нанять эльфа', price: 10 },
  sled: { label: 'Купить упряжку', price: 25 },
  crystal: { label: 'Купить кристалл', price: 40 },
} as const

// This order also determines which route receives a free sled first.
export const REGIONS = [
  { id: 'eu', name: 'Европа', short: 'Европа', turns: 1, basic: 21, quality: 21 },
  { id: 'as', name: 'Азия', short: 'Азия', turns: 2, basic: 39, quality: 30 },
  { id: 'na', name: 'Северная Америка', short: 'С. Америка', turns: 2, basic: 26, quality: 34 },
  { id: 'sa', name: 'Южная Америка', short: 'Ю. Америка', turns: 3, basic: 39, quality: 39 },
  { id: 'af', name: 'Африка', short: 'Африка', turns: 3, basic: 77, quality: 59 },
  { id: 'oc', name: 'Океания', short: 'Океания', turns: 3, basic: 34, quality: 46 },
] as const

export function gameTime(minutes: number) {
  return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, '0')).join(':')
}

export function playerName(value: string) {
  const name = value.normalize('NFKC').trim().replace(/ +/g, ' ')
  const length = [...name].length
  return length >= 2 && length <= 24 && /^[\p{L}\p{M}\p{N} _.-]+$/u.test(name) ? name : null
}
