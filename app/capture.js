export async function recognize(file, progress) {
  const { createWorker } = await import('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/+esm');
  const worker = await createWorker('deu+eng',1,{
    workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
    corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
    logger: event => { if(event.status==='recognizing text') progress(Math.round(event.progress*100)); }
  });
  try {
    const {data} = await worker.recognize(file);
    return data.text;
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
