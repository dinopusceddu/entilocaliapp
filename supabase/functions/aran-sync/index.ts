import {createClient} from 'npm:@supabase/supabase-js@2.49.8';
import {load} from 'npm:cheerio@1.2.0/slim';
import {detail,list} from './source.mjs';

const origin='https://www.aranagenzia.it';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type'};
async function get(path:string) {
  const u=new URL(path,origin);
  if(u.origin!==origin) throw Error('Fonte esterna');
  const response=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(10000),headers:{'User-Agent':'EntiLocaliOrientamenti/1.0'}});
  if(!response.ok) throw Error('ARAN HTTP '+response.status);
  return response.text();
}
Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:cors});
  if(req.method!=='POST') return new Response(null,{status:405});
  const base=Deno.env.get('SUPABASE_URL')!;
  const db=createClient(base,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const reply=(data:unknown,status=200)=>Response.json(data,{headers:cors,status});
  const token=req.headers.get('x-aran-token');
  if(token) {
    const {data}=await db.rpc('aran_worker_ok',{token});
    if(data!==true) return reply({error:'Accesso negato'},403);
  } else {
    const client=createClient(base,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:req.headers.get('Authorization')||''}}});
    const {data:{user}}=await client.auth.getUser();
    if(!user || (await client.rpc('get_my_role')).data!=='ADMIN') return reply({error:'Accesso negato'},403);
    const {error}=await client.from('aran_jobs').insert({mode:'manual'});
    if(error && error.code!=='23505') return reply({error:error.message},400);
  }
  const {data,error}=await db.rpc('aran_claim');
  if(error) return reply({error:error.message},500);
  const job=data?.[0];
  if(!job) return reply({message:'Controllo già in corso'});
  const stats={new:0,changed:0,unchanged:0,failed:0,skipped:0,...job.stats};
  const save=async (patch:Record<string,unknown>)=>{
    const {error}=await db.from('aran_jobs').update({...patch,stats,updated_at:new Date().toISOString()})
      .eq('id',job.id).eq('lease',job.lease).select('id').single();
    if(error) throw Error(error.message);
  };
  let path=job.page===1?'/orientamenti-applicativi/':'/orientamenti-applicativi/page/'+job.page+'/';
  try {
    if(job.page===1) {
      const robots=await get('/robots.txt');
      if(/^Disallow:\s*\/(?:orient[^\n]*)?\s*$/im.test(robots)) throw Error('Verificare regole ARAN');
    }
    const {results,more,skipped}=list(load(await get(path)));
    const cutoff=job.mode==='history'?0:job.mode==='daily'?Date.now()-90*86400000:Date.parse('2026-04-06');
    for(const entry of results) {
      if(!entry.relevant || entry.date<cutoff) continue;
      path=entry.url;
      await new Promise(resolve=>setTimeout(resolve,750));
      const item=detail(load(await get(path)),path);
      const {data:result,error}=await db.rpc('aran_stage',{item});
      if(error) throw Error(error.message);
      stats[result]++;
      const observed=await db.from('aran_sources').upsert({aran_id:item.id,url:path,last_seen:new Date().toISOString(),
        ...(job.mode==='history'?{history_job:job.id}:{})},{onConflict:'aran_id'});
      if(observed.error) throw Error(observed.error.message);
    }
    stats.skipped+=skipped;
    const again=more && (skipped>0 || results.some((x:{date:number})=>x.date>=cutoff));
    if(again && job.page>=1500) throw Error('Limite pagine raggiunto');
    let warning=null;
    if(!again && job.mode==='history'){
      const missing=await db.rpc('aran_missing',{job:job.id});
      if(missing.error) throw Error(missing.error.message);
      if(missing.data.length) warning='Fonti non ritrovate nel controllo storico: '+missing.data.join(', ');
    }
    await save({state:again?'pending':'done',page:job.page+Number(again),attempts:0,message:warning});
    return reply({stats,continua:again});
  } catch(e) {
    const message=path+' · '+String(e);
    stats.failed++;
    await save({state:job.attempts>=3?'error':'pending',message});
    return reply({message,stats});
  }
});
