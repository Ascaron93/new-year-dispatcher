import { createHandler } from '../_shared/handler.ts'

function keys(name:string) {
  try {return Object.values(JSON.parse(Deno.env.get(name) ?? '{}')).filter((value):value is string=>typeof value==='string')}
  catch {return []}
}

const url = Deno.env.get('SUPABASE_URL')!
const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || keys('SUPABASE_SECRET_KEYS')[0] || Deno.env.get('SUPABASE_SECRET_KEY')
if (!url || !secret) throw new Error('Supabase project credentials are missing.')

const publicKeys = [...keys('SUPABASE_PUBLISHABLE_KEYS'),Deno.env.get('SUPABASE_PUBLISHABLE_KEY'),Deno.env.get('SUPABASE_ANON_KEY')]
  .filter((key):key is string=>Boolean(key))
const headers:Record<string,string> = {'Content-Type':'application/json',apikey:secret}
if (secret.startsWith('eyJ')) headers.Authorization = 'Bearer ' + secret

Deno.serve(createHandler({
  publicKeys,
  rateSalt: Deno.env.get('OPERATION_RATE_SALT') || secret,
  async rpc<T>(name:string,args:Record<string,unknown>) {
    const response = await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(args),signal:AbortSignal.timeout(8000)})
    if (!response.ok) throw new Error('Database request failed.')
    return await response.json() as T
  },
}))
