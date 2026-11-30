import {config} from './config.js';

const storage = localStorage;
const read = (key, fallback) => { try { return JSON.parse(storage.getItem(key)) ?? fallback; } catch { return fallback; } };
let session = read('wk:session',null);
let family = read('wk:family','');
let mode = family && session ? family : 'local';
let records = read('wk:data:'+mode,{});
let queue = read('wk:queue:'+mode,[]);
let channel;
let sdk;
let saving;
let reloadNumber=0;
let notify = () => {};
let status = '';
const configOk = Boolean(config.url && config.key);
export const configured = configOk;
export const me = () => session?.user ?? null;
const cleanName=name=>typeof name==='string'?name.trim().replace(/\s+/g,' '):'';
export const displayName=()=>cleanName(me()?.user_metadata?.display_name).slice(0,60);
function requiredName(name){
  const clean=cleanName(name);
  if(!clean||clean.length>60) throw Error('Gib einen Namen mit bis zu 60 Zeichen ein.');
  return clean;
}
function saveSession(value){
  session=value;
  storage.setItem('wk:session',JSON.stringify(value?{user:{id:me().id,email:me().email,user_metadata:{display_name:displayName()}}}:null));
}
export const familyId = () => family;
export const connection = () => !navigator.onLine ? 'Offline' : family ? status || 'Synchronisierung bereit' : 'Auf diesem Gerät';
const persistence = () => {
  storage.setItem('wk:data:'+mode,JSON.stringify(records));
  storage.setItem('wk:queue:'+mode,JSON.stringify(queue));
};
export const get = (kind,id) => records[kind+':'+id]?.payload;
export const all = kind => Object.values(records).filter(row=>row.kind===kind && !row.payload.deleted).map(row=>({...row.payload,id:row.id,actor:row.actor,updated_at:row.updated_at}));
export function subscribe(fn) { notify=fn; }
export function put(kind,id,payload) {
  const row = {kind,id,payload,actor:mode==='local' ? 'Auf diesem Gerät' : displayName() || me()?.email || 'Familienmitglied',updated_at:new Date().toISOString()};
  const key = kind+':'+id;
  records[key]=row;
  if(mode!=='local') queue.push({...row, household_id:mode});
  persistence();
  notify();
  void flush();
}
export const remove = (kind,id) => put(kind,id,{deleted:true});
export const uid = () => crypto.randomUUID();
async function client() {
  if (!configOk) throw Error('Supabase ist für diese Installation noch nicht eingerichtet.');
  if (!sdk) {
    const {createClient} = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');
    sdk = createClient(config.url,config.key,{auth:{storageKey:'wk:auth'}});
    sdk.auth.onAuthStateChange((event,value)=>{
      if(event==='PASSWORD_RECOVERY') recovery=true;
      if(recovery&&value) setTimeout(notify,0);
      saveSession(value);
    });
  }
  return sdk;
}
async function switchTo(id) {
  if(channel) await sdk.removeChannel(channel);
  family=id;
  storage.setItem('wk:family',JSON.stringify(family));
  mode=id || 'local';
  records=read('wk:data:'+mode,{});
  queue=read('wk:queue:'+mode,[]);
  status='';
  notify();
  if(!id) return;
  const db=await client();
  channel=db.channel('family:'+id).on('postgres_changes',{event:'*',schema:'public',table:'entries',filter:'household_id=eq.'+id},()=>void reload()).subscribe(s=>{
    status=s==='SUBSCRIBED' ? 'Live synchronisiert' : 'Verbindung wird aufgebaut';
    notify();
    if(s==='SUBSCRIBED') void reload();
  });
  await reload();
}
async function reload() {
  if(!family || !navigator.onLine) return;
  const target=family;
  const revision=++reloadNumber;
  try {
    const db=await client();
    const remote={};
    for(let start=0;;start+=500){
      const {data,error}=await db.from('entries').select().eq('household_id',target).order('kind').order('id').range(start,start+499);
      if(error) throw error;
      for(const row of data) remote[row.kind+':'+row.id]=row;
      if(data.length<500) break;
    }
    if(family!==target || revision!==reloadNumber) return;
    for(const [key,row] of Object.entries(records)) {
      if(!remote[key] || Date.parse(row.updated_at) > Date.parse(remote[key].updated_at)) remote[key]=row;
    }
    for(const row of queue) remote[row.kind+':'+row.id]=row;
    records=remote;
    persistence();
    await flush();
    notify();
  } catch { status='Synchronisierung unterbrochen'; notify(); }
}
async function flush() {
  if(saving || !family || !navigator.onLine || !queue.length) return;
  saving=true;
  const target=family;
  try {
    const db=await client();
    while(family===target && queue.length) {
      const row=queue[0];
      const {data,error}=await db.rpc('write_entry',{p_household:target,p_kind:row.kind,p_id:row.id,p_payload:row.payload,p_at:row.updated_at});
      if(error) throw error;
      if(family!==target) break;
      queue.shift();
      const key=row.kind+':'+row.id;
      if(!queue.some(item=>item.kind+':'+item.id===key)) records[key]=data;
      persistence();
    }
  } catch { status='Änderungen warten auf Synchronisierung'; }
  finally { saving=false; notify(); }
}
const authReturn = () => new URL('./', location.href).href;
const socialProviders=['google','apple'];
export async function socialLoginOptions() {
  if(!configured) return {};
  const response=await fetch(new URL('auth/v1/settings',config.url.endsWith('/')?config.url:config.url+'/'),{
    headers:{apikey:config.key},signal:AbortSignal.timeout(7500)
  });
  if(!response.ok) throw Error('Anmeldeanbieter konnten nicht geprüft werden.');
  const {external}=await response.json();
  return Object.fromEntries(socialProviders.map(provider=>[provider,external?.[provider]===true]));
}

export async function loginWithProvider(provider) {
  if(!socialProviders.includes(provider)) throw Error('Unbekannter Anmeldeanbieter.');
  const db=await client();
  const {error}=await db.auth.signInWithOAuth({provider,options:{redirectTo:authReturn()}});
  if(error) throw Error(authMessage(error));
}

export function authMessage(error) {
  const code=error?.code;
  if(code==='access_denied'||code==='user_cancelled_authorize') return 'Die Anmeldung wurde abgebrochen. Du kannst es erneut versuchen.';
  if(code==='unsupported_provider'||code==='provider_disabled') return 'Dieser Anmeldeanbieter ist für Wochenkorb noch nicht aktiviert.';
  if(code==='identity_already_exists') return 'Dieses Konto ist bereits mit einer anderen Anmeldung verbunden. Nutze deine bisherige Anmeldemethode.';
  if(code==='invalid_credentials') return 'E-Mail oder Passwort stimmt nicht. Wenn du dich gerade registriert hast, bestätige zuerst die E-Mail.';
  if(code==='email_not_confirmed') return 'Bitte bestätige zuerst deine E-Mail-Adresse.';
  if(code==='over_email_send_rate_limit'||code==='over_request_rate_limit') return 'Bitte warte eine Minute, bevor du erneut eine E-Mail anforderst.';
  if(code==='email_address_not_authorized') return 'Der E-Mail-Versand ist auf Projektmitglieder beschränkt. Für weitere Adressen muss ein Mailanbieter verbunden werden.';
  if(code==='weak_password') return 'Bitte wähle ein stärkeres Passwort mit mindestens acht Zeichen.';
  if(code==='otp_expired') return 'Der Link ist abgelaufen oder wurde bereits geöffnet. Fordere eine neue E-Mail an.';
  if(error?.name==='AuthRetryableFetchError'||error instanceof TypeError) return 'Der Anmeldedienst ist gerade nicht erreichbar. Prüfe deine Internetverbindung.';
  return error?.message||'Die Anmeldung konnte nicht abgeschlossen werden.';
}
let recovery = new URLSearchParams(location.hash.slice(1)).get('type')==='recovery';
export const recovering = () => recovery;
let authFeedback='';
export function takeAuthFeedback() {
  const message=authFeedback;
  authFeedback='';
  return message;
}
export async function login(email,password,register,name) {
  const metadata=register?{display_name:requiredName(name)}:undefined;
  const clean=email.trim().toLowerCase();
  const db=await client();
  const {data,error}=register
    ? await db.auth.signUp({email:clean,password,options:{emailRedirectTo:authReturn(),data:metadata}})
    : await db.auth.signInWithPassword({email:clean,password});
  if(error) throw Error(authMessage(error));
  saveSession(data.session);
  if(data.session) await restore();
  return Boolean(data.session);
}
export async function updateName(name){
  const display_name=requiredName(name);
  const db=await client();
  const {data,error}=await db.auth.updateUser({data:{display_name}});
  if(error) throw Error(authMessage(error));
  if(session?.user.id===data.user?.id){
    saveSession({...session,user:data.user});
    notify();
  }
}
export async function emailAction(email,kind) {
  const db=await client();
  const clean=email.trim().toLowerCase();
  const {error}=kind==='resend'
    ? await db.auth.resend({type:'signup',email:clean,options:{emailRedirectTo:authReturn()}})
    : await db.auth.resetPasswordForEmail(clean,{redirectTo:authReturn()});
  if(error) throw Error(authMessage(error));
}
export async function finishRecovery(password) {
  const db=await client();
  const {error}=await db.auth.updateUser({password});
  if(error) throw Error(authMessage(error));
  recovery=false;
}
async function restore() {
  const db=await client();
  const {data:{session:active},error:sessionError}=await db.auth.getSession();
  if(sessionError) throw sessionError;
  saveSession(active);
  if(!active) return switchTo('');
  const {data,error}=await db.from('members').select('household_id').eq('user_id',active.user.id).limit(1).maybeSingle();
  if(error) throw error;
  await switchTo(data?.household_id ?? '');
}
export async function logout(beforeSignOut) {
  if(saving || queue.length) throw Error('Synchronisiere ausstehende Änderungen vor dem Abmelden.');
  const db=await client();
  await beforeSignOut?.();
  const {error}=await db.auth.signOut({scope:'local'});
  if(error) throw error;
  session=null;
  if(family){
    storage.removeItem('wk:data:'+family);
    storage.removeItem('wk:queue:'+family);
    storage.removeItem('wk:session');
  }
  await switchTo('');
}
export async function pushRequest(action,details={}){
  const db=await client();
  const {data:{session:active},error}=await db.auth.getSession();
  if(error||!active) throw Error('Melde dich zuerst an.');
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),12000);
  try {
    const response=await fetch(new URL('functions/v1/web-push',config.url.replace(/\/?$/,'/')),{
      method:'POST',headers:{apikey:config.key,Authorization:'Bearer '+active.access_token,'Content-Type':'application/json'},
      body:JSON.stringify({action,...details}),signal:controller.signal
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data) throw Error(data?.error||'Push ist gerade nicht erreichbar.');
    return data;
  }catch(error){
    if(error.name==='AbortError'||error instanceof TypeError) throw Error('Push ist gerade nicht erreichbar. Prüfe deine Internetverbindung.');
    throw error;
  }finally{clearTimeout(timeout);}
}
export async function join(name,code) {
  const db=await client();
  const {data,error}=await db.rpc('enter_household',{p_name:name,p_code:code || null});
  if(error) throw error;
  await switchTo(data);
}
export async function invite() {
  const db=await client();
  const {data,error}=await db.rpc('invite_member',{p_household:family});
  if(error) throw error;
  return data;
}
export async function importChefkoch(link){
  if(!configured) throw Error('Der Chefkoch-Import ist für diese Installation noch nicht eingerichtet.');
  const url=new URL('functions/v1/import-chefkoch',config.url.replace(/\/?$/,'/'));
  url.searchParams.set('url',link);
  const response=await fetch(url,{headers:{apikey:config.key},signal:AbortSignal.timeout(16000)});
  const result=await response.json().catch(()=>null);
  if(!response.ok||!result?.name) throw Error(result?.message||'Das Chefkoch-Rezept konnte nicht geladen werden.');
  return result;
}

export async function marketOffers() {
  const readOffers=path=>fetch(path,{cache:'no-store'}).then(async response=>{
    const data=response.ok?await response.json():[];
    return Array.isArray(data)?data:[];
  }).catch(()=>[]);
  const [local,aldi]=await Promise.all([readOffers('./offers.json'),readOffers('./aldi.json')]);
  const published=[...local,...aldi];
  if(!configOk || !navigator.onLine) return published;
  try {
    const db=await client();
    const {data,error}=await db.from('offers').select('id,store,name,unit,size,price,start,end,region,shelfDays,source').gte('end',new Date().toISOString().slice(0,10)).limit(1000);
    return error ? published : [...new Map([...published,...data].map(row=>[row.id,row])).values()];
  } catch { return published; }
}
export function initialize() {
  if(configOk && navigator.onLine) {
    const fragment=new URLSearchParams(location.hash.slice(1));
    const query=new URLSearchParams(location.search);
    const callback=fragment.has('error')||fragment.has('error_code')?fragment:query;
    if(callback.has('error')||callback.has('error_code')) {
      authFeedback=authMessage({code:callback.get('error_code')||callback.get('error')});
      for(const key of ['error','error_code','error_description']) query.delete(key);
      const search=query.toString();
      history.replaceState(null,'',location.pathname+(search?'?'+search:''));
    }
    void restore().catch(()=>{status='Anmeldung derzeit nicht erreichbar';notify();});
  }
  window.addEventListener('online',()=>{notify(); if(configOk) void restore().catch(()=>{});});
  window.addEventListener('offline',()=>notify());
  window.addEventListener('focus',()=>{if(family) void reload();});
  setInterval(()=>{if(queue.length) void flush();},15000);
}
