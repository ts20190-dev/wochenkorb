import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {brochureImage,brochureSource,matchesBrochure} from '../app/brochures.js';
import {normalize} from '../app/engine.js';
import {lidlLatest,parseLidl,lidlEndpoint} from './import-retailers.mjs';

const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());
const nordIndex='https://www.aldi-nord.de/prospekte/aldi-aktuell.html';
const suedIndex='https://www.aldi-sued.de/prospekte';
const lidlIndex='https://www.lidl.de/c/produkte-aus-dem-aktionsprospekt/';
const lidlMarket='way/254145785';
const edekaMarkets=[
  ['8003104','way/265792874','EDEKA Ammon'],
  ['6281101','way/291589712','E center Ammon'],
  ['KF_NF_WEST_MUELLER','edeka/021886','EDEKA Müller']
];
async function get(url,type='text') {
  const response=await fetch(url,{signal:AbortSignal.timeout(14000)});
  if(!response.ok) throw Error('HTTP '+response.status);
  return response[type]();
}
const dateShift=(day,amount)=>new Date(Date.parse(day)+amount*86400000).toISOString().slice(0,10);
function page(image,number,extras={}) {
  const url=brochureImage(image);
  return url&&Number.isInteger(number)&&number>0?{image:url,number,...extras}:null;
}
function hotspot(link,offerId) {
  const {left,top,width,height}=link;
  if(!offerId||![left,top,width,height].every(Number.isFinite)) return null;
  const x=left+width/2,y=top+height/2;
  return x>=0&&x<=100&&y>=0&&y<=100?{x,y,width,height,offerId}:null;
}
export function parseLidlBook(data,region) {
  const flyer=data.flyer;
  const ids=new Map(parseLidl(data,region).map(row=>[row.sourceProductId,row.id]));
  const pages=flyer.pages.map(item=>{
    const hotspots=(item.links??[]).map(link=>{
      const code=String(flyer.products[link.id]?.productId??link.productDetails?.productId??link.id);
      return hotspot(link,ids.get(code));
    }).filter(Boolean);
    return page(item.image,item.number,{width:item.width,height:item.height,scanImage:brochureImage(item.zoom),hotspots});
  }).filter(Boolean);
  return {id:'lidl:'+flyer.id,store:'Lidl',marketId:lidlMarket,region,title:'Lidl Dinkelsbühl',start:flyer.offerStartDate,end:flyer.offerEndDate,source:brochureSource(flyer.flyerUrlAbsolute),pages};
}
export function parseNordBook(html) {
  const match=html.match(/<script\b[^>]*\bid="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
  if(!match) throw Error('ALDI Nord Prospekt fehlt');
  const {apiData}=JSON.parse(match[1]).props.pageProps;
  const [,entry]=(typeof apiData==='string'?JSON.parse(apiData):apiData).find(([key])=>key==='LEAFLET_IPAPER_STRUCTURE_GET')??[];
  if(!entry) throw Error('Keine Seitenliste für ALDI Nord');
  return {id:'aldi-nord',store:'Aldi',edition:'Nord',title:'ALDI Nord · Aktueller Prospekt',source:brochureSource(entry.req.url),pages:entry.res.map(row=>page(row.url,Number(row.pageNumber))).filter(Boolean)};
}
function closestDate(dateText,now) {
  const [date,month]=dateText.split('.');
  const current=Number(now.slice(0,4));
  return [current-1,current,current+1].map(y=>y+'-'+month.padStart(2,'0')+'-'+date.padStart(2,'0')).sort((a,b)=>Math.abs(Date.parse(a)-Date.parse(now))-Math.abs(Date.parse(b)-Date.parse(now)))[0];
}
export function parseSuedBook(spreads,source,now=today) {
  const rows=spreads.flatMap(spread=>spread.pages);
  const dates=rows[0]?.text?.match(/Gültig\s+(?:von|ab)\s+\p{L}{2,3}\.,?\s*(\d{1,2}\.\d{1,2}\.)\s*[–—-]\s*\p{L}{2,3}\.,?\s*(\d{1,2}\.\d{1,2}\.)/u);
  const start=dates?closestDate(dates[1],now):'';
  const end=dates?closestDate(dates[2],start):'';
  const pages=rows.map(row=>{
    const file=row.images?.at1600??row.images?.at1200;
    if(!file) return null;
    return page(new URL(file,source).href,row.number,{scanImage:row.images.at2400?brochureImage(new URL(row.images.at2400,source).href):'',text:row.text?.replace(/\s+/g,' ').slice(0,5000)??''});
  }).filter(Boolean);
  return {id:'aldi-sued:'+new URL(source).pathname,store:'Aldi',edition:'Süd',title:'ALDI Süd · Wochenprospekt',source:brochureSource(source),start,end,pages};
}
async function edekaPageExists(base,number) {
  const response=await fetch(base+'blaetterkatalog/normal/bk_'+number+'.jpg',{method:'HEAD',signal:AbortSignal.timeout(9000)});
  if(response.ok) return response.headers.get('content-type')?.startsWith('image/')??false;
  if([403,404].includes(response.status)) return false;
  throw Error('EDEKA-Seiten HTTP '+response.status);
}
async function loadEdeka(id,marketId,title,region) {
  const base='https://blaetterkatalog.edeka.de/NORDBAYERN/'+id+'/';
  if(!await edekaPageExists(base,1)) throw Error('EDEKA-Prospekt nicht erreichbar');
  const cover=await fetch(base+'blaetterkatalog/large/bk_1.jpg',{method:'HEAD',signal:AbortSignal.timeout(9000)}).catch(()=>null);
  const revision=cover?.ok?(cover.headers.get('etag')||cover.headers.get('last-modified')||''):'';
  let left=1,right=160;
  while(left<right){
    const middle=Math.ceil((left+right)/2);
    if(await edekaPageExists(base,middle)) left=middle;
    else right=middle-1;
  }
  const pages=Array.from({length:left},(_,i)=>page(base+'blaetterkatalog/normal/bk_'+(i+1)+'.jpg',i+1,{scanImage:base+'blaetterkatalog/large/bk_'+(i+1)+'.jpg'}));
  return [{id:'edeka:'+id,store:'Edeka',marketId,region,title,revision,source:base+'index.html',pages}];
}

async function run() {
  const out=process.argv[2]??'dist/brochures.json';
  const directory=JSON.parse(await readFile(new URL('../app/markets.json',import.meta.url),'utf8'));
  const aldiOffers=await readFile(new URL('../dist/aldi.json',import.meta.url),'utf8').then(JSON.parse).catch(()=>[]);
  const localRegion=directory.find(row=>row[0]===lidlMarket)?.[5];
  const tasks=[
    ['Lidl',async()=>{
      const id=lidlLatest(await get(lidlIndex));
      if(!id||!localRegion) throw Error('Lidl-Prospektquelle fehlt');
      const current=await get(lidlEndpoint(id),'json');
      const more=current.flyer.relatedFlyers?.find(item=>item.name==='Aktionsprospekt'&&item.slug);
      const next=more?await get(lidlEndpoint(more.slug),'json').then(data=>parseLidlBook(data,localRegion)).catch(()=>null):null;
      return [parseLidlBook(current,localRegion),next].filter(Boolean);
    }],
    ['Nord',async()=>[parseNordBook(await get(nordIndex))]],
    ['Süd',async()=>{
      const html=await get(suedIndex);
      const sources=[...new Set([...html.matchAll(/https:\/\/prospekt\.aldi-sued\.de\/kw\d{1,2}-\d{2}-[a-z-]+/gi)].map(match=>match[0]))].slice(0,2);
      const books=await Promise.allSettled(sources.map(async source=>parseSuedBook(await get(source+'/spreads.json','json'),source)));
      return books.flatMap(result=>result.status==='fulfilled'?[result.value]:[]);
    }],
    ...edekaMarkets.map(([id,marketId,title])=>[marketId,()=>loadEdeka(id,marketId,title,localRegion)])
  ];
  const old=await Promise.allSettled([
    readFile(out,'utf8').then(JSON.parse),
    process.env.BROCHURES_PREVIOUS_URL?get(process.env.BROCHURES_PREVIOUS_URL,'json'):Promise.resolve([])
  ]);
  const previous=old.flatMap(result=>result.status==='fulfilled'&&Array.isArray(result.value)?result.value:[]);
  const results=await Promise.allSettled(tasks.map(async ([key,load])=>{
    const books=(await load()).filter(book=>book.pages.length&&book.source);
    if(!books.length) throw Error('Keine Prospektseiten');
    console.log(key+': '+books.map(book=>book.pages.length).join(', ')+' Seiten');
    return books.map(book=>{
      const candidates=aldiOffers.filter(offer=>matchesBrochure(offer,book));
      const pages=book.pages.map(({text,...p})=>{
        if(!text) return p;
        const words=' '+normalize(text)+' ';
        const relatedIds=candidates.filter(offer=>{
          const label=normalize(offer.name).replace(/ \d+(?: \d+)? (?:g|kg|ml|l)$/,'');
          return label.length>=5&&words.includes(' '+label+' ');
        }).map(offer=>offer.id);
        return {...p,relatedIds};
      });
      return {...book,pages,updated:today};
    });
  }));
  const successful=new Set();
  const fresh=results.flatMap((result,i)=>{
    if(result.status==='fulfilled'){successful.add(tasks[i][0]);return result.value;}
    console.warn(tasks[i][0]+': '+result.reason.message);
    return [];
  });
  const retained=previous.filter(book=>!successful.has(book.edition??(book.store==='Lidl'?'Lidl':book.marketId)));
  const merged=[...new Map([...retained,...fresh].map(book=>[book.id,book])).values()]
    .filter(book=>(book.end||dateShift(book.updated,7))>=today);
  await writeFile(out,JSON.stringify(merged)+'\n');
  if(!successful.size) process.exitCode=1;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) await run();
