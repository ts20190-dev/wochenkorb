import {chefkochRecipeURL,parseChefkochRecipe} from './recipe.mjs';

const origins=(Deno.env.get('CHEFKOCH_ORIGINS')??'https://ts20190-dev.github.io').split(',').map(value=>value.trim());
const keys=new Set([
  Deno.env.get('SUPABASE_ANON_KEY'),
  ...Object.values(JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')??'{}'))
].filter(Boolean));
const maxBytes=2*1024*1024;
const cache=new Map<string,{recipe:unknown;until:number}>();
const lifetime=30*60*1000;

async function readHtml(response:Response){
  if(Number(response.headers.get('content-length'))>maxBytes||!response.body) throw Error('Seitenformat');
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let html='',bytes=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done) return html+decoder.decode();
    bytes+=value.byteLength;
    if(bytes>maxBytes){await reader.cancel();throw Error('Seitenformat');}
    html+=decoder.decode(value,{stream:true});
  }
}

Deno.serve(async request=>{
  const origin=request.headers.get('origin')??'';
  if(!origins.includes(origin)) return new Response(null,{status:403});
  const headers={
    'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'apikey',
    'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Max-Age':'600',
    'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin'
  };
  const send=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
  const error=(message:string,status:number)=>send({message},status);
  if(request.method==='OPTIONS') return new Response(null,{status:204,headers});
  if(request.method!=='GET') return error('Diese Methode wird nicht unterstützt.',405);
  if(!keys.has(request.headers.get('apikey'))) return error('Diese Installation kann den Import nicht nutzen.',401);
  const input=chefkochRecipeURL(new URL(request.url).searchParams.get('url'));
  if(!input) return error('Füge einen vollständigen Chefkoch-Rezeptlink ein.',400);
  const cached=cache.get(input);
  if(cached&&cached.until>Date.now()) return send(cached.recipe);
  try{
    const signal=AbortSignal.timeout(10000);
    let target=input;
    for(let redirects=0;redirects<=2;redirects++){
      const reply=await fetch(target,{headers:{Accept:'text/html','Accept-Language':'de-DE,de;q=0.9'},redirect:'manual',signal});
      if(reply.status>=300&&reply.status<400&&reply.headers.has('location')){
        const next=chefkochRecipeURL(new URL(reply.headers.get('location')!,target).href);
        if(!next||next.split('/')[4]!==input.split('/')[4]) break;
        target=next;
        continue;
      }
      if(reply.status===404) return error('Das Rezept wurde bei Chefkoch nicht gefunden.',404);
      if(!reply.ok||!reply.headers.get('content-type')?.includes('text/html')) break;
      const recipe=parseChefkochRecipe(await readHtml(reply),target);
      if(!recipe) return error('Chefkoch stellt für diesen Link gerade keine lesbaren Rezeptdaten bereit.',422);
      if(cache.size>=80) cache.delete(cache.keys().next().value!);
      cache.set(input,{recipe,until:Date.now()+lifetime});
      return send(recipe);
    }
  }catch { /* Return the same clear message for upstream network and format errors. */ }
  return error('Das Rezept konnte gerade nicht von Chefkoch geladen werden. Versuche es später erneut.',502);
});
