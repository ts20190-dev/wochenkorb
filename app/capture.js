import {parseReceipt} from './engine.js';

function receiptText(data){
  const words=(data.words??[]).filter(word=>word.text.trim()&&word.bbox).map(word=>({
    text:word.text,x:word.bbox.x0,y:(word.bbox.y0+word.bbox.y1)/2,height:word.bbox.y1-word.bbox.y0
  })).sort((a,b)=>a.y-b.y);
  const lines=[];
  for(const word of words){
    const line=lines.at(-1);
    if(line&&Math.abs(word.y-line.y)<Math.max(3,Math.min(word.height,line.height)*.65)) line.words.push(word);
    else lines.push({y:word.y,height:word.height,words:[word]});
  }
  return lines.map(line=>line.words.sort((a,b)=>a.x-b.x).map(word=>word.text).join(' ')).join('\n');
}
async function enhanceReceipt(file){
  const bitmap=await createImageBitmap(file);
  try {
    const scale=Math.min(1,2700/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const image=ctx.getImageData(0,0,canvas.width,canvas.height);
    const pixels=image.data;
    // Estimate the paper brightness locally to suppress folds and print-through.
    for(let top=0;top<canvas.height;top+=80){
      for(let left=0;left<canvas.width;left+=80){
        const bottom=Math.min(top+80,canvas.height),right=Math.min(left+80,canvas.width);
        let background=0;
        for(let y=top;y<bottom;y+=4) for(let x=left;x<right;x+=4){
          background=Math.max(background,pixels[4*(y*canvas.width+x)+1]);
        }
        for(let y=top;y<bottom;y++) for(let x=left;x<right;x++){
          const i=4*(y*canvas.width+x);
          const gray=(pixels[i]+2*pixels[i+1]+pixels[i+2])/4;
          const value=255-2.2*Math.max(0,background-gray-24);
          pixels[i]=pixels[i+1]=pixels[i+2]=value;
        }
      }
    }
    ctx.putImageData(image,0,0);
    return canvas;
  } finally {bitmap.close();}
}
function bestReceipt(candidates){
  return candidates.map(text=>({text,...parseReceipt(text)})).sort((a,b)=>
    Number(b.balanced)-Number(a.balanced)||Number(b.total!==null)-Number(a.total!==null)||
    (a.total!==null&&b.total!==null?Math.abs(a.sum-a.total)-Math.abs(b.sum-b.total):0)||b.rows.length-a.rows.length)[0];
}
export async function recognize(file, progress, receipt=false) {
  const { createWorker } = await import('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/+esm');
  const worker = await createWorker('deu+eng',1,{
    workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
    corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
    logger: event => { if(event.status==='recognizing text') progress(Math.round(event.progress*100)); }
  });
  try {
    if(!receipt) return (await worker.recognize(file)).data.text;
    const candidates=[];
    for(const mode of ['6','11']){
      await worker.setParameters({tessedit_pageseg_mode:mode,preserve_interword_spaces:'1'});
      const image=mode==='11'?await enhanceReceipt(file).catch(()=>file):file;
      const {data}=await worker.recognize(image);
      candidates.push(data.text,receiptText(data));
      const best=bestReceipt(candidates);
      if(best.rows.length&&best.balanced) return best.text;
    }
    return bestReceipt(candidates).text;
  } finally { await worker.terminate(); }
}
export async function barcodeFromImage(file) {
  const bitmap = await createImageBitmap(file);
  try {
    if ('BarcodeDetector' in globalThis) {
      try {
        const [match] = await new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e']}).detect(bitmap);
        if(match) return match.rawValue;
      } catch { /* Use software decoding. */ }
    }
    const {BrowserMultiFormatReader} = await import('https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/+esm');
    const canvas=document.createElement('canvas');
    canvas.width=bitmap.width; canvas.height=bitmap.height;
    canvas.getContext('2d').drawImage(bitmap,0,0);
    return new BrowserMultiFormatReader().decodeFromCanvas(canvas).getText();
  } finally { bitmap.close(); }
}
export function barcodeImageURL(source) {
  try {
    const url=new URL(source);
    return url.protocol==='https:'&&url.hostname==='images.openfoodfacts.org'&&!url.port&&!url.username&&!url.password
      &&url.pathname.startsWith('/images/products/')?url.href:'';
  } catch { return ''; }
}
export async function barcodeProduct(code) {
  const fields='product_name_de,product_name,image_front_small_url';
  const response=await fetch('https://world.openfoodfacts.org/api/v2/product/'+encodeURIComponent(code)+'?fields='+fields,{signal:AbortSignal.timeout(8000)});
  if(!response.ok) return {};
  const {product}=await response.json();
  return {name:product?.product_name_de||product?.product_name||'',barcodeImage:barcodeImageURL(product?.image_front_small_url)};
}
