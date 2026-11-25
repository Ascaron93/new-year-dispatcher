export const RULES = {
  version: '2027.2',
  duration: 360,
  turnMinutes: 15,
  actionsPerTurn: 3,
  stock: 1200,
  sleds: 24,
  reserveSleds: 5,
  reindeer: 96,
  budget: 100000,
  magic: 100,
  morale: 80,
  integrity: 100,
  production: 34,
  sledRate: 1.45,
  elfAllocation: [50, 20, 15, 12, 3],
  travel: 12,
  rest: 24,
  repair: 24,
  warehouse: 2100,
  sampleInterval: 5,
  deliveryGoal: .95,
  errorGoal: .03,
  score: { delivery: 5000, quality: 2000, budget: 750, morale: 750, incidents: 1000, integrity: 500,
    perfect: 500, precision: 300, regions: 500, spirit: 200, maxError: .1 },
} as const

export const TOTAL_TURNS = RULES.duration / RULES.turnMinutes

export function turnsFor(minutes: number) {
  return Math.ceil(Math.max(0, minutes) / RULES.turnMinutes)
}

export const STAGES = [
  { start: 0, title: 'Подготовка', delay: 24, spread: 3, wear: .032 },
  { start: 90, title: 'Основная операция', delay: 18, spread: 5, wear: .048 },
  { start: 210, title: 'Пиковая нагрузка', delay: 13, spread: 5, wear: .062 },
  { start: 300, title: 'Финальный рывок', delay: 10, spread: 4, wear: .104 },
] as const

export const REGIONS = [
  { id: 'na', name: 'Северная Америка', short: 'С. Америка', orders: 1800, sleds: 4 },
  { id: 'sa', name: 'Южная Америка', short: 'Ю. Америка', orders: 2000, sleds: 4 },
  { id: 'eu', name: 'Европа', short: 'Европа', orders: 2200, sleds: 4 },
  { id: 'af', name: 'Африка', short: 'Африка', orders: 1800, sleds: 4 },
  { id: 'as', name: 'Азия', short: 'Азия', orders: 2400, sleds: 5 },
  { id: 'oc', name: 'Океания', short: 'Океания', orders: 1800, sleds: 3 },
] as const

export const DEPARTMENTS = ['Производство', 'Упаковка', 'Контроль качества', 'Техобслуживание', 'Резерв'] as const

export const OPERATIONS = {
  overtime: { label: 'Сверхурочная смена', detail: 'Выпуск +45% на 32 мин, мораль −7 и рост ошибок', cash: 0, magic: 0, cooldown: 40, actions: 2 },
  bonus: { label: 'Премировать смену', detail: 'Мораль +19 пунктов', cash: 8500, magic: 0, cooldown: 45 },
  maintenance: { label: 'Обслужить инфраструктуру', detail: 'Инфраструктура +22 пункта', cash: 7500, magic: 0, cooldown: 35 },
  procure: { label: 'Закупить готовую партию', detail: '+520 подарков через 9 мин', cash: 7200, magic: 0, cooldown: 32 },
  hire: { label: 'Нанять эльфов', detail: '+7 работников в резерв через 12 мин', cash: 10000, magic: 0, cooldown: 50 },
  contract: { label: 'Вызвать подрядчика', detail: 'Выпуск +30% на 40 мин с небольшим ростом ошибок', cash: 10000, magic: 0, cooldown: 50, actions: 2 },
  reserve: { label: 'Активировать резервные сани', detail: 'До 5 дополнительных экипажей за игру, ввод за 10 мин', cash: 7400, magic: 0, cooldown: 16, actions: 2 },
  rest: { label: 'Дать оленям отдых', detail: 'Через 24 мин экипаж вернётся без усталости', cash: 0, magic: 0, cooldown: 0 },
  replace: { label: 'Заменить оленей', detail: 'Усталость экипажа сбрасывается сразу', cash: 2500, magic: 0, cooldown: 15 },
  repair: { label: 'Отправить сани на ремонт', detail: 'Ремонт изношенных саней за 24 мин', cash: 1800, magic: 0, cooldown: 0 },
  sprint: { label: 'Форсировать экипажи', detail: 'Доставка +24% на 22 мин, растёт усталость оленей', cash: 2100, magic: 0, cooldown: 30 },
  boost: { label: 'Ускорить доставку', detail: 'Доставка в регионе +65% на 24 мин', cash: 0, magic: 15, cooldown: 27, actions: 2 },
  teleport: { label: 'Мгновенный перевод', detail: 'Один экипаж прибудет немедленно', cash: 0, magic: 10, cooldown: 12, actions: 2 },
  clear: { label: 'Рассеять бурю', detail: 'Мгновенно снимает погодный инцидент', cash: 0, magic: 25, cooldown: 22 },
  restore: { label: 'Восстановить оборудование', detail: 'Инфраструктура +32 пункта', cash: 0, magic: 20, cooldown: 35, actions: 2 },
  airlift: { label: 'Экстренная доставка', detail: 'Доставить до 440 подарков из текущего запаса', cash: 0, magic: 30, cooldown: 35, actions: 2 },
} as const

export const RANKS = [
  [10000, 'Легенда Северного полюса'], [9000, 'Новый год спасён'], [7500, 'Операция выполнена'],
  [5000, 'Новый год с задержками'], [3000, 'Операционный кризис'], [0, 'Новый год под угрозой'],
] as const

export function stageAt(second: number) {
  return STAGES[second >= 300 ? 3 : second >= 210 ? 2 : second >= 90 ? 1 : 0]
}

export function gameTime(second: number) {
  const minutes = (18 * 60 + second) % 1440
  return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, '0')).join(':')
}

export function playerName(value: string) {
  const name = value.normalize('NFKC').trim().replace(/ +/g, ' ')
  const length = [...name].length
  return length >= 2 && length <= 24 && /^[\p{L}\p{M}\p{N} _.-]+$/u.test(name) ? name : null
}
