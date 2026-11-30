import {normalize} from './engine.js';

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

export function matchFlyerOffer(product,offers) {
  const linked=product.offerId&&offers.find(offer=>offer.id===product.offerId);
  if(linked) return linked;
  const label=value=>normalize(value??'').replace(/ \d+(?: \d+)? (?:kg|g|ml|cl|l|stk)$/,'');
  const name=label(product.name);
  if(!name) return;
  const matches=offers.filter(offer=>label(offer.name)===name&&
    (!product.unit||offer.unit===product.unit&&offer.size===product.quantity)&&
    (!product.availableFrom||offer.start<=product.availableFrom&&product.availableFrom<=offer.end)&&
    (product.priceSource!=='retailer'||offer.price===product.price&&Boolean(offer.condition)===Boolean(product.condition)));
  if(matches.length===1) return matches[0];
}

export function brochurePriceOffers(books){
  const offers=new Map();
  for(const book of books){
    if(book.edition!=='Süd'||book.store!=='Aldi'||!book.start||!book.end) continue;
    for(const page of book.pages){
      for(const product of page.products??[]){
        const start=product.availableFrom||book.start;
        if(product.priceSource!=='retailer'||product.condition||!Number.isFinite(product.price)||
          !Number.isFinite(product.quantity)||product.quantity<=0||!['g','ml','Stk'].includes(product.unit)||
          start<book.start||start>book.end) continue;
        const id=JSON.stringify([book.id,normalize(product.name),start,product.unit,product.quantity,product.price]);
        offers.set(id,{id,store:book.store,edition:book.edition,name:product.name,start,end:book.end,
          size:product.quantity,unit:product.unit,price:product.price,originalPrice:product.originalPrice,
          discountPercent:product.discountPercent,image:product.image});
      }
    }
  }
  return [...offers.values()];
}

export function brochureScanKey(book,page) {
  return [book.id,book.revision||(book.store==='Edeka'?book.updated:''),page.image].join('|');
}

export function flyerAreaContains(product,x,y) {
  return product.width>0&&product.height>0&&Math.abs(product.x-x)<=product.width/2&&Math.abs(product.y-y)<=product.height/2;
}

export function closestBrochureItem(items,x,y) {
  const hits=items.map(item=>({item,dx:Math.abs(item.x-x),dy:Math.abs(item.y-y)}));
  const insideRetailerArea=hits.filter(({item})=>flyerAreaContains(item,x,y));
  const closeToLabel=hits.filter(({item,dx,dy})=>!item.width&&!item.height&&dx<=13&&dy<=11);
  return (insideRetailerArea.length?insideRetailerArea:closeToLabel)
    .sort((a,b)=>(a.dx**2+a.dy**2)-(b.dx**2+b.dy**2))[0]?.item;
}

export function brochureSwipeStep(dx,dy,duration,width) {
  const distance=Math.abs(dx);
  const threshold=Math.max(48,Math.min(108,width*.18));
  const quickFlick=duration<220&&distance>=28&&distance/Math.max(1,duration)>=.35;
  if(distance<Math.abs(dy)*1.25||(distance<threshold&&!quickFlick)) return 0;
  return dx<0?1:-1;
}

export function sameFlyerProduct(a,b) {
  if(a.offerId&&a.offerId===b.offerId) return true;
  const fold=name=>normalize(name??'').replace(/ /g,'');
  const left=fold(a.name),right=fold(b.name);
  return left===right&&Boolean(left) ||
    Math.min(left.length,right.length)>=5&&(left.includes(right)||right.includes(left));
}

export function mergeFlyerProducts(official,recognized) {
  const products=official.map(product=>({...product}));
  for(const item of recognized){
    const matching=products.find(product=>sameFlyerProduct(product,item)&&
      (flyerAreaContains(product,item.x,item.y)||Math.hypot(product.x-item.x,product.y-item.y)<16));
    if(!matching){products.push(item);continue;}
    if(matching.price==null&&!matching.offerId&&Number.isFinite(item.price)) matching.price=item.price;
  }
  return products;
}

export function flyerProductCrop(product) {
  const {x,y,width,height}=product;
  if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0) return null;
  const left=Math.max(0,x-width/2-1.5), top=Math.max(0,y-height/2-1.5);
  const right=Math.min(100,x+width/2+1.5), bottom=Math.min(100,y+height/2+1.5);
  if(right<=left||bottom<=top) return null;
  return {left,top,width:right-left,height:bottom-top};
}
