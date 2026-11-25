import { IncomingMessage, ServerResponse, createServer } from 'node:http'
import { createServer as createVite } from 'vite'
import { createTestDatabase } from './test-database.ts'
import { createHandler } from '../supabase/functions/_shared/handler.ts'

const host='127.0.0.1'
const port=4175
const origin='http://'+host+':'+port
const key='browser-test-public-key'
process.env.VITE_SUPABASE_URL=origin
process.env.VITE_SUPABASE_ANON_KEY=key
const database=await createTestDatabase()
const api=createHandler({rpc:database.rpc,publicKeys:[key],rateSalt:'playwright'})
const server=createServer((req,res)=>void run(req,res))
const vite=await createVite({server:{middlewareMode:true,hmr:false,watch:null},appType:'spa'})
server.listen(port,host,()=>console.log('Test console listening at '+origin))

async function run(req:IncomingMessage,res:ServerResponse) {
  try {
    if (req.url?.startsWith('/__test/age/') && req.method==='POST') {
      await database.age(req.url.split('/').at(-1)!)
      res.writeHead(204).end()
    } else if (req.url==='/functions/v1/operation') {
      const chunks:Uint8Array[]=[]
      for await (const chunk of req) chunks.push(chunk)
      const headers=new Headers()
      for (const [name,value] of Object.entries(req.headers)) if (typeof value==='string') headers.set(name,value)
      const body=Buffer.concat(chunks)
      const response=await api(new Request(origin+req.url,{method:req.method,headers,body:body.length?body:undefined}))
      res.writeHead(response.status,Object.fromEntries(response.headers)).end(await response.text())
    } else vite.middlewares(req,res)
  } catch {res.writeHead(500).end()}
}
