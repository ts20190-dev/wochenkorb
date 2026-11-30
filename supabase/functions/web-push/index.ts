import {createClient} from 'npm:@supabase/supabase-js@2.49.4';
import webpush from 'npm:web-push@3.6.7';
import {deliver,familyNotice,pushEndpoint,subscriptionKeys,testNotice} from './delivery.mjs';

const url=Deno.env.get('SUPABASE_URL')!;
const secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const service=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
const subject=Deno.env.get('WK_PUSH_SUBJECT')||'https://ts20190-dev.github.io/wochenkorb/';
const headers={
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Cache-Control':'no-store'
};
const response=(body:unknown,status=200)=>Response.json(body,{status,headers});
let vapid:Promise<{publicKey:string;privateKey:string}>|undefined;

function vapidKeys(){
  vapid??=(async()=>{
    const {data,error}=await service.rpc('wk_push_vapid',{p_candidate:webpush.generateVAPIDKeys()});
    if(error||!data?.publicKey||!data?.privateKey) throw Error('VAPID unavailable');
    return data;
  })().catch(error=>{vapid=undefined;throw error;});
  return vapid;
}
async function finish(sent:{id:string;queued_at:string}[],expired:string[]){
  if(!sent.length&&!expired.length) return;
  const {error}=await service.rpc('wk_push_finish',{p_sent:sent,p_expired:expired});
  if(error) throw Error('Could not acknowledge Web Push delivery');
}

async function dispatch(token:string){
  if(!/^[a-f0-9]{64}$/.test(token)) return response({error:'Zugriff verweigert.'},403);
  const {data,error}=await service.rpc('wk_push_claim',{p_token:token});
  if(error?.code==='42501') return response({error:'Zugriff verweigert.'},403);
  if(error) throw Error('Could not claim Web Push jobs');
  const keys=await vapidKeys();
  if(!data?.length) return response({sent:0});
  const results=await Promise.all(data.map(async (device:{id:string;queued_at:string;endpoint:string;p256dh:string;auth_secret:string})=>({
    id:device.id,queued_at:device.queued_at,result:await deliver(webpush,device,familyNotice,keys,subject)
  })));
  const sent=results.filter(item=>item.result==='sent').map(({id,queued_at})=>({id,queued_at}));
  await finish(sent,results.filter(item=>item.result==='expired').map(item=>item.id));
  return response({sent:sent.length});
}

Deno.serve(async(request)=>{
  if(request.method==='OPTIONS') return new Response(null,{status:204,headers});
  if(request.method!=='POST') return response({error:'Nur POST verfügbar.'},405);
  try {
    const dispatchToken=request.headers.get('x-wk-push-token');
    if(dispatchToken) return await dispatch(dispatchToken);
    const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if(!token) return response({error:'Melde dich zuerst an.'},401);
    const {data:{user},error:authError}=await service.auth.getUser(token);
    if(authError||!user) return response({error:'Melde dich zuerst an.'},401);
    if(Number(request.headers.get('content-length'))>5000) return response({error:'Die Anfrage ist zu groß.'},413);
    const text=await request.text();
    if(text.length>5000) return response({error:'Die Anfrage ist zu groß.'},413);
    let params;
    try {params=JSON.parse(text);} catch {return response({error:'Ungültige Anfrage.'},400);}
    const action=params?.action;
    if(action==='config') return response({publicKey:(await vapidKeys()).publicKey});
    if(!['enable','disable','test'].includes(action)) return response({error:'Unbekannte Aktion.'},400);
    const endpoint=pushEndpoint(params?.endpoint);
    const keys=subscriptionKeys(params?.keys);
    if(!endpoint||action==='enable'&&!keys) return response({error:'Die Push-Anmeldung dieses Browsers ist ungültig.'},400);
    const {data,error}=await service.rpc('wk_push_device',{p_action:action,p_user:user.id,p_endpoint:endpoint,p_keys:keys});
    if(error?.code==='23503') return response({error:'Tritt zuerst einer Familie bei.'},409);
    if(error?.message==='device_limit') return response({error:'Für dieses Konto sind schon acht Geräte registriert.'},409);
    if(error) throw Error('Could not update Web Push device');
    if(action==='enable'&&!data.enabled) return response({error:'Dieses Gerät ist schon mit einem anderen Konto verbunden.'},409);
    if(action!=='test') return response(data);
    if(!data?.id) return response({error:'Aktiviere Push auf diesem Gerät oder warte 30 Sekunden bis zum nächsten Test.'},429);
    const result=await deliver(webpush,data,testNotice,await vapidKeys(),subject);
    if(result==='sent') return response({sent:true});
    if(result==='expired'){
      await finish([],[data.id]);
      return response({error:'Die Anmeldung für Push ist abgelaufen. Schalte Push aus und wieder ein.',expired:true},410);
    }
    return response({error:'Die Testmitteilung konnte gerade nicht gesendet werden.'},502);
  }catch {
    return response({error:'Push ist gerade nicht erreichbar.'},503);
  }
});
