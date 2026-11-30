import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {brochureImage,brochureSource,matchesBrochure} from '../app/brochures.js';
import {offerImageURL} from '../app/offer-images.js';
import {normalize,offerDiscount} from '../app/engine.js';
import {packSize} from './import-aldi.mjs';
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
  if(!offerId||![left,top,width,height].every(Number.isFinite)||width<=0||height<=0) return null;
  const x=left+width/2,y=top+height/2;
  return x>=0&&x<=100&&y>=0&&y<=100?{x,y,width,height,offerId}:null;
}
const title=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,100):'';
const lidlSpellings={
  Aepfel:'Äpfel',Erdnuesse:'Erdnüsse',Walnuesse:'Walnüsse',Haehnchen:'Hähnchen',Moevenpick:'Mövenpick',
  Olivenoel:'Olivenöl',loeslich:'löslich',Nuesse:'Nüsse',Fruechte:'Früchte',Nussoel:'Nussöl',
  Kaese:'Käse',Bergbauernkaese:'Bergbauernkäse',Frischkaese:'Frischkäse',Weisskaese:'Weißkäse',
  Schmelzkaesescheiben:'Schmelzkäsescheiben',Kaesespezialitaeten:'Käsespezialitäten',Gefuellte:'Gefüllte'
};
function lidlRecipeProduct(link){
  if(link.displayType!=='recipe'||typeof link.url!=='string') return null;
  let url;
  try {url=new URL(link.url);} catch {return null;}
  if(url.origin!=='https://rezepte.lidl.de') return null;
  if(!(url.pathname==='/alle-rezepte'&&url.searchParams.get('q'))&&!/^\/zutaten\/[a-z-]+$/.test(url.pathname)) return null;
  const marker=hotspot(link,'recipe');
  const name=title((url.searchParams.get('utm_content')??'').split('_').map(word=>lidlSpellings[word]??word).join(' '));
  if(!marker||!name||!/[\p{L}]{3}/u.test(name)) return null;
  const {x,y,width,height}=marker;
  return {name,x,y,width,height};
}

function publisherPrice(value){
  if(typeof value!=='string'||!/^\d+(?:[.,]\d{1,2})?$/.test(value.trim())) return null;
  const amount=Number(value.replace(',','.'));
  return Number.isFinite(amount)&&amount>0?amount:null;
}

export function parseSuedProducts(entries,bookStart,bookEnd){
  if(!Array.isArray(entries)) throw Error('Ungültige ALDI-Produktdaten');
  const result=[];
  for(const entry of entries){
    if(entry.type!=='product'||!entry.clickable||!Array.isArray(entry.products)) continue;
    const {left,top,width,height}=entry.position??{};
    if(![left,top,width,height].every(Number.isFinite)||left<0||top<0||width<=0||height<=0||left+width>1.005||top+height>1.005) continue;
    const products=entry.products.filter(product=>title(product.title)&&!product.removedFromFeed&&publisherPrice(product.price)!=null);
    products.forEach((product,i)=>{
      const match=typeof product.customLabel1==='string'&&product.customLabel1.match(/^\s*(\d{1,2}\.\d{1,2}\.)\s*$/);
      const date=match&&bookStart?closestDate(match[1],bookStart):'';
      const availableFrom=date>=bookStart&&(!bookEnd||date<=bookEnd)?date:'';
      const image=offerImageURL('Aldi',product.photoSharingUrl);
      // When a promotion is present, `price` is the crossed-out reference price.
      const regular=publisherPrice(product.price);
      const discounted=publisherPrice(product.discountedPrice);
      const price=product.discountedPrice==null||product.discountedPrice===''?regular:discounted!=null&&discounted<=regular?discounted:null;
      const discount=offerDiscount(price,regular);
      const packLabel=product.customLabel2||product.description||'';
      const {size,unit}=packSize(packLabel);
      const pack=!/bzw\.|\boder\b|\d\s*[–—]\s*\d/i.test(packLabel)&&/\b\d+[\s-]*(?:kg|g|ml|cl|l|er|stück|stk)\b/i.test(packLabel)?{quantity:size,unit}:{};
      const condition=/\bapp[\s-]*preis\b|\bmit (?:der )?aldi.{0,10}\bapp\b/i.test([product.customLabel12,product.description].join(' '))?'App-Preis':'';
      result.push({name:title(product.title),x:(left+width*(i+.5)/products.length)*100,y:(top+height/2)*100,
        width:width/products.length*100,height:height*100,...pack,...(price!=null?{price,priceSource:'retailer'}:{}),...discount,
        ...(condition?{condition}:{}),...(image?{image}:{}),...(availableFrom?{availableFrom}:{})});
    });
  }
  return result;
}

export function parseLidlBook(data,region) {
  const flyer=data.flyer;
  const ids=new Map(parseLidl(data,region).map(row=>[row.sourceProductId,row.id]));
  const pages=flyer.pages.map(item=>{
    const hotspots=(item.links??[]).map(link=>{
      const code=String(flyer.products[link.id]?.productId??link.productDetails?.productId??link.id);
      return hotspot(link,ids.get(code));
    }).filter(Boolean);
    return page(item.image,item.number,{width:item.width,height:item.height,scanImage:brochureImage(item.zoom),hotspots,products:(item.links??[]).map(lidlRecipeProduct).filter(Boolean)});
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
async function loadSuedBook(source){
  const book=parseSuedBook(await get(source+'/spreads.json','json'),source);
  for(let i=0;i<book.pages.length;i+=6){
    await Promise.all(book.pages.slice(i,i+6).map(async page=>{
      try {
        const rows=await get(source+'/page/'+page.number+'/hotspots_data.json','json');
        page.products=parseSuedProducts(rows,book.start,book.end);
      } catch { /* Keep the page and let the published metadata or OCR cover it. */ }
    }));
  }
  console.log(book.title+' '+book.start+': '+book.pages.reduce((sum,page)=>sum+(page.products?.length??0),0)+' verlinkte Artikel');
  return book;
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
      const books=await Promise.allSettled(sources.map(loadSuedBook));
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
      const oldPages=previous.filter(item=>item.id===book.id).flatMap(item=>item.pages);
      const oldPageProducts=new Map(oldPages.filter(page=>Array.isArray(page.products)).map(page=>[page.image,page.products]));
      const supplementalProducts=new Map(oldPages.filter(page=>page.supplementalProducts).map(page=>[page.image,page.supplementalProducts]));
      const candidates=aldiOffers.filter(offer=>matchesBrochure(offer,book));
      const pages=book.pages.map(({text,...p})=>{
        if(!p.products&&oldPageProducts.has(p.image)) p.products=oldPageProducts.get(p.image);
        if(supplementalProducts.has(p.image)) p.supplementalProducts=supplementalProducts.get(p.image);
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
  const supplementalByImage=new Map(previous.flatMap(book=>book.pages).filter(page=>page.supplementalProducts)
    .map(page=>[page.image,page.supplementalProducts]));
  for(const book of retained) for(const page of book.pages){
    if(supplementalByImage.has(page.image)) page.supplementalProducts=supplementalByImage.get(page.image);
  }
  const merged=[...new Map([...retained,...fresh].map(book=>[book.id,book])).values()]
    .filter(book=>(book.end||dateShift(book.updated,7))>=today);
  await writeFile(out,JSON.stringify(merged)+'\n');
  if(!successful.size) process.exitCode=1;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) await run();
