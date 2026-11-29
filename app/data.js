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
  const row = {kind,id,payload,actor:mode==='local' ? 'Auf diesem Gerät' : me()?.email || 'Familienmitglied',updated_at:new Date().toISOString()};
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
    sdk.auth.onAuthStateChange((_event,value)=>{
      session=value;
      storage.setItem('wk:session',JSON.stringify(value ? {user:{id:value.user.id,email:value.user.email}} : null));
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
export async function login(email,password,register) {
  const db=await client();
  const {data,error}=register ? await db.auth.signUp({email,password}) : await db.auth.signInWithPassword({email,password});
  if(error) throw error;
  session=data.session;
  if(session) await restore();
  return Boolean(session);
}
async function restore() {
  const db=await client();
  const {data:{session:active}}=await db.auth.getSession();
  session=active;
  if(!active) return switchTo('');
  const {data,error}=await db.from('members').select('household_id').eq('user_id',active.user.id).limit(1).maybeSingle();
  if(error) throw error;
  await switchTo(data?.household_id ?? '');
}
export async function logout() {
  if(saving || queue.length) throw Error('Synchronisiere ausstehende Änderungen vor dem Abmelden.');
  const db=await client();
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
  if(configOk && navigator.onLine) void restore().catch(()=>{status='Anmeldung derzeit nicht erreichbar';notify();});
  window.addEventListener('online',()=>{notify(); if(configOk) void restore().catch(()=>{});});
  window.addEventListener('offline',()=>notify());
  window.addEventListener('focus',()=>{if(family) void reload();});
  setInterval(()=>{if(queue.length) void flush();},15000);
}
