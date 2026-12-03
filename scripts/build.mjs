import {cp,mkdir,writeFile,readdir,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const source=new URL('../app/',import.meta.url);
const destination=new URL('../dist/',import.meta.url);
await mkdir(destination,{recursive:true});
await cp(source,destination,{recursive:true});
const url=process.env.SUPABASE_URL??'';
const key=process.env.SUPABASE_PUBLIC_KEY??'';
if(Boolean(url)!==Boolean(key)) throw Error('SUPABASE_URL und SUPABASE_PUBLIC_KEY zusammen setzen.');
if(key){
  const jwtRole=key.split('.').length===3 ? JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role : '';
  if(!key.startsWith('sb_publishable_')&&jwtRole!=='anon') throw Error('Nur Publishable- oder anon-Schlüssel zulässig.');
  if(new URL(url).protocol!=='https:') throw Error('Supabase-URL muss HTTPS verwenden.');
}
await writeFile(new URL('config.js',destination),'export const config = '+JSON.stringify({url,key})+';\n');
const hash=createHash('sha256');
for(const entry of (await readdir(destination)).sort()) hash.update(await readFile(new URL(entry,destination)));
const revision=hash.digest('hex').slice(0,12);
const stamped=path=>path+'?v='+revision;
const modules=['ui.js','theme.js','data.js','push.js','engine.js','recipe-catalog.js','recipe-discovery.js','capture.js','markets.js','offer-images.js','product-images.js','brochures.js','config.js'];
for(const entry of ['index.html','ui.js','capture.js','data.js','push.js','engine.js','product-images.js','sw.js']){
  const file=new URL(entry,destination);
  const content=await readFile(file,'utf8');
  const updated=content.replace(/\.\/([\w-]+\.(?:js|css))(?=["'])/g,(path,name)=>modules.includes(name)||name==='style.css'?stamped(path):path);
  await writeFile(file,entry==='sw.js'?updated.replace('wochenkorb-v2','wochenkorb-'+revision):updated);
}
