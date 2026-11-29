import { playerName, RULES } from './config.ts'
import { replay } from './replay.ts'

type Dependencies = {
  rpc: <T>(name: string,args: Record<string,unknown>) => Promise<T>;
  publicKeys: string[];
  rateSalt: string;
}

const MAX = 60000
const cors = { 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'content-type, apikey, authorization, x-client-info','Cache-Control':'no-store' }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const hex = (data:Uint8Array) => Array.from(data,n=>n.toString(16).padStart(2,'0')).join('')
const digest = async (value:string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))))
const reply = (value:object,status=200) => Response.json(value,{status,headers:cors})
const fail = (error:string,status:number) => reply({error},status)

async function readBody(req:Request) {
  if (Number(req.headers.get('content-length')) > MAX || !req.body) throw new Error('size')
  const reader = req.body.getReader()
  const decoder = new TextDecoder('utf-8',{fatal:true})
  let size = 0
  let text = ''
  try {
    while (true) {
      const item = await reader.read()
      if (item.done) break
      size += item.value.length
      if (size > MAX) {await reader.cancel();throw new Error('size')}
      text += decoder.decode(item.value,{stream:true})
    }
    return JSON.parse(text + decoder.decode()) as unknown
  } finally {reader.releaseLock()}
}

export function createHandler({rpc,publicKeys,rateSalt}:Dependencies) {
  return async (req:Request) => {
    if (req.method==='OPTIONS') return new Response(null,{status:204,headers:cors})
    if (req.method!=='POST') return fail('Используйте POST.',405)
    const key = req.headers.get('apikey')
    if (!key || !publicKeys.includes(key)) return fail('Ключ рейтинга недоступен.',401)
    let data: unknown
    try {data = await readBody(req)}
    catch (reason) {return reason instanceof Error&&reason.message==='size'?
      fail('Запрос слишком большой.',413):fail('Запрос повреждён.',400)}
    if (!data || typeof data!=='object' || Array.isArray(data)) return fail('Неверный формат запроса.',400)
    const body = data as Record<string,unknown>
    const {kind,token,session,version,orders} = body
    if (kind!=='start'&&kind!=='list'&&kind!=='submit') return fail('Неизвестная команда.',400)
    const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip') ??
      req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() ?? 'unknown'
    try {
      const bucket = (await digest(rateSalt+'|'+ip.slice(0,96))).slice(0,40)
      const allowed = await rpc<boolean>('operation_allow',{p_kind:kind,p_bucket:bucket})
      if (!allowed) return fail('Слишком много запросов. Повторите позже.',429)
      if (kind!=='submit' && version!==RULES.version) return fail('Обновите страницу до новой версии игры.',409)
      if (kind==='start') {
        const name = typeof body.name==='string'&&body.name.length<=96 ? playerName(body.name):null
        if (!name) return fail('Имя должно содержать от 2 до 24 допустимых символов.',400)
        const oneTimeToken = hex(crypto.getRandomValues(new Uint8Array(32)))
        const started = await rpc<object>('operation_start',{p_name:name,p_seed:0,
          p_token_hash:await digest(oneTimeToken),p_version:RULES.version})
        return reply({...started,token:oneTimeToken})
      }
      if (kind==='list') {
        const search = typeof body.search==='string' ? body.search.slice(0,48).normalize('NFKC').trim() : ''
        return reply(await rpc<object>('operation_happiness_list',{p_search:search,p_version:RULES.version}))
      }
      if (typeof session!=='string'||!uuid.test(session)||typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token))
        return fail('Некорректная рейтинговая сессия.',400)
      const tokenHash = await digest(token)
      const credentials = {p_session:session,p_token_hash:tokenHash}
      const entry = await rpc<{version:string;published:string|null;removed:boolean;expired:boolean}|null>('operation_happiness_lookup',credentials)
      if (!entry) return fail('Сессия не найдена или токен недействителен.',404)
      if (version!==RULES.version||entry.version!==RULES.version) return fail('Эта версия игры устарела. Обновите страницу.',409)
      if (entry.published) return reply({id:entry.published})
      if (entry.removed) return fail('Результат снят с рейтинга.',410)
      if (entry.expired) return fail('Срок действия рейтинговой сессии истёк.',410)
      let run: ReturnType<typeof replay>
      try {run = replay(orders)}
      catch (reason) {return fail(reason instanceof Error?reason.message:'Не удалось проверить журнал.',422)}
      const id = await rpc<string>('operation_happiness_submit',{
        ...credentials, p_version:version, p_happiness:run.result.happiness,
      })
      return reply({id})
    } catch {
      return fail('Общий рейтинг временно недоступен. Повторите попытку.',503)
    }
  }
}
