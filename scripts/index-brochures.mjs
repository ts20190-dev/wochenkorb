import {readFile,writeFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {brochureImage,brochureScanKey,matchesBrochure,mergeFlyerProducts} from '../app/brochures.js';
import {selectRecognizedItems} from './prospect-ocr.mjs';

const output=process.argv[2]??'dist/brochure-ocr.json';
const source=process.env.BROCHURE_MANIFEST??'dist/brochures.json';
const revision=2;
const read=path=>readFile(path,'utf8').then(JSON.parse).catch(()=>null);
const [books,aldi,other,seed]=await Promise.all([source,'dist/aldi.json','dist/retailer-offers.json',output].map(read));
if(!Array.isArray(books)||!books.length) throw Error('Keine Prospekte für die Texterkennung');

const baseline={}, cached={};
function cache(data){
  if(![1,revision].includes(data?.revision)||!data.pages) return;
  Object.assign(baseline,data.pages);
  if(data.revision!==revision) return;
  const pending=new Set(data.pending??[]);
  for(const [key,items] of Object.entries(data.pages)) if(!pending.has(key)) cached[key]=items;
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
  return book.pages.map(page=>({page,offers,key:brochureScanKey(book,page)}));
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
  return new Promise((resolve,reject)=>{
    const child=execFile('tesseract',args,{timeout:25000,maxBuffer:4*1024*1024,env:{...process.env,OMP_THREAD_LIMIT:'1'}},(error,data)=>error?reject(error):resolve(data));
    child.stdin.on('error',()=>{});
    child.stdin.end(bytes);
  });
}
let cursor=0, failed=0, scanned=0, reused=0, extraPass=0, extraHits=0;
const workers=Math.min(8,Math.max(1,Number(process.env.WK_OCR_WORKERS)||4));
await Promise.all(Array.from({length:workers},async()=>{
  for(let i=cursor++;i<jobs.length;i=cursor++){
    const {key,offers,page}=jobs[i];
    if(Array.isArray(cached[key])){index[key]=cached[key];reused++;continue;}
    const prior=Array.isArray(baseline[key])?baseline[key]:null;
    const retailerCount=(page.products?.length??0)+(page.hotspots?.length??0);
    let primary=prior, bytes;
    try {
      if(!primary){
        bytes=await imageBytes(page);
        primary=selectRecognizedItems(await ocr(bytes,11),offers);
        scanned++;
      }
      if(primary.length+retailerCount<7){
        bytes??=await imageBytes(page);
        // Automatic layout segmentation recovers grouped titles that sparse text mode can split.
        const alternative=selectRecognizedItems(await ocr(bytes,3),offers);
        const merged=mergeFlyerProducts(primary,alternative);
        extraPass++;
        extraHits+=merged.length-primary.length;
        primary=merged;
      }
      index[key]=primary;
    } catch {
      if(primary) index[key]=primary;
      pending.push(key);
      failed++;
    }
  }
}));
await writeFile(output,JSON.stringify({revision,pages:index,pending})+'\n');
console.log(scanned+' Seiten neu erkannt, '+reused+' unverändert, '+failed+' Fehler. Zweiter Lauf: '+extraPass+' Seiten, '+extraHits+' zusätzliche Markierungen.');
if(!Object.keys(index).length) process.exitCode=1;
