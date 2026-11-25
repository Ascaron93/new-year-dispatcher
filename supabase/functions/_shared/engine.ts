import { DEPARTMENTS, OPERATIONS, REGIONS, RULES, stageAt, turnsFor } from './config.ts'
import { catalog, consequences, INCIDENTS } from './events.ts'
import type { Action, Crew, Directive, Effect, Game, Incident, Location, Message, Operation, Region, RegionId } from './types.ts'

export const turnNumber = (game: Game) => Math.floor(game.second / RULES.turnMinutes) + 1

export function directiveCost(action: Directive) {
  if (action.type !== 'operate') return 1
  const operation = OPERATIONS[action.id]
  return operation && 'actions' in operation ? operation.actions : 1
}

export const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value))
export const regionName = (id: Location) => REGIONS.find(region => region.id === id)?.name ?? 'Северная база'
export const findRegion = (game: Game, id: RegionId) => game.regions.find(region => region.id === id)!
export const crewAt = (game: Game, location: Location) =>
  game.crews.filter(crew => crew.location === location && crew.busy === 'ready' && crew.condition > 0)
export const progress = (game: Game) => {
  const totals = game.regions.reduce((sum, region) => ({
    orders: sum.orders + region.orders, delivered: sum.delivered + region.delivered, errors: sum.errors + region.errors,
  }), {orders:0, delivered:0, errors:0})
  return { ...totals, rate: totals.delivered / totals.orders, errorRate: totals.delivered ? totals.errors / totals.delivered : 0 }
}

export function createGame(seed: number): Game {
  const game: Game = {
    second:0, actionPoints:RULES.actionsPerTurn, seed:seed >>> 0, rng:seed >>> 0, stock:RULES.stock, budget:RULES.budget, magic:RULES.magic,
    morale:RULES.morale, integrity:RULES.integrity, elves:[...RULES.elfAllocation],
    regions:REGIONS.map(({ id, orders }) => ({id, orders, delivered:0, errors:0, carry:0, errorCarry:0})),
    crews:[], incidents:[], modifiers:[], pending:[], log:[], actions:[], decisions:[], history:[], lastEvents:{},
    nextIncident:27 + seed % 8, nextId:1, resolved:0, missed:0, negatives:0, magicSpent:0, overtime:0, maintenance:0,
    lateDeliveries:0, cooldown:{},
  }
  for (const region of REGIONS) for (let i = 0; i < region.sleds; i++) addCrew(game, region.id)
  message(game,'Дед Мороз','Коллеги, подарки должны быть доставлены к шести утра. Центр, вы в эфире.')
  record(game)
  return game
}

function random(game: Game) {
  game.rng = (game.rng + 0x6D2B79F5) >>> 0
  let n = Math.imul(game.rng ^ game.rng >>> 15, game.rng | 1)
  n ^= n + Math.imul(n ^ n >>> 7, n | 61)
  return ((n ^ n >>> 14) >>> 0) / 4294967296
}

function addCrew(game: Game, target: Location, delay = 0) {
  game.crews.push({slot:game.crews.length + 1, location:delay ? 'base' : target, target,
    busy:delay ? 'travel' : 'ready', until:game.second + delay, fatigue:0, condition:100})
}

export function message(game: Game, sender: string, text: string, tone: Message['tone'] = 'info') {
  game.log.unshift({id:game.nextId++,second:game.second,sender,text,tone})
  if (game.log.length > 60) game.log.pop()
}

function record(game: Game) {
  game.history.push({second:game.second, delivered:progress(game).delivered, morale:game.morale, budget:game.budget})
}

function modifier(game: Game, key: 'production' | 'delivery' | 'errors', region?: RegionId) {
  return game.modifiers.reduce((sum,m) => m.key === key && (!m.region || m.region === region) ? sum + m.value : sum,0)
}

export function productionRate(game: Game) {
  const workers = Math.min(game.elves[0] / RULES.elfAllocation[0], game.elves[1] / RULES.elfAllocation[1])
  const load = game.stock > RULES.warehouse * .77 ? .85 : 1
  return RULES.production * workers * load * (.76 + game.morale * .003) * (.52 + game.integrity * .0048) *
    Math.max(0, 1 + modifier(game,'production'))
}

function crewSpeed(crew: Crew) {
  return RULES.sledRate * (1 - crew.fatigue * .0037) * (.6 + crew.condition * .004)
}

export function deliveryRate(game: Game, region: RegionId) {
  return crewAt(game,region).reduce((sum,crew) => sum + crewSpeed(crew),0) *
    Math.max(0, 1 + modifier(game,'delivery',region)) * (.83 + game.integrity * .0017)
}

export function errorRate(game: Game, region: RegionId) {
  return clamp(.011 + (15 - game.elves[2]) * .0018 + (80 - game.morale) * .00036 +
    (100 - game.integrity) * .00032 + modifier(game,'errors',region),0,.22)
}

export function forecast(game: Game, region: Region) {
  if (region.delivered === region.orders) return 1
  const inbound = game.crews.filter(crew => crew.target === region.id && crew.busy !== 'ready' && crew.condition > 0)
  const potential = inbound.reduce((sum,crew) =>
    sum + crewSpeed(crew) * Math.max(0,RULES.duration - crew.until),0)
  return clamp((region.delivered + potential + deliveryRate(game,region.id) * (RULES.duration - game.second)) /
    region.orders,0,1)
}

export function regionStatus(game: Game, region: Region) {
  if (region.delivered === region.orders) return { key:'complete', label:'Завершено' }
  const expected = forecast(game,region)
  if (game.incidents.some(item => item.region === region.id && catalog[item.template].scope === 'region' &&
    catalog[item.template].severity === 3) || expected < .65) return {key:'critical',label:'Критично'}
  if (expected < .82) return {key:'behind',label:'Отставание'}
  if (expected < RULES.deliveryGoal) return {key:'risk',label:'Риск задержки'}
  return {key:'ok',label:'По плану'}
}

export function weatherAt(game: Game, id: RegionId) {
  if (game.incidents.some(i => i.region === id && i.template === 'storm')) return 'Снежная буря'
  if (game.incidents.some(i => i.region === id && i.template === 'weather')) return 'Попутный ветер'
  return 'Стабильно'
}

function deliver(game: Game, region: Region, amount: number, rate: number) {
  const count = Math.max(0, Math.min(amount, Math.floor(game.stock), region.orders - region.delivered))
  if (!count) return
  const exact = region.errorCarry + count * rate
  const errors = Math.floor(exact + 1e-9)
  region.errorCarry = exact - errors
  region.delivered += count
  region.errors += errors
  game.stock -= count
  if (game.second >= 300) game.lateDeliveries += count
  if (region.delivered === region.orders) {
    game.morale = clamp(game.morale + 2)
    message(game,'Геоцентр',regionName(region.id) + ' завершает доставку.','good')
  }
}

function applyEffect(game: Game, effect: Effect, region?: RegionId, incident?: number, note = 'Отложенное решение') {
  game.stock = clamp(game.stock + (effect.stock ?? 0),0,RULES.warehouse)
  game.morale = clamp(game.morale + (effect.morale ?? 0))
  game.integrity = clamp(game.integrity + (effect.integrity ?? 0))
  game.magic = clamp(game.magic + (effect.magic ?? 0))
  game.budget = Math.max(0,game.budget + (effect.cash ?? 0))
  if (region && effect.orders) findRegion(game,region).orders += effect.orders
  if (effect.elves && effect.elves > 0) game.elves[4] += Math.min(145 - game.elves.reduce((a,b) => a + b,0),effect.elves)
  if (effect.elves && effect.elves < 0) {
    let remaining = -effect.elves
    for (const slot of [4,0,1,3,2]) {
      const count = Math.min(remaining,game.elves[slot])
      game.elves[slot] -= count
      remaining -= count
    }
  }
  if (effect.fatigue) for (const crew of game.crews) {
    if (!region || crew.location === region) crew.fatigue = clamp(crew.fatigue + effect.fatigue)
  }
  if (region && effect.grounded) for (const crew of crewAt(game,region).slice(0,effect.grounded)) {
    assign(crew,'rest',region,game.second + RULES.rest)
  }
  for (const mod of effect.mod ?? []) game.modifiers.push({...mod,region,incident,until:game.second + mod.seconds})
  if (effect.after && effect.delay) game.pending.push({at:game.second + effect.delay,effect:effect.after,region,note})
}

function assign(crew: Crew, busy: Crew['busy'], target: Location, until: number) {
  Object.assign(crew,{busy,target,until})
}

function targetCrew(game: Game, location: Location, kind: 'move' | 'rest' | 'repair') {
  const idle = game.crews.filter(c => c.location === location && c.busy === 'ready')
  if (kind === 'repair') return idle.filter(c => c.condition < 99).sort((a,b) => a.condition - b.condition)[0]
  if (kind === 'rest') return idle.filter(c => c.condition > 0 && c.fatigue > 2).sort((a,b) => b.fatigue - a.fatigue)[0]
  return idle.find(c => c.condition > 0)
}

function endIncident(game: Game, incident: Incident, resolved: boolean, effect: Effect, title: string) {
  const template = catalog[incident.template]
  game.incidents = game.incidents.filter(item => item !== incident)
  game.modifiers = game.modifiers.filter(m => m.incident !== incident.id)
  if (template.severity) {
    if (resolved) game.resolved++
    else game.missed++
  }
  applyEffect(game,effect,template.scope === 'region' ? incident.region : undefined,undefined,title)
  message(game,'Оперативный отдел',title + ' · ' + template.title,resolved ? 'good' : 'warn')
}

function eventWeight(game: Game, id: string) {
  const urgency = (100 - game.integrity) / 28 + Math.max(0,12 - game.elves[3]) / 5
  const tired = game.crews.reduce((sum,crew) => sum + crew.fatigue,0) / game.crews.length
  switch (id) {
    case 'strike': case 'quit': return game.morale < 72 ? 1 + (72 - game.morale) / 9 + game.overtime * .45 : .25
    case 'fire': case 'sled': case 'belt': case 'server': return .7 + urgency
    case 'fatigue': case 'rudolph': return .4 + tired / 27
    case 'magic': return .25 + game.magicSpent / 29
    case 'batch': case 'duplicates': case 'lists': return .7 + Math.max(0,15 - game.elves[2]) / 4
    case 'deficit': return game.budget < 55000 ? 1.6 : .25
    case 'vendor': return game.cooldown.contract && game.cooldown.contract > game.second ? 2.2 : .65
    case 'warehouse': return game.stock > 1550 ? 2.6 : .25
    case 'behind': return game.second > 115 && game.stock < 400 ? 2.1 : .12
    default: return 1
  }
}

export function raiseIncident(game: Game, key: string, region: RegionId) {
  const template = catalog[key]
  const firstDecision = turnsFor(game.second) * RULES.turnMinutes
  const responseTime = template.seconds + (game.morale >= 85 ? 3 : game.morale < 50 ? -3 : 0)
  const deadline = Math.min(RULES.duration,Math.max(firstDecision + RULES.turnMinutes,
    turnsFor(game.second + responseTime) * RULES.turnMinutes))
  const item = {id:game.nextId++, template:key, region, deadline, raised:game.second}
  game.incidents.push(item)
  game.lastEvents[key] = game.second
  if (template.severity) game.negatives++
  if (template.active) applyEffect(game,{...template.active,
    mod:template.active.mod?.map(mod=>({...mod,seconds:deadline-game.second})),
  },template.scope === 'region' ? region : undefined,item.id)
  message(game,'Диспетчерская',template.title + ' · ' + (template.scope === 'region' ? regionName(region) : 'Северная база'),
    template.severity === 3 ? 'critical' : template.severity ? 'warn' : 'good')
}

function spawnIncident(game: Game) {
  const stage = stageAt(game.second)
  const eligible = INCIDENTS.filter(event => (game.lastEvents[event.id] ?? -100) <= game.second - 75 &&
    !game.incidents.some(item => item.template === event.id) &&
    (event.severity !== 3 || game.second >= 61))
  const weights = eligible.map(event => eventWeight(game,event.id) *
    (event.severity === 3 && game.second >= 300 ? 1.9 : 1))
  let cursor = random(game) * weights.reduce((a,b) => a + b,0)
  const selected = eligible.find((_,i) => (cursor -= weights[i]) <= 0) ?? eligible.at(-1)
  const open = game.regions.filter(region => region.delivered < region.orders)
  const region = open[Math.floor(random(game) * open.length)]?.id ?? 'eu'
  if (selected) raiseIncident(game,selected.id,region)
  game.nextIncident = game.second + stage.delay + Math.floor(random(game) * stage.spread) -
    (game.integrity < 65 ? 2 : 0)
}

function updateCrews(game: Game) {
  for (const crew of game.crews) {
    if (crew.busy !== 'ready' && crew.until <= game.second) {
      if (crew.busy === 'rest') crew.fatigue = 0
      if (crew.busy === 'repair') crew.condition = 100
      if (crew.busy === 'travel') {
        message(game,'Транспорт','Экипаж прибыл · ' + regionName(crew.target),'good')
        crew.location = crew.target
      }
      crew.busy = 'ready'
    }
    if (crew.busy !== 'ready' || !crew.condition) continue
    if (crew.location === 'base' || findRegion(game,crew.location).delivered === findRegion(game,crew.location).orders) {
      crew.fatigue = Math.max(0,crew.fatigue - 1.8)
      continue
    }
    const load = Math.max(0,modifier(game,'delivery',crew.location))
    crew.fatigue = clamp(crew.fatigue + .18 + load * .58)
    crew.condition = clamp(crew.condition - (.043 + crew.fatigue * .0016 + load * .06) *
      clamp(1.6 - game.elves[3] * .05,.34,1.9))
    if (!crew.condition) message(game,'Транспорт','Сани требуют ремонта · ' + regionName(crew.location),'critical')
  }
}

export function tick(game: Game) {
  if (game.second >= RULES.duration) return
  game.second++
  game.modifiers = game.modifiers.filter(mod => mod.until > game.second)
  const due = game.pending.filter(item => item.at <= game.second)
  game.pending = game.pending.filter(item => item.at > game.second)
  for (const item of due) {
    applyEffect(game,item.effect,item.region)
    message(game,'Эльф-аналитик',item.note + ' · ' + consequences(item.effect),'info')
  }
  for (const item of [...game.incidents]) {
    if (item.deadline <= game.second) endIncident(game,item,false,catalog[item.template].expire,'Срок решения истёк')
  }
  updateCrews(game)
  const stage = stageAt(game.second)
  game.integrity = clamp(game.integrity - stage.wear * clamp(1.85 - game.elves[3] * .07,.2,2))
  game.morale = clamp(game.morale - .038 - game.incidents.filter(item => catalog[item.template].severity > 0).length * .023)
  game.stock = clamp(game.stock + productionRate(game),0,RULES.warehouse)
  const allocation = game.regions.map(region => {
    region.carry += deliveryRate(game,region.id)
    const intended = Math.min(Math.floor(region.carry),region.orders - region.delivered)
    region.carry %= 1
    return intended
  })
  const total = allocation.reduce((a,b) => a + b,0)
  const available = Math.min(total,Math.floor(game.stock))
  for (let shift = 0; shift < game.regions.length; shift++) {
    const index = (shift + game.second) % game.regions.length
    const region = game.regions[index]
    const requested = total ? Math.floor(allocation[index] * available / total) : 0
    deliver(game,region,requested,errorRate(game,region.id))
    allocation[index] -= requested
  }
  for (let shift = 0; shift < game.regions.length && game.stock >= 1; shift++) {
    const index = (shift + game.second) % game.regions.length
    if (!allocation[index]) continue
    const region = game.regions[index]
    deliver(game,region,1,errorRate(game,region.id))
  }
  if (game.second % RULES.sampleInterval === 0) record(game)
  if (game.second % 43 === 0) operationalMessage(game)
  if (game.second >= game.nextIncident && game.second <= RULES.duration - RULES.turnMinutes) spawnIncident(game)
  if (game.second === RULES.duration) {
    for (const item of [...game.incidents]) endIncident(game,item,false,catalog[item.template].expire,'Не решено к шести утра')
    game.history.pop()
    record(game)
    message(game,'Дед Мороз','Шесть утра. Смена завершена.','good')
  }
}

function operationalMessage(game: Game) {
  const total = progress(game)
  if (game.stock < 130) message(game,'Производство','Запас почти исчерпан. Проверьте баланс цехов.','warn')
  else if (total.errorRate > .03) message(game,'Контроль качества','Ошибки выше 3%. Усильте контроль качества.','warn')
  else if (game.budget < 30000) message(game,'Финансовый отдел','Бюджет ниже 30%. Следите за расходами.','warn')
  else if (game.integrity < 67) message(game,'Техслужба','Износ оборудования замедляет выпуск. Запланируйте обслуживание.','warn')
  else {
    const slow = game.regions.filter(region => region.delivered !== region.orders).sort((a,b) => forecast(game,a) - forecast(game,b))[0]
    if (slow) message(game,'Эльф-аналитик',regionName(slow.id) + ' · прогноз ' + Math.round(forecast(game,slow) * 100) + '%.')
  }
}

function validLocation(location: Location | undefined): location is Location {
  return location === 'base' || REGIONS.some(region => region.id === location)
}

const needsRegion: Operation[] = ['rest','replace','repair','sprint','boost','teleport','clear','airlift','reserve']

function operated(game: Game, id: Operation, region?: RegionId, from?: Location): string | null {
  const operation = OPERATIONS[id]
  if (!operation) return 'Неизвестное распоряжение.'
  if (needsRegion.includes(id) && (!region || !validLocation(region) || !REGIONS.some(item => item.id === region))) return 'Выберите регион.'
  if ((game.cooldown[id] ?? 0) > game.second) return 'Распоряжение ещё восстанавливается.'
  if (game.budget < operation.cash || game.magic < operation.magic) return 'Недостаточно ресурсов.'
  const location = region ?? 'base'
  switch (id) {
    case 'overtime':
      game.overtime++
      applyEffect(game,{morale:-7,mod:[{key:'production',value:.45,seconds:32},{key:'errors',value:.011,seconds:32}],
        delay:32,after:{fatigue:5}},undefined,undefined,operation.label)
      break
    case 'bonus': applyEffect(game,{morale:19}); break
    case 'maintenance': game.maintenance++; applyEffect(game,{integrity:22}); break
    case 'procure': applyEffect(game,{delay:9,after:{stock:520}},undefined,undefined,operation.label); break
    case 'hire':
      if (game.elves.reduce((a,b) => a + b,0) >= 145) return 'Достигнут предел штата.'
      applyEffect(game,{delay:12,after:{elves:7}},undefined,undefined,operation.label)
      break
    case 'contract':
      applyEffect(game,{mod:[{key:'production',value:.3,seconds:40},{key:'errors',value:.006,seconds:40}]})
      break
    case 'reserve':
      if (game.crews.length >= RULES.sleds + RULES.reserveSleds) return 'Резерв экипажей исчерпан.'
      addCrew(game,location,10)
      break
    case 'rest': case 'replace': case 'repair': {
      const crew = targetCrew(game,location,id === 'repair' ? 'repair' : 'rest')
      if (!crew) return 'Нет подходящего экипажа в регионе.'
      if (id === 'replace') crew.fatigue = 0
      if (id === 'rest') assign(crew,'rest',location,game.second + RULES.rest)
      if (id === 'repair') assign(crew,'repair',location,game.second + RULES.repair)
      break
    }
    case 'sprint': applyEffect(game,{mod:[{key:'delivery',value:.24,seconds:22}]},region); break
    case 'boost': applyEffect(game,{mod:[{key:'delivery',value:.65,seconds:24}]},region); break
    case 'teleport': {
      if (!validLocation(from) || from === location) return 'Выберите другую точку отправления.'
      const crew = targetCrew(game,from,'move')
      if (!crew) return 'В точке отправления нет свободных саней.'
      crew.location = location
      assign(crew,'ready',location,game.second)
      break
    }
    case 'clear': {
      const storm = game.incidents.find(item => item.region === region && item.template === 'storm')
      if (!storm) return 'В этом регионе нет активной бури.'
      endIncident(game,storm,true,{},operation.label)
      break
    }
    case 'restore': applyEffect(game,{integrity:32}); break
    case 'airlift': {
      const destination = findRegion(game,region!)
      if (game.stock < 1 || destination.delivered >= destination.orders) return 'Нет подарков для экстренной доставки.'
      deliver(game,destination,440,0)
      break
    }
  }
  charge(game,operation.cash,operation.magic)
  game.cooldown[id] = game.second + operation.cooldown
  message(game,operation.magic ? 'Магический контур' : 'Центр управления',operation.label + (region ? ' · ' + regionName(region) : ''),
    operation.magic ? 'magic' : 'info')
  if (game.decisions.length >= 24) game.decisions.shift()
  game.decisions.push(operation.label + (region ? ' · ' + regionName(region) : ''))
  return null
}

function charge(game: Game, cash = 0, magic = 0) {
  game.budget -= cash
  game.magic -= magic
  game.magicSpent += magic
}

export function act(game: Game, action: Action): string | null {
  if (game.second >= RULES.duration) return 'Операция завершена.'
  if (game.second % RULES.turnMinutes !== 0) return 'Действия доступны в начале хода.'
  const turn = turnNumber(game)
  if (action.type === 'endTurn') {
    game.actions.push({turn,action:{type:'endTurn'}})
    const end = game.second + RULES.turnMinutes
    while (game.second < end) tick(game)
    game.actionPoints = game.second < RULES.duration ? RULES.actionsPerTurn : 0
    return null
  }
  const cost = directiveCost(action)
  if (game.actionPoints < cost) return 'Не хватает действий на этом ходу.'
  switch (action.type) {
    case 'move': {
      if (!validLocation(action.from) || !validLocation(action.to) || action.from === action.to) return 'Укажите другой пункт назначения.'
      const crew = targetCrew(game,action.from,'move')
      if (!crew) return 'Нет доступных саней для перевода.'
      assign(crew,'travel',action.to,game.second + RULES.travel)
      message(game,'Транспорт',regionName(action.from) + ' → ' + regionName(action.to) + ' · ' + RULES.travel + ' мин')
      break
    }
    case 'elves': {
      const {from,to,count} = action
      if (![from,to,count].every(Number.isInteger) || from === to || from < 0 || from > 4 || to < 0 || to > 4 ||
        count < 1 || count > 25 || game.elves[from] < count) return 'Недостаточно работников или неверное распределение.'
      game.elves[from] -= count
      game.elves[to] += count
      message(game,'Отдел кадров',DEPARTMENTS[from] + ' → ' + DEPARTMENTS[to] + ' · ' + count + ' чел.')
      break
    }
    case 'operate': {
      const error = operated(game,action.id,action.region,action.from)
      if (error) return error
      break
    }
    case 'resolve': {
      const incident = game.incidents.find(item => item.id === action.id)
      if (!incident) return 'Инцидент уже закрыт.'
      const template = catalog[incident.template]
      const choice = template.choices[action.choice]
      if (!choice) return 'Решение недоступно.'
      if (game.budget < (choice.cash ?? 0) || game.magic < (choice.magic ?? 0)) return 'Недостаточно ресурсов.'
      charge(game,choice.cash,choice.magic)
      endIncident(game,incident,!choice.miss,choice.effect ?? {},choice.label)
      if (game.decisions.length >= 24) game.decisions.shift()
      game.decisions.push(template.title + ' · ' + choice.label)
      break
    }
  }
  game.actionPoints -= cost
  game.actions.push({turn,action:{...action}})
  return null
}
