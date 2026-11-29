import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const retailers=['Aldi','Lidl','Edeka'];
const date=value=> typeof value==='string' && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
export function normalizeOffer(store,offer,source) {
  const {name,unit,size,price,start,end,region,shelfDays=null}=offer;
  if(!retailers.includes(store)||typeof name!=='string'||!name.trim()||name.length>180||!['g','ml','Stk'].includes(unit)||typeof size!=='number'||!Number.isFinite(size)||size<=0||typeof price!=='number'||!Number.isFinite(price)||price<0||!date(start)||!date(end)||end<start||typeof region!=='string'||!region.trim()||(shelfDays!==null&&(!Number.isInteger(shelfDays)||shelfDays<1))) {
    throw Error('Ungültiges Angebot für '+store);
  }
  const id=createHash('sha256').update(JSON.stringify([store,region.trim(),offer.id??[name.trim(),unit,size],start])).digest('hex');
  return {id,store,name:name.trim(),unit,size,price,start,end,region:region.trim(),shelfDays,source:new URL(source).origin};
}
async function run() {
  const feeds=retailers.map(store=>[store,process.env[store.toUpperCase()+'_FEED_URL']]).filter(([,url])=>url);
  if(!feeds.length) { console.log('Keine strukturierten Angebotsquellen konfiguriert.'); return; }
  const base=process.env.SUPABASE_URL;
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!base||!key) throw Error('Supabase-Importzugang fehlt.');
  if(new URL(base).protocol!=='https:') throw Error('Supabase-URL muss HTTPS verwenden.');
  const results=await Promise.allSettled(feeds.map(async ([store,endpoint])=>{
    if(new URL(endpoint).protocol!=='https:') throw Error(store+': Feed muss HTTPS verwenden.');
    const token=process.env[store.toUpperCase()+'_FEED_TOKEN'];
    const response=await fetch(endpoint,{headers:token?{Authorization:'Bearer '+token}:{},signal:AbortSignal.timeout(20000)});
    if(!response.ok) throw Error(store+': Feed HTTP '+response.status);
    const payload=await response.json();
    const raw=Array.isArray(payload)?payload:payload.offers;
    if(!Array.isArray(raw)) throw Error(store+': Erwartet werden strukturierte Angebote.');
    const rows=[...new Map(raw.map(r=>{const row=normalizeOffer(store,r,endpoint);return [row.id,row];})).values()];
    for(let i=0;i<rows.length;i+=200) {
      const result=await fetch(new URL('/rest/v1/offers?on_conflict=id',base),{
        method:'POST',headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+key}),'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},
        body:JSON.stringify(rows.slice(i,i+200)),signal:AbortSignal.timeout(20000)
      });
      if(!result.ok) throw Error(store+': Supabase HTTP '+result.status);
    }
    console.log(store+': '+rows.length+' Angebote importiert.');
  }));
  results.forEach((r,i)=>{if(r.status==='rejected'){console.error(feeds[i][0]+': Import fehlgeschlagen');process.exitCode=1;}});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) await run();
