import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDatabase } from '../../scripts/test-database.ts'
import { createHandler } from '../../supabase/functions/_shared/handler.ts'
import { replay } from '../../supabase/functions/_shared/replay.ts'
import { RULES, TOTAL_TURNS } from '../../supabase/functions/_shared/config.ts'

let database:Awaited<ReturnType<typeof createTestDatabase>>
let api:ReturnType<typeof createHandler>
const origin = 'http://local.invalid/functions/v1/operation'
const key = 'local-test-key'
const emptyTurns = Array.from({length:TOTAL_TURNS},(_,index)=>({turn:index+1,action:{type:'endTurn'}}))
const call = async (body:object,apiKey=key,address='192.0.2.1') => {
  const res = await api(new Request(origin,{method:'POST',headers:{apikey:apiKey,'x-real-ip':address},
    body:JSON.stringify(body)}))
  return {status:res.status,body:await res.json()}
}
beforeAll(async()=>{database=await createTestDatabase();api=createHandler({rpc:database.rpc,publicKeys:[key],rateSalt:'verification'})})
afterAll(async()=>{await database.db.close()})

describe('Рейтинг с миграцией PostgreSQL',()=>{
  it('публикует завершённую операцию сразу и отклоняет недопустимые журналы',async()=>{
    const start=await call({kind:'start',name:'Полярный лис'})
    expect(start.status).toBe(200)
    expect(start.body.token).toHaveLength(64)
    const data={kind:'submit',session:start.body.id,token:start.body.token,version:RULES.version,actions:emptyTurns,score:11500}
    expect((await call({...data,token:'a'.repeat(64)})).status).toBe(404)
    expect((await call({...data,actions:emptyTurns.slice(0,-1)})).status).toBe(422)
    expect((await call({...data,version:'old'})).status).toBe(409)
    expect((await call({...data,actions:[{turn:25,action:{type:'endTurn'}}]})).status).toBe(422)
    const overspent = ['boost','reserve'].map(id=>({turn:1,action:{type:'operate',id,region:'eu'}}))
    expect((await call({...data,actions:[...overspent,...emptyTurns]})).status).toBe(422)
    const [one,two]=await Promise.all([call(data),call(data)])
    expect(one.status).toBe(200)
    expect(two.body.id).toBe(one.body.id)
    const ranking=await call({kind:'list',search:'ПОЛЯРНЫЙ'})
    expect(ranking.body.total).toBe(1)
    expect(ranking.body.entries[0]).toEqual(expect.objectContaining({id:one.body.id,place:1,
      player_name:'Полярный лис',score:replay(start.body.seed,emptyTurns).result.points}))
  })
  it('группирует по имени, не публикует просроченную сессию и запрещает прямой доступ',async()=>{
    const again=await call({kind:'start',name:'ПОЛЯРНЫЙ ЛИС'})
    const published = await call({kind:'submit',session:again.body.id,token:again.body.token,version:RULES.version,actions:emptyTurns})
    expect(published.status).toBe(200)
    const old = await database.rpc<{id:string}>('operation_start',{p_name:'Старый рейтинг',p_seed:5,p_token_hash:'a'.repeat(64),p_version:'2027.1'})
    await database.db.query("update public.operation_sessions set started_at=clock_timestamp()-interval '7 minutes' where id=$1",[old.id])
    await database.rpc('operation_submit',{p_session:old.id,p_token_hash:'a'.repeat(64),p_version:'2027.1',
      p_result:{score:11500,rate:1,correct:1,errorRate:0,resolved:0,budget:0,morale:0,integrity:0,title:'Легенда'}})
    const grouped=await call({kind:'list',best:true,order:'quality'})
    expect(grouped.body.total).toBe(2)
    expect(grouped.body.entries).toHaveLength(1)
    const expired=await call({kind:'start',name:'Старый снег'})
    await database.db.query("update public.operation_sessions set started_at=clock_timestamp()-interval '3 hours', expires_at=clock_timestamp()-interval '1 hour' where id=$1",[expired.body.id])
    expect((await call({kind:'submit',session:expired.body.id,token:expired.body.token,version:RULES.version,actions:emptyTurns})).status).toBe(410)
    await database.db.exec('set role anon')
    try {
      await expect(database.db.query('select * from public.operation_results')).rejects.toThrow(/permission denied/)
      await expect(database.db.query("select public.operation_list('',false,'score')")).rejects.toThrow(/permission denied/)
      await expect(database.db.query("select public.operation_list('',false,'score','2027.2')")).rejects.toThrow(/permission denied/)
    } finally {await database.db.exec('reset role')}
  })
  it('ограничивает объём и частоту запросов, валидирует ключ и сообщает о сбое БД',async()=>{
    expect((await call({kind:'start',name:'<script>'})).status).toBe(400)
    expect((await call({kind:'list'},'invalid-key')).status).toBe(401)
    expect((await call({kind:'list',test:'x'.repeat(61000)})).status).toBe(413)
    for(let i=0;i<16;i++) expect((await call({kind:'start',name:'Лимит'},key,'192.0.2.8')).status).toBe(200)
    expect((await call({kind:'start',name:'Лимит'},key,'192.0.2.8')).status).toBe(429)
    const offline=createHandler({rpc:async()=>{throw new Error('offline')},publicKeys:[key],rateSalt:'offline'})
    const response=await offline(new Request(origin,{method:'POST',headers:{apikey:key},body:JSON.stringify({kind:'list'})}))
    expect(response.status).toBe(503)
  })
})
