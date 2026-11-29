let snapshot;
export async function marketDirectory() {
  if(!snapshot) {
    snapshot=fetch('./markets.json').then(async response=>{
      if(!response.ok) throw Error('Die Filialliste ist gerade nicht erreichbar.');
      const rows=await response.json();
      return rows.map(([id,chain,name,lat,lon,postcode,city,edition,address])=>({id,chain,name,lat,lon,postcode,city,edition,address}));
    }).catch(error=>{snapshot=null;throw error;});
  }
  return snapshot;
}

function normalized(value) {
  return String(value??'').toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').normalize('NFD').replace(/\p{Diacritic}/gu,'').trim();
}
function distance(lat,lon,otherLat,otherLon) {
  const radians=Math.PI/180;
  const y=(otherLat-lat)*radians;
  const x=(otherLon-lon)*radians;
  const h=Math.sin(y/2)**2+Math.cos(lat*radians)*Math.cos(otherLat*radians)*Math.sin(x/2)**2;
  return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
}
export function nearbyMarkets(directory,lat,lon,limit=18) {
  if(!Number.isFinite(lat)||!Number.isFinite(lon)) return [];
  const nearby=directory.map(row=>({...row,km:distance(lat,lon,row.lat,row.lon)}))
    .filter(row=>row.km<80).sort((a,b)=>a.km-b.km);
  // Keep each retailer represented when there are many stores close together.
  return ['Aldi','Lidl','Edeka'].flatMap(chain=>nearby.filter(row=>row.chain===chain).slice(0,Math.ceil(limit/3))).sort((a,b)=>a.km-b.km);
}
export function searchMarkets(directory,query) {
  const key=normalized(query);
  if(!key) return [];
  if(/^\d+$/.test(key)&&key.length!==5) return [];
  const exact=directory.filter(row=>normalized(row.city)===key||row.postcode===key);
  if(exact.length){
    const latitude=exact.reduce((total,row)=>total+row.lat,0)/exact.length;
    const longitude=exact.reduce((total,row)=>total+row.lon,0)/exact.length;
    return nearbyMarkets(directory,latitude,longitude);
  }
  return directory.filter(row=>normalized(row.city).startsWith(key)).slice(0,18);
}
export function locate() {
  if(!navigator.geolocation) throw Error('Dieser Browser kann den Standort nicht abfragen.');
  return new Promise((resolve,reject)=>{
    navigator.geolocation.getCurrentPosition(position=>resolve(position.coords),error=>{
      const message=error.code===1?'Standortfreigabe abgelehnt. Du kannst nach Ort oder PLZ suchen.':'Standort nicht verfügbar. Du kannst nach Ort oder PLZ suchen.';
      reject(Error(message));
    },{enableHighAccuracy:false,maximumAge:300000,timeout:10000});
  });
}
