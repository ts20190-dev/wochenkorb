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
