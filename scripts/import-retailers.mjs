import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {normalizeOffer} from './import-offers.mjs';
import {packSize} from './import-aldi.mjs';
import {offerImageURL} from '../app/offer-images.js';

const lidlOverview='https://www.lidl.de/c/produkte-aus-dem-aktionsprospekt/';
const lidlStore={id:'way/254145785',regionId:'25',storeId:'1082',name:'Lidl Dinkelsbühl · Von-Raumer-Straße'};
const edekaMarkets=[
  ['023448','way/265792874'],
  ['022381','way/291589712'],
  ['021886','edeka/021886']
];
const germanDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'});
const isoGerman=value=>value?.split('.').reverse().join('-');
const entity={quot:'"',amp:'&',lt:'<',gt:'>',apos:"'",nbsp:' ',euro:'€',ouml:'ö',auml:'ä',uuml:'ü',Ouml:'Ö',Auml:'Ä',Uuml:'Ü',szlig:'ß',ndash:'–',mdash:'—'};
export function decode(value='') {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(all,key)=>{
    if(key[0]!=='#') return entity[key]??all;
    const cp=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
    return cp>0&&cp<=0x10ffff?String.fromCodePoint(cp):all;
  });
}
const clean=value=>decode(value).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const number=value=>value==null||value===''?NaN:Number(String(value).trim().replace(',','.'));
function packageFrom(label) {
  return packSize(label.replace(/\b(?:kilogramm|kilo)\b/gi,'kg').replace(/\b(?:milliliter)\b/gi,'ml').replace(/\bliter\b/gi,'l').replace(/\bgramm\b/gi,'g'));
}
function record(store,source,raw,extras={}) {
  try {
    const row=normalizeOffer(store,raw,source);
    return {...row,source,...extras};
  } catch { return null; }
}
function shortStart(whole,start,end) {
  const label=clean(whole.match(/<strong\b[^>]*>\s*ab\s+(\d{1,2}\.\d{1,2}\.)\s*<\/strong>/i)?.[1]??'');
  if(!label) return start;
  const [d,m]=label.split('.');
  for(const year of [start.slice(0,4),end.slice(0,4)]){
    const candidate=year+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0');
    if(candidate>=start&&candidate<=end) return candidate;
  }
  return start;
}
export function parseEdeka(html,source,marketId) {
  const [startText,endText]=html.match(/Gültig vom\s*<strong>\s*(\d{2}\.\d{2}\.\d{4})\s*<\/strong>\s*bis zum\s*<strong>\s*(\d{2}\.\d{2}\.\d{4})/i)?.slice(1)??[];
  const market=clean(html.match(/Marktadresse:\s*<a\b[^>]*>([\s\S]*?)<\/a>/)?.[1]??'');
  const region=market.match(/\b\d{5}\b/)?.[0];
  if(!startText||!endText||!region) throw Error('EDEKA-Markt oder Wochenzeitraum fehlt.');
  const start=isoGerman(startText), end=isoGerman(endText);
  const marketName=market.split(',').at(0);
  const rows=[];
  for(const card of html.matchAll(/<article\b[^>]*\bdata-tracking-event="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)){
    let item;
    try { const [kind,payload]=JSON.parse(decode(card[1])); if(kind!=='show_promotion') continue; item=payload; }
    catch { continue; }
    const body=card[2];
    const image=offerImageURL('Edeka',decode(body.match(/<img\b[^>]*\bsrc="([^"]+)"/i)?.[1]??''));
    if(!image) continue;
    const regular=body.match(/(?:Festpreis|Angebotspreis|Aktionspreis)\s+von\s+(\d+[.,]\d{2})\s*€/i)?.[1];
    const appPrice=/App Preis von|App-Preis von|Lidl Plus|PAYBACK Preis/i.test(body);
    const price=number(regular??item.promotion_item_price);
    const description=clean(body.match(/<p\b[^>]*class="[^"]*line-clamp-2[^"]*"[^>]*>([\s\S]*?)<\/p>/)?.[1]??'');
    const until=item.promotion_item_expiration_date?.slice(0,10);
    const validTo=until&&until>=start&&until<end?until:end;
    const row=record('Edeka',source,{id:marketId+':'+item.promotion_id,name:item.promotion_item_name,region,start:shortStart(body,start,end),end:validTo,price,...packageFrom(description||(item.promotion_item_name??''))},{image,marketId,marketName,condition:appPrice&&!regular?'App-Preis':''});
    if(row) rows.push(row);
  }
  return rows;
}
export function lidlLatest(html) {
  return html.match(/\/l\/prospekte\/(latest-leaflet-[0-9a-f-]{36})\//i)?.[1];
}
export function lidlEndpoint(identifier) {
  const url=new URL('https://endpoints.leaflets.schwarz/v4/flyer');
  url.search=new URLSearchParams({flyer_identifier:identifier,region_id:lidlStore.regionId,region_code:lidlStore.regionId,store_id:lidlStore.storeId});
  return url;
}
export function parseLidl({flyer},region) {
  if(!flyer?.products||!flyer.offerStartDate||!flyer.offerEndDate||flyer.name!=='Aktionsprospekt') throw Error('Lidl-Produktdaten fehlen.');
  if(!flyer.regions?.some(row=>row.code===lidlStore.regionId)) throw Error('Lidl-Katalog passt nicht zur Filialregion.');
  const source=new URL(flyer.flyerUrlAbsolute);
  if(source.origin!=='https://www.lidl.de') throw Error('Unerwartete Lidl-Quelle.');
  const rows=[];
  for(const [id,product] of Object.entries(flyer.products)){
    const name=clean(product.title??'');
    const image=offerImageURL('Lidl',product.image);
    if(!image) continue;
    const row=record('Lidl',source.origin+source.pathname,{id:product.productId??id,name,price:number(product.price),region,start:flyer.offerStartDate,end:flyer.offerEndDate,...packageFrom(name)},{image,sourceProductId:String(product.productId??id),marketName:lidlStore.name,marketId:lidlStore.id,condition:'Prospektviewer · Filialpreis prüfen',priceUnverified:true});
    if(row) rows.push(row);
  }
  return rows;
}
async function get(url,format='text') {
  const reply=await fetch(url,{signal:AbortSignal.timeout(16000)});
  if(!reply.ok) throw Error('HTTP '+reply.status);
  return reply[format]();
}
async function run() {
  const output=process.argv[2]??'dist/retailer-offers.json';
  const now=germanDate.format(new Date());
  const tasks=edekaMarkets.map(([code,id])=>[id,async()=>{
    const url='https://www.edeka.de/maerkte/'+code+'/angebote/';
    return parseEdeka(await get(url),url,id);
  }]);
  tasks.push([lidlStore.id,async()=>{
    const [directory,html]=await Promise.all([readFile(new URL('../app/markets.json',import.meta.url),'utf8'),get(lidlOverview)]);
    const region=JSON.parse(directory).find(row=>row[0]===lidlStore.id)?.[5];
    const id=lidlLatest(html);
    if(!region||!id) throw Error('Lidl-Filiale oder Katalogkennung fehlt');
    const active=await get(lidlEndpoint(id),'json');
    const rows=parseLidl(active,region);
    const related=active.flyer.relatedFlyers?.filter(item=>item.name==='Aktionsprospekt'&&typeof item.slug==='string').slice(0,2)??[];
    const catalogs=await Promise.allSettled(related.map(item=>get(lidlEndpoint(item.slug),'json').then(data=>parseLidl(data,region))));
    return [...rows,...catalogs.flatMap(result=>result.status==='fulfilled'?result.value:[])];
  }]);
  const snapshots=await Promise.allSettled([
    readFile(output,'utf8').then(JSON.parse),
    process.env.RETAILER_PREVIOUS_URL?get(process.env.RETAILER_PREVIOUS_URL,'json'):Promise.resolve([])
  ]);
  const previous=snapshots.flatMap(result=>result.status==='fulfilled'&&Array.isArray(result.value)?result.value:[]);
  const responses=await Promise.allSettled(tasks.map(async ([key,load])=>{
    const rows=await load();
    if(!rows.length) throw Error('Keine strukturierten Angebote gefunden');
    console.log(key+': '+rows.length+' Angebote, '+rows.filter(row=>row.image).length+' mit Foto');
    return rows;
  }));
  const succeeded=new Set();
  const fresh=responses.flatMap((response,index)=>{
    const key=tasks[index][0];
    if(response.status==='fulfilled'){succeeded.add(key);return response.value;}
    console.warn(key+': '+response.reason.message);
    return [];
  });
  const old=Array.isArray(previous)?previous.filter(row=>!succeeded.has(row.marketId??row.store)):[];
  const merged=[...new Map([...old,...fresh].map(row=>[row.id,row])).values()];
  const current=merged.filter(row=>row.end>=now).sort((a,b)=>a.start.localeCompare(b.start)||a.name.localeCompare(b.name,'de'));
  await writeFile(output,JSON.stringify(current)+'\n');
  if(!succeeded.size) process.exitCode=1;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) await run();
