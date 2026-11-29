import { afterAll, beforeAll, expect, it } from 'vitest'
import { createTestDatabase } from '../../scripts/test-database.ts'
import { createHandler } from '../../supabase/functions/_shared/handler.ts'
import { RULES } from '../../supabase/functions/_shared/config.ts'
import { createGame, endTurn } from '../../supabase/functions/_shared/engine.ts'
import { quickEurope, simulate } from '../../scripts/balance.ts'

const origin='http://local.invalid/functions/v1/operation'
const key='local-test-key'
let database: Awaited<ReturnType<typeof createTestDatabase>>
let api: ReturnType<typeof createHandler>
beforeAll(async()=>{
  database=await createTestDatabase()
  api=createHandler({rpc:database.rpc,publicKeys:[key],rateSalt:'verification'})
})
afterAll(async()=>database.db.close())

async function call(body:object,apiKey=key,address='192.0.2.1') {
  const response=await api(new Request(origin,{method:'POST',headers:{apikey:apiKey,'x-real-ip':address},
    body:JSON.stringify({version:RULES.version,...body})}))
  return {status:response.status,body:await response.json()}
}

function orders(region?:'eu'|'af', oneTrip=false) {
  const game=createGame()
  if(region) game.plan.routes[region].target=1
  game.plan.workers={quality:0,basic:8}
  while(!game.finished) {
    if(oneTrip && game.turn===2 && region) game.plan.routes[region].target=0
    endTurn(game)
  }
  return game.orders
}

it('проверяет 24 хода, вычисляет результат на сервере и повторно возвращает тот же ID',async()=>{
  const {body:session}=await call({kind:'start',name:'Полярный лис'})
  const rounds=orders('eu')
  const submit={kind:'submit',session:session.id,token:session.token,orders:rounds,happiness:1620}
  expect((await call({...submit,token:'a'.repeat(64)})).status).toBe(404)
  expect((await call({...submit,orders:rounds.slice(1)})).status).toBe(422)
  expect((await call({...submit,version:'2027.2'})).status).toBe(409)
  const invalid=structuredClone(rounds)
  invalid[0].purchases.push('crystal','sled')
  expect((await call({...submit,orders:invalid})).status).toBe(422)
  const [a,b]=await Promise.all([call(submit),call(submit)])
  expect(a.status).toBe(200)
  expect(b.body.id).toBe(a.body.id)
  const ranking=await call({kind:'list',search:'ПОЛЯРНЫЙ'})
  expect(ranking.body.entries[0]).toMatchObject({id:a.body.id,happiness:270,place:1})
})

it('даёт делённое место, сохраняет место при поиске и изолирует итоги прежней версии',async()=>{
  const same=await call({kind:'start',name:'Снежный лис'})
  const lower=await call({kind:'start',name:'Ледяной лис'})
  expect((await call({kind:'submit',session:same.body.id,token:same.body.token,orders:orders('af')})).status).toBe(200)
  expect((await call({kind:'submit',session:lower.body.id,token:lower.body.token,orders:orders('eu',true)})).status).toBe(200)
  const old=await database.rpc<{id:string}>('operation_start',{p_name:'Старый рейтинг',p_seed:0,p_version:'2027.2',p_token_hash:'a'.repeat(64)})
  await database.rpc('operation_submit',{p_session:old.id,p_token_hash:'a'.repeat(64),p_version:'2027.2',
    p_result:{score:11500,rate:1,correct:1,errorRate:0,resolved:0,budget:0,morale:0,integrity:0,title:'Легенда'}})
  const previous=await database.rpc<{id:string}>('operation_start',{
    p_name:'Прежний баланс',p_seed:0,p_version:'2027.3',p_token_hash:'b'.repeat(64),
  })
  await database.rpc('operation_happiness_submit',{
    p_session:previous.id,p_token_hash:'b'.repeat(64),p_version:'2027.3',p_happiness:1620,
  })
  const list=await call({kind:'list'})
  expect(list.body.total).toBe(3)
  expect(list.body.entries.map((row:{place:number;happiness:number})=>[row.place,row.happiness])).toEqual([[1,270],[1,270],[3,21]])
  expect((await call({kind:'list',search:'ледяной'})).body.entries[0].place).toBe(3)
  expect((await call({kind:'list',version:'2027.2'})).status).toBe(409)
})

it('отклоняет просроченную сессию и закрывает прямой доступ к новой таблице',async()=>{
  const start=await call({kind:'start',name:'Прошлый снег'})
  await database.db.query("update public.operation_sessions set started_at=clock_timestamp()-interval '3 hours',expires_at=clock_timestamp()-interval '1 hour' where id=$1",[start.body.id])
  expect((await call({kind:'submit',session:start.body.id,token:start.body.token,orders:orders()})).status).toBe(410)
  await database.db.exec('set role anon')
  try {
    await expect(database.db.query('select * from public.operation_happiness_results')).rejects.toThrow(/permission denied/)
    await expect(database.db.query("select public.operation_happiness_list('',$1)",[RULES.version])).rejects.toThrow(/permission denied/)
  } finally {
    await database.db.exec('reset role')
  }
})

it('проверяет ключ, имя, размер и лимит запросов',async()=>{
  expect((await call({kind:'start',name:'<script>'})).status).toBe(400)
  expect((await call({kind:'list'},'invalid-key')).status).toBe(401)
  expect((await call({kind:'list',test:'x'.repeat(61000)})).status).toBe(413)
  for(let index=0;index<16;index++) expect((await call({kind:'start',name:'Лимит'},key,'192.0.2.8')).status).toBe(200)
  expect((await call({kind:'start',name:'Лимит'},key,'192.0.2.8')).status).toBe(429)
  const offline=createHandler({rpc:async()=>{throw new Error('offline')},publicKeys:[key],rateSalt:'offline'})
  const response=await offline(new Request(origin,{method:'POST',headers:{apikey:key},body:JSON.stringify({kind:'list',version:RULES.version})}))
  expect(response.status).toBe(503)
})

it('публикует победу на 18-м ходу и отклоняет журналы до или после победы',async()=>{
  const {body:session}=await call({kind:'start',name:'Северная звезда'})
  const {game}=simulate(quickEurope)
  expect(game.orders).toHaveLength(18)
  const submit={kind:'submit',session:session.id,token:session.token}
  expect((await call({...submit,orders:game.orders.slice(0,-1)})).status).toBe(422)
  expect((await call({...submit,orders:[...game.orders,game.orders.at(-1)]})).status).toBe(422)
  const published=await call({...submit,orders:game.orders})
  expect(published.status).toBe(200)
  const ranking=await call({kind:'list',search:'Северная звезда'})
  expect(ranking.body.entries[0]).toMatchObject({id:published.body.id,happiness:1620,place:1})
})
