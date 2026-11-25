import { OPERATIONS, RULES } from './config.ts'
import { act, createGame, tick } from './engine.ts'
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
  if (!Array.isArray(value) || value.length > 720) throw new Error('Некорректный размер журнала.')
  let previous = -1
  return value.map(entry => {
    if (!object(entry) || !integer(entry.second) || entry.second < 0 || entry.second < previous || entry.second >= RULES.duration)
      throw new Error('Некорректное время распоряжения.')
    previous = entry.second
    const action = parseAction(entry.action)
    if (!action) throw new Error('Некорректное распоряжение.')
    return {second:entry.second,action}
  })
}

export function replay(seed: number, input: unknown) {
  const log = parseLog(input)
  const game = createGame(seed)
  for (const entry of log) {
    while (game.second < entry.second) tick(game)
    if (act(game,entry.action)) throw new Error('Распоряжение недопустимо в текущем состоянии.')
  }
  while (game.second < RULES.duration) tick(game)
  return {game,result:score(game)}
}
