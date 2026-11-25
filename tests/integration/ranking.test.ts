import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDatabase } from '../../scripts/test-database.ts'
import { createHandler } from '../../supabase/functions/_shared/handler.ts'
import { replay } from '../../supabase/functions/_shared/replay.ts'
import { RULES } from '../../supabase/functions/_shared/config.ts'

let database:Awaited<ReturnType<typeof createTestDatabase>>
let api:ReturnType<typeof createHandler>
const origin = 'http://local.invalid/functions/v1/operation'
const key = 'local-test-key'
const call = async (body:object,apiKey=key,address='192.0.2.1') => {
  const res = await api(new Request(origin,{method:'POST',headers:{apikey:apiKey,'x-real-ip':address},
    body:JSON.stringify(body)}))
  return {status:res.status,body:await res.json()}
}
beforeAll(async()=>{database=await createTestDatabase();api=createHandler({rpc:database.rpc,publicKeys:[key],rateSalt:'verification'})})
afterAll(async()=>{await database.db.close()})

describe('Рейтинг с миграцией PostgreSQL',()=>{
  it('проверяет токен, длительность, версию и журнал, затем публикует вычисленный результат один раз',async()=>{
    const start=await call({kind:'start',name:'Полярный лис'})
    expect(start.status).toBe(200)
    expect(start.body.token).toHaveLength(64)
    const data={kind:'submit',session:start.body.id,token:start.body.token,version:RULES.version,actions:[],score:11500}
    expect((await call({...data,token:'a'.repeat(64)})).status).toBe(404)
    expect((await call(data)).status).toBe(409)
    await database.age(data.session)
    expect((await call({...data,version:'old'})).status).toBe(409)
    expect((await call({...data,actions:[{second:500,action:{type:'move',from:'eu',to:'na'}}]})).status).toBe(422)
    const [one,two]=await Promise.all([call(data),call(data)])
    expect(one.status).toBe(200)
    expect(two.body.id).toBe(one.body.id)
    const ranking=await call({kind:'list',search:'ПОЛЯРНЫЙ'})
    expect(ranking.body.total).toBe(1)
    expect(ranking.body.entries[0]).toEqual(expect.objectContaining({id:one.body.id,place:1,
      player_name:'Полярный лис',score:replay(start.body.seed,[]).result.points}))
  })
  it('группирует по имени, не публикует просроченную сессию и запрещает прямой доступ',async()=>{
    const again=await call({kind:'start',name:'ПОЛЯРНЫЙ ЛИС'})
    await database.age(again.body.id)
    await call({kind:'submit',session:again.body.id,token:again.body.token,version:RULES.version,actions:[]})
    const grouped=await call({kind:'list',best:true,order:'quality'})
    expect(grouped.body.total).toBe(2)
    expect(grouped.body.entries).toHaveLength(1)
    const expired=await call({kind:'start',name:'Старый снег'})
    await database.db.query("update public.operation_sessions set started_at=clock_timestamp()-interval '3 hours', expires_at=clock_timestamp()-interval '1 hour' where id=$1",[expired.body.id])
    expect((await call({kind:'submit',session:expired.body.id,token:expired.body.token,version:RULES.version,actions:[]})).status).toBe(410)
    await database.db.exec('set role anon')
    try {
      await expect(database.db.query('select * from public.operation_results')).rejects.toThrow(/permission denied/)
      await expect(database.db.query("select public.operation_list('',false,'score')")).rejects.toThrow(/permission denied/)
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
