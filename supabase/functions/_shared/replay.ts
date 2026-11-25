import { OPERATIONS, RULES, TOTAL_TURNS } from './config.ts'
import { act, createGame, turnNumber } from './engine.ts'
import type { Action, Location, LoggedAction, Operation, RegionId } from './types.ts'
import { score } from './scoring.ts'

const location = (value: unknown): value is Location =>
  typeof value === 'string' && ['na','sa','eu','af','as','oc','base'].includes(value)
const region = (value: unknown): value is RegionId => location(value) && value !== 'base'
const integer = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value)
const object = (value: unknown): value is Record<string,unknown> => !!value && typeof value === 'object' && !Array.isArray(value)

function parseAction(value: unknown): Action | null {
  if (!object(value)) return null
  const {type,id,from,to,choice,count} = value
  if (type === 'endTurn') return {type}
  if (type === 'resolve' && integer(id) && integer(choice) && id > 0 && choice >= 0 && choice < 4)
    return {type,id,choice}
  if (type === 'move' && location(from) && location(to)) return {type,from,to}
  if (type === 'elves' && integer(from) && integer(to) && integer(count)) return {type,from,to,count}
  if (type === 'operate' && typeof id === 'string' && Object.hasOwn(OPERATIONS,id) &&
    (value.region === undefined || region(value.region)) && (from === undefined || location(from)))
    return {type,id:id as Operation,region:value.region,from}
  return null
}

export function parseLog(value: unknown): LoggedAction[] {
  if (!Array.isArray(value) || value.length > TOTAL_TURNS * (RULES.actionsPerTurn + 1))
    throw new Error('Некорректный размер журнала ходов.')
  return value.map(entry => {
    if (!object(entry) || !integer(entry.turn) || entry.turn < 1 || entry.turn > TOTAL_TURNS)
      throw new Error('Некорректный номер хода.')
    const action = parseAction(entry.action)
    if (!action) throw new Error('Некорректное распоряжение.')
    return {turn:entry.turn,action}
  })
}

export function replay(seed: number, input: unknown) {
  const log = parseLog(input)
  const game = createGame(seed)
  for (const entry of log) {
    if (entry.turn !== turnNumber(game)) throw new Error('Нарушен порядок ходов.')
    const error = act(game,entry.action)
    if (error) throw new Error(error)
  }
  if (game.second !== RULES.duration) throw new Error('Завершите все ходы перед публикацией.')
  return {game,result:score(game)}
}
