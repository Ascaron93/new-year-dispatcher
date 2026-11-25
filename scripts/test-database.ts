import { PGlite } from '@electric-sql/pglite'
import { readdir, readFile } from 'node:fs/promises'

export async function createTestDatabase() {
  const db = new PGlite()
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;')
  const migrations = new URL('../supabase/migrations/',import.meta.url)
  const filenames = (await readdir(migrations)).filter(name=>name.endsWith('.sql')).sort()
  for (const filename of filenames) await db.exec(await readFile(new URL(filename,migrations),'utf8'))
  async function rpc<T>(name:string,args:Record<string,unknown>) {
    const params = Object.entries(args)
    const assignments = params.map(([key],i)=>key+' => $'+(i+1)).join(',')
    const values = params.map(([,value])=>value && typeof value==='object'?JSON.stringify(value):value)
    const result = await db.query<{value:T}>('select public.'+name+'('+assignments+') as value',values)
    return result.rows[0].value
  }
  return {db,rpc}
}
