import {readFile,writeFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {brochureImage,brochureScanKey,matchesBrochure,mergeFlyerProducts} from '../app/brochures.js';
import {selectRecognizedItems} from './prospect-ocr.mjs';

const output=process.argv[2]??'dist/brochure-ocr.json';
const source=process.env.BROCHURE_MANIFEST??'dist/brochures.json';
const revision=4;
const read=path=>readFile(path,'utf8').then(JSON.parse).catch(()=>null);
const [books,aldi,other,seed]=await Promise.all([source,'dist/aldi.json','dist/retailer-offers.json',output].map(read));
if(!Array.isArray(books)||!books.length) throw Error('Keine Prospekte für die Texterkennung');

const baseline={}, cached={};
function cache(data){
  if(![1,2,3,revision].includes(data?.revision)||!data.pages) return;
  Object.assign(baseline,data.pages);
  const pending=new Set(data.pending??[]);
  for(const [key,items] of Object.entries(data.pages)){
    const unchanged=data.revision===3&&!key.startsWith('edeka:');
    if((data.revision===revision||unchanged)&&!pending.has(key)) cached[key]=items;
  }
}
cache(seed);
if(process.env.BROCHURE_OCR_PREVIOUS_URL){
  try {
    const response=await fetch(process.env.BROCHURE_OCR_PREVIOUS_URL,{signal:AbortSignal.timeout(12000)});
    if(response.ok) cache(await response.json());
  } catch { /* Old OCR is optional. */ }
}

const index={}, pending=[];
const jobs=books.flatMap(book=>{
  const offers=[...(aldi??[]),...(other??[])].filter(row=>matchesBrochure(row,book));
  return book.pages.map(page=>({page,offers,key:brochureScanKey(book,page),matchStoreNames:book.store==='Edeka'}));
});

async function loadImage(image){
  const url=brochureImage(image);
  if(!url) throw Error('Ungültige Bildquelle');
  const reply=await fetch(url,{signal:AbortSignal.timeout(14500)});
  if(!reply.ok||!reply.headers.get('content-type')?.startsWith('image/')) throw Error('Bild HTTP '+reply.status);
  const limit=12*1024*1024;
  if(Number(reply.headers.get('content-length'))>limit) throw Error('Seitenbild zu groß');
  const bytes=Buffer.from(await reply.arrayBuffer());
  if(bytes.length>limit) throw Error('Seitenbild zu groß');
  return bytes;
}

async function imageBytes(page){
  if(page.scanImage&&page.scanImage!==page.image){
    const high=await loadImage(page.scanImage).catch(()=>null);
    if(high) return high;
  }
  return loadImage(page.image);
}

function ocr(bytes,mode){
  const args=['stdin','stdout','-l','deu+eng','--psm',String(mode),'-c','tessedit_create_tsv=1'];
  if(process.env.WK_TESSDATA) args.push('--tessdata-dir',process.env.WK_TESSDATA);
  return runWithImage('tesseract',args,bytes,25000,'utf8');
}

function runWithImage(command,args,bytes,timeout,encoding='buffer'){
  return new Promise((resolve,reject)=>{
    const child=execFile(command,args,{timeout,encoding,maxBuffer:12*1024*1024,
      env:{...process.env,OMP_THREAD_LIMIT:'1',MAGICK_THREAD_LIMIT:'1'}},(error,data)=>error?reject(error):resolve(data));
    child.stdin.on('error',()=>{});
    child.stdin.end(bytes);
  });
}

async function scanTiles(bytes,recognize,scan){
  const dimensions=await runWithImage('identify',['-ping','-format','%w %h','-'],bytes,10000,'utf8');
  const [width,height]=dimensions.trim().split(/\s+/).map(Number);
  if(!(width>0&&height>0)||width*height>30000000) throw Error('Ungültige Seitenmaße');
  const tileWidth=Math.ceil(width*.6), tileHeight=Math.ceil(height*.6);
  // Overlap keeps a label near the page centre intact in at least one crop.
  for(const top of [0,height-tileHeight]){
    for(const left of [0,width-tileWidth]){
      await scan(async()=>{
        const crop=await runWithImage('convert',[
          '-', '-crop', `${tileWidth}x${tileHeight}+${left}+${top}`, '+repage',
          '-resize','1400x1400^','-colorspace','Gray','png:-'
        ],bytes,10000);
        const area={x:left/width*100,y:top/height*100,width:tileWidth/width*100,height:tileHeight/height*100};
        await recognize(crop,11,area);
      });
    }
  }
}

let cursor=0, failed=0, scanned=0, reused=0;
const workers=Math.min(8,Math.max(1,Number(process.env.WK_OCR_WORKERS)||4));
await Promise.all(Array.from({length:workers},async()=>{
  for(let i=cursor++;i<jobs.length;i=cursor++){
    const {key,offers,page,matchStoreNames}=jobs[i];
    if(Array.isArray(cached[key])){index[key]=cached[key];reused++;continue;}
    const prior=Array.isArray(baseline[key])?baseline[key]:null;
    let items=[];
    let incomplete=false;
    const catalog=[...offers,...(page.products??[])];
    async function recognize(image,mode,area){
      const found=selectRecognizedItems(await ocr(image,mode),catalog,area,{matchStoreNames});
      items=mergeFlyerProducts(items,found);
    }
    async function scan(pass){
      try { await pass(); }
      catch { incomplete=true; }
    }
    try {
      const bytes=await imageBytes(page);
      for(const mode of [11,3]) await scan(()=>recognize(bytes,mode));
      await scan(()=>scanTiles(bytes,recognize,scan));
    } catch {
      incomplete=true;
    }
    if(!incomplete) index[key]=items;
    else if(items.length||prior) index[key]=mergeFlyerProducts(items,prior??[]);
    if(incomplete){
      pending.push(key);
      failed++;
    } else scanned++;
  }
}));
await writeFile(output,JSON.stringify({revision,pages:index,pending})+'\n');
console.log(scanned+' Seiten vollständig gescannt, '+reused+' unverändert, '+failed+' unvollständig.');
if(!Object.keys(index).length) process.exitCode=1;
