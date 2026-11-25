import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'

export async function createTestDatabase() {
  const db = new PGlite()
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;')
  await db.exec(await readFile(new URL('../supabase/migrations/20261125010000_operation.sql',import.meta.url),'utf8'))
  async function rpc<T>(name:string,args:Record<string,unknown>) {
    const params = Object.entries(args)
    const assignments = params.map(([key],i)=>key+' => $'+(i+1)).join(',')
    const values = params.map(([,value])=>value && typeof value==='object'?JSON.stringify(value):value)
    const result = await db.query<{value:T}>('select public.'+name+'('+assignments+') as value',values)
    return result.rows[0].value
  }
  async function age(id:string,seconds=362) {
    await db.query("update public.operation_sessions set started_at = clock_timestamp() - ($2::integer * interval '1 second') where id = $1",[id,seconds])
  }
  return {db,rpc,age}
}
