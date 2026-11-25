import { RULES } from '../../supabase/functions/_shared/config.ts'
import type { LoggedAction } from '../../supabase/functions/_shared/types.ts'

export type RankedSession = { id: string; token: string; seed: number; version: string; startedAt: number; expiresAt: number }
export type RankingEntry = {
  id: string; player_name: string; score: number; delivery_rate: number; correct_rate: number; error_rate: number;
  manager_title: string; created_at: string; place: number;
}
export type Ranking = { entries: RankingEntry[]; total: number }

const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/+$/, '')
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const rankingEnabled = Boolean(url && key)

async function request<T>(body: object, signal?: AbortSignal): Promise<T> {
  if (!rankingEnabled) throw new Error('Общий рейтинг недоступен. База данных пока не подключена.')
  let response: Response
  try {
    response = await fetch(url + '/functions/v1/operation', {
      method:'POST', headers:{'Content-Type':'application/json',apikey:key}, body:JSON.stringify(body),
      signal:signal ? AbortSignal.any([signal,AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    })
  } catch {
    throw new Error('Нет связи с рейтингом. Проверьте подключение и повторите попытку.')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error ?? 'Сервис рейтинга временно недоступен.')
  return result
}

export const openSession = (name: string) => request<RankedSession>({kind:'start',name},AbortSignal.timeout(4000))
export const sendResult = (session: RankedSession, actions: LoggedAction[]) =>
  request<{id: string}>({kind:'submit',session:session.id,token:session.token,version:session.version,actions})
export const readRanking = (search: string, best: boolean, order: string, signal: AbortSignal) =>
  request<Ranking>({kind:'list',search,best,order},signal)

type Publication = { session: RankedSession; actions: LoggedAction[] }
const pendingKey = 'op2027.publication.v1'
let fallback: Publication[] = []
function setPublications(values: Publication[]) {
  fallback = values
  try {
    if (values.length) localStorage.setItem(pendingKey,JSON.stringify(values))
    else localStorage.removeItem(pendingKey)
  } catch { /* The current session retains its result in memory. */ }
}
export function loadPublications(): Publication[] {
  let values = fallback
  try {
    const stored = JSON.parse(localStorage.getItem(pendingKey) ?? '[]')
    values = Array.isArray(stored) ? stored : [stored]
  } catch { /* Use the in-memory publication queue if browser storage is unavailable. */ }
  return values.filter(value => value?.session?.version === RULES.version && typeof value.session.id === 'string' && Number.isFinite(value.session.startedAt) &&
    Math.abs(value.session.startedAt) <= 8.64e15 && value.session.expiresAt > Date.now() && Array.isArray(value.actions))
}
export const savePublication = (value: Publication) =>
  setPublications([value,...loadPublications().filter(item=>item.session.id!==value.session.id)].slice(0,20))
export const removePublication = (id: string) => setPublications(loadPublications().filter(value=>value.session.id!==id))
