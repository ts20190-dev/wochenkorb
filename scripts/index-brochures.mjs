import {readFile,writeFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {brochureImage,brochureScanKey,matchesBrochure} from '../app/brochures.js';
import {selectRecognizedItems} from './prospect-ocr.mjs';

const output=process.argv[2]??'dist/brochure-ocr.json';
const source=process.env.BROCHURE_MANIFEST??'dist/brochures.json';
const revision=1;
const read=path=>readFile(path,'utf8').then(JSON.parse).catch(()=>null);
const [books,aldi,other,seed]=await Promise.all([source,'dist/aldi.json','dist/retailer-offers.json',output].map(read));
if(!Array.isArray(books)||!books.length) throw Error('Keine Prospekte für die Texterkennung');
let cached={...(seed?.revision===revision?seed.pages:{})};
if(process.env.BROCHURE_OCR_PREVIOUS_URL){
  try {
    const response=await fetch(process.env.BROCHURE_OCR_PREVIOUS_URL,{signal:AbortSignal.timeout(12000)});
    if(response.ok){
      const previous=await response.json();
      if(previous.revision===revision) cached={...cached,...previous.pages};
    }
  } catch { /* Old OCR is optional. */ }
}
const index={};
const jobs=books.flatMap(book=>{
  const offers=[...(aldi??[]),...(other??[])].filter(row=>matchesBrochure(row,book));
  return book.pages.map(page=>({page,offers,key:brochureScanKey(book,page)}));
});

async function ocr(image){
  const url=brochureImage(image);
  if(!url) throw Error('Ungültige Bildquelle');
  const reply=await fetch(url,{signal:AbortSignal.timeout(14500)});
  if(!reply.ok||!reply.headers.get('content-type')?.startsWith('image/')) throw Error('Bild HTTP '+reply.status);
  const length=Number(reply.headers.get('content-length'));
  if(length>12*1024*1024) throw Error('Seitenbild zu groß');
  const bytes=Buffer.from(await reply.arrayBuffer());
  if(bytes.length>12*1024*1024) throw Error('Seitenbild zu groß');
  const args=['stdin','stdout','-l','deu+eng','--psm','11','-c','tessedit_create_tsv=1'];
  if(process.env.WK_TESSDATA) args.push('--tessdata-dir',process.env.WK_TESSDATA);
  return new Promise((resolve,reject)=>{
    const child=execFile('tesseract',args,{timeout:25000,maxBuffer:4*1024*1024,env:{...process.env,OMP_THREAD_LIMIT:'1'}},(error,data)=>error?reject(error):resolve(data));
    child.stdin.on('error',()=>{});
    child.stdin.end(bytes);
  });
}
let cursor=0, failed=0, scanned=0, reused=0;
const workers=Math.min(8,Math.max(1,Number(process.env.WK_OCR_WORKERS)||4));
await Promise.all(Array.from({length:workers},async()=>{
  for(let i=cursor++;i<jobs.length;i=cursor++){
    const {key,offers,page}=jobs[i];
    if(Array.isArray(cached[key])){index[key]=cached[key];reused++;continue;}
    try {
      let text;
      if(page.scanImage&&page.scanImage!==page.image) text=await ocr(page.scanImage).catch(()=>null);
      text??=await ocr(page.image);
      index[key]=selectRecognizedItems(text,offers);
      scanned++;
    } catch { failed++; }
  }
}));
await writeFile(output,JSON.stringify({revision,pages:index})+'\n');
console.log(scanned+' Seiten neu erkannt, '+reused+' unverändert, '+failed+' Fehler, '+Object.values(index).reduce((sum,items)=>sum+items.length,0)+' Produktmarkierungen');
if(!Object.keys(index).length) process.exitCode=1;
