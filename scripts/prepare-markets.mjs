import {readFile,writeFile} from 'node:fs/promises';

const [recordsPath,boundaryPath]=process.argv.slice(2);
if(!recordsPath||!boundaryPath) throw Error('Usage: node scripts/prepare-markets.mjs results.json germany.geojson');
const rows=JSON.parse(await readFile(recordsPath,'utf8')).results.bindings;
const boundary=JSON.parse(await readFile(boundaryPath,'utf8'));

function inRing(x,y,ring) {
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [ax,ay]=ring[i], [bx,by]=ring[j];
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
  }
  return inside;
}

const directory=new Map();
for(const row of rows){
  const coordinates=row.position?.value.match(/^POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)$/i);
  if(!coordinates) continue;
  const [,lon,lat]=coordinates.map(Number);
  if(!boundary.coordinates.some(([outer,...holes])=>inRing(lon,lat,outer)&&!holes.some(hole=>inRing(lon,lat,hole)))) continue;
  const name=row.name?.value??row.brand.value;
  const brand=row.brand.value.toLowerCase();
  const chain=brand.startsWith('aldi')?'Aldi':brand==='lidl'?'Lidl':'Edeka';
  const edition=chain==='Aldi'?(/nord/i.test(brand)?'Nord':/süd/i.test(brand)?'Süd':''):'';
  const postcode=row.postcode?.value??'';
  const city=row.city?.value??'';
  const street=[row.street?.value,row.house?.value].filter(Boolean).join(' ');
  const id=row.id.value.replace('https://www.openstreetmap.org/','');
  if(!/^(node|way|relation)\/\d+$/.test(id)) continue;
  const key=chain+'|'+(postcode&&street?postcode+'|'+street:lat.toFixed(4)+'|'+lon.toFixed(4));
  const previous=directory.get(key);
  if(previous&&(!edition||previous[7])) continue;
  directory.set(key,[id,chain,name,Number(lat.toFixed(5)),Number(lon.toFixed(5)),postcode,city,edition,street]);
}
const sorted=[...directory.values()].sort((a,b)=>a[0].localeCompare(b[0]));
if(sorted.length<7000) throw Error('Unexpectedly small store extract: '+sorted.length);
await writeFile('app/markets.json','[\n'+sorted.map(row=>JSON.stringify(row)).join(',\n')+'\n]\n');
for(const chain of ['Aldi','Lidl','Edeka']) {
  const group=sorted.filter(row=>row[1]===chain);
  console.log(chain,group.length,'mit Ort',group.filter(row=>row[6]).length,'mit Aldi-Region',group.filter(row=>row[7]).length);
}
