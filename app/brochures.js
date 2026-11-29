const imageHosts=new Set(['imgproxy.leaflets.schwarz','assets.leaflets.schwarz','ipaper.ipapercms.dk','prospekt.aldi-sued.de','view.publitas.com','blaetterkatalog.edeka.de']);
const sourceHosts=new Set(['www.lidl.de','www.aldi-nord.de','magazine.aldi-nord.de','prospekt.aldi-sued.de','blaetterkatalog.edeka.de','www.edeka.de']);

function safeURL(value,hosts) {
  try {
    const parsed=new URL(value);
    return parsed.protocol==='https:'&&!parsed.username&&!parsed.password&&hosts.has(parsed.hostname)?parsed.href:'';
  } catch { return ''; }
}
export const brochureImage=value=>safeURL(value,imageHosts);
export const brochureSource=value=>safeURL(value,sourceHosts);

export function brochurePageIndex(index,length) {
  return Math.max(0,Math.min(Math.max(0,length-1),Number.isInteger(index)?index:0));
}

export function matchesBrochure(offer,book) {
  if(offer.store!==book.store) return false;
  if(book.marketId&&offer.marketId!==book.marketId) return false;
  if(book.edition&&offer.edition!==book.edition) return false;
  return (!book.end||offer.start<=book.end)&&(!book.start||offer.end>=book.start);
}

export function brochureScanKey(book,page) {
  return [book.id,book.revision||(book.store==='Edeka'?book.updated:''),page.image].join('|');
}

export function closestBrochureItem(items,x,y) {
  return items.map(item=>({item,dx:Math.abs(item.x-x),dy:Math.abs(item.y-y)}))
    .filter(hit=>hit.dx<=20&&hit.dy<=17)
    .sort((a,b)=>(a.dx**2+a.dy**2)-(b.dx**2+b.dy**2))[0]?.item;
}
