import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {normalizeOffer} from './import-offers.mjs';
import {offerImageURL} from '../app/offer-images.js';
import {offerDiscount} from '../app/engine.js';

const nord='https://www.aldi-nord.de/angebote.html';
const sued='https://www.aldi-sued.de/angebote';
const southCategories=[
  [1588161427299187,'frischeprodukte-im-angebot'],
  [1588161427299188,'eigenmarken-im-angebot'],
  [1588161427299189,'markenprodukte-im-angebot']
].map(([id,slug])=>'https://www.aldi-sued.de/produkte/wochenangebote/'+slug+'/k/'+id);
const groceryCategory=/obst|gemüse|fleisch|fisch|milch|eier|käse|backwaren|getränk|kaffee|vegetarisch|vegan|tiefkühl|süßigkeiten|vorrat|nudeln|reis|haushaltsartikel|lebensmittel|fertiggerichte|grundnahrung|gewürz/i;
const ISO=/^\d{4}-\d{2}-\d{2}$/;
const germanDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'});
const day=date=>germanDay.format(date);
function shift(date,count) {
  const value=new Date(date+'T12:00:00Z');
  value.setUTCDate(value.getUTCDate()+count);
  return value.toISOString().slice(0,10);
}

function scriptJSON(html,id) {
  const match=html.match(new RegExp('<script\\b[^>]*\\bid="'+id+'"[^>]*>([\\s\\S]*?)</script>','i'));
  if(!match) throw Error('Strukturierte Angebotsdaten fehlen.');
  return JSON.parse(match[1]);
}

export function packSize(text='',fallback='') {
  const number='(\\d+(?:[.,]\\d+)?)';
  const weight=text.match(new RegExp('(?:(\\d+)\\s*[x×]\\s*)?'+number+'[\\s-]*(kg|ml|cl|g|l)\\b','i'));
  if(weight) {
    const unit=weight[3].toLowerCase();
    const factor={kg:1000,l:1000,cl:10,g:1,ml:1}[unit];
    const size=Math.round(Number(weight[1]??1)*Number(weight[2].replace(',','.'))*factor*1000)/1000;
    return {size,unit:['kg','g'].includes(unit)?'g':'ml'};
  }
  const pieces=text.match(/(\d+)\s*(?:er(?:\b|[- ])|stück\b|stk\b)/i);
  if(pieces) return {size:Number(pieces[1]),unit:'Stk'};
  if(/kg.preis/i.test(text)) return {size:1000,unit:'g'};
  if(fallback&&fallback!==text) return packSize(fallback);
  return {size:1,unit:'Stk'};
}

function normalized(edition,source,raw,additions={}) {
  try {
    const row=normalizeOffer('Aldi',{...raw,region:'bundesweit',id:edition+':'+raw.id},source);
    return {...row,edition,source,...additions};
  } catch { return null; }
}

export const imageURL=source=>offerImageURL('Aldi',source);
const advertisedPercent=value=>Number(typeof value==='string'?value.match(/^\s*[-−]?\s*(\d{1,3})\s*%\s*$/)?.[1]:NaN);
export function parseNord(html,source=nord) {
  const {apiData}=scriptJSON(html,'__NEXT_DATA__').props.pageProps;
  const responses=typeof apiData==='string'?JSON.parse(apiData):apiData;
  const products=responses.filter(([key])=>key==='OFFER_GET').flatMap(([,value])=>Object.values(value.res.algoliaDataMap));
  return products.flatMap(product=>{
    if(product.isRecall||!product.objectID||!product.name) return [];
    const prices=product.promotionPrices?.length?product.promotionPrices:[product.currentPrice];
    return prices.flatMap(price=>{
      if(!price) return [];
      const start=price.validFromLocalDate ?? (Number.isFinite(price.validFrom)?day(new Date(price.validFrom*1000)):null);
      const end=price.validUntilLocalDate ?? (Number.isFinite(price.validUntil)?day(new Date(price.validUntil*1000)):null);
      const image=imageURL(product.assets?.find(asset=>asset.type==='primary')?.url);
      const discount=offerDiscount(price.priceValue,price.strikePrice?.strikePriceValue,advertisedPercent(price.priceTagLabels?.promoText1));
      return normalized('Nord',source,{id:product.objectID,name:product.name,price:price.priceValue,start,end,...packSize(product.salesUnit||product.name)},{image,...discount});
    }).filter(Boolean);
  });
}

function weekRange(html,now) {
  const match=html.match(/Angebote der aktuellen Woche\.\s*\p{L}{2,3}\.,?\s*(\d{1,2})\.(\d{1,2})\.\s*(?:[–—-]|&ndash;)\s*\p{L}{2,3}\.,?\s*(\d{1,2})\.(\d{1,2})\./u);
  if(!match) return null;
  const year=Number(now.slice(0,4));
  const pad=n=>n.padStart(2,'0');
  const end=[year-1,year,year+1].map(y=>y+'-'+pad(match[4])+'-'+pad(match[3])).sort((a,b)=>Math.abs(Date.parse(a)-Date.parse(now))-Math.abs(Date.parse(b)-Date.parse(now)))[0];
  const startYear=Number(end.slice(0,4))-(Number(match[2])>Number(match[4])?1:0);
  const start=startYear+'-'+pad(match[2])+'-'+pad(match[1]);
  return {start,end};
}

export function parseSued(html,source=sued,now=day(new Date()),weekly=false) {
  const data=scriptJSON(html,'__NUXT_DATA__');
  const range=weekly?weekRange(html,now):null;
  if(weekly&&!range) throw Error('Gültigkeitszeitraum für Wochenangebote fehlt.');
  const read=index=>Number.isInteger(index)&&index>=0?data[index]:null;
  const results=[];
  for(const product of data) {
    if(!product||typeof product!=='object'||!('sku' in product)||!('onSaleDate' in product)||!('price' in product)) continue;
    const id=read(product.sku);
    const name=read(product.name);
    const price=read(product.price);
    const amount=read(price?.amountRelevant);
    const start=read(product.onSaleDate)??range?.start;
    if(!id||!name||!Number.isFinite(amount)||!ISO.test(start??'')) continue;
    const categories=read(product.categories)??[];
    if(!weekly&&!categories.some(index=>groceryCategory.test(read(read(index)?.name)??''))) continue;
    const end=range?.end??start;
    const asset=read(read(product.assets)?.[0]);
    const url=read(asset?.url);
    const image=imageURL(url?.replace('{width}','240').replace('{slug}',encodeURIComponent(read(product.urlSlugText)??name)));
    const wasPrice=read(price?.wasPriceDisplay);
    const original=typeof wasPrice==='string'?wasPrice.match(/^\s*(\d+(?:[.,]\d{2})?)\s*€\s*$/)?.[1]:undefined;
    const discount=offerDiscount(amount/100,Number(original?.replace(',','.')),advertisedPercent(read(price?.savingsDisplay)));
    const row=normalized('Süd',source,{id,name,price:amount/100,start,end,...packSize(read(product.sellingSize)??'',name)},{fromOnly:!range,image,...discount});
    if(row) results.push(row);
  }
  return results;
}

async function fetchText(url) {
  const response=await fetch(url,{signal:AbortSignal.timeout(15000)});
  if(!response.ok) throw Error('HTTP '+response.status);
  return response.text();
}

async function main() {
  const output=process.argv[2]??'dist/aldi.json';
  const now=day(new Date());
  const sources=[[nord,parseNord],[sued,parseSued],...southCategories.map(url=>[url,(html,source)=>parseSued(html,source,now,true)])];
  let previous=[];
  if(process.env.ALDI_PREVIOUS_URL) {
    try { previous=JSON.parse(await fetchText(process.env.ALDI_PREVIOUS_URL)); }
    catch { /* The first deployment has no previous snapshot. */ }
  } else {
    try { previous=JSON.parse(await readFile(output,'utf8')); }
    catch { /* The first local run has no snapshot. */ }
  }
  const settled=await Promise.allSettled(sources.map(async ([url,parse])=>{
    const offers=parse(await fetchText(url),url);
    if(!offers.length) throw Error('Keine validen Angebotsdaten');
    console.log(new URL(url).pathname+': '+offers.length+' Angebote');
    return offers;
  }));
  const successfulSources=new Set();
  const fresh=settled.flatMap((result,index)=>{
    const [source]=sources[index];
    if(result.status==='fulfilled') {
      successfulSources.add(source);
      return result.value;
    }
    console.warn('ALDI-Quelle '+new URL(source).pathname+': '+result.reason.message);
    return [];
  });
  const retained=Array.isArray(previous)?previous.filter(row=>!successfulSources.has(row.source)):[];
  const available=[...new Map([...retained,...fresh].map(row=>[row.id,row])).values()]
    .filter(row=>row.end>=now&&row.start<=shift(now,14))
    .sort((a,b)=>a.start.localeCompare(b.start)||a.name.localeCompare(b.name,'de'));
  await writeFile(output,JSON.stringify(available)+'\n');
  console.log(available.length+' gültige oder angekündigte ALDI-Angebote veröffentlicht.');
  if(!successfulSources.size) process.exitCode=1;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) await main();
