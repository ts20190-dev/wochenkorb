import {discoveries} from './recipe-discovery.js';
import * as db from './data.js';
import {disablePush,disablePushOnLogout,enablePush,readPushSettings,sendPushTest} from './push.js';
import * as e from './engine.js';
import {marketDirectory,nearbyMarkets,searchMarkets,locate} from './markets.js';
import {offerImageURL} from './offer-images.js';
import {mealPicture,productDepartment,productPicture} from './product-images.js';
import {brochureImage,brochureSource,brochurePageIndex,matchesBrochure,matchFlyerOffer,brochurePriceOffers,brochureScanKey,closestBrochureItem,brochureSwipeStep,mergeFlyerProducts,flyerProductCrop,flyerAreaContains} from './brochures.js';
import {recognize,barcodeFromImage,barcodeProduct,barcodeImageURL} from './capture.js';

const $=id=>document.getElementById(id);
const main=$('main');
const dialog=$('dialog');
const paths={
  basket:'<path d="m4 10 2 9h12l2-9M3 10h18M8 10l4-6 4 6M10 13v3m4-3v3"/>',
  home:'<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  box:'<path d="M3 8h18v12H3zM2 4h20v4H2zm8 8h4"/>',
  tag:'<path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1"/>',
  camera:'<path d="M4 7h4l2-3h4l2 3h4a1 1 0 0 1 1 1v11H3V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3"/>',
  mic:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3"/>',
  scan:'<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M8 8v8m4-8v8m4-8v8"/>',
  edit:'<path d="m13 6 5 5M4 20l5-1 11-11a1.8 1.8 0 0 0-5-5L4 14z"/>',
  more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  bookmark:'<path d="M6 4h12v16l-6-4-6 4z"/>',
  store:'<path d="M4 10v10h16V10M3 10l2-6h14l2 6M3 10h18M10 15h4v5"/>',
  wallet:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 9h18m-5 5h2"/>',
  history:'<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
  bell:'<path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7m4 10a2 2 0 0 0 4 0"/>',
  check:'<path d="m5 12 4 4L19 6"/>',plus:'<path d="M12 5v14M5 12h14"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
  previous:'<path d="m14.5 6-6 6 6 6"/>',
  next:'<path d="m9.5 6 6 6-6 6"/>',
  down:'<path d="m6 9.5 6 6 6-6"/>',
  up:'<path d="m6 14.5 6-6 6 6"/>',
  minus:'<path d="M5 12h14"/>',
  zoom:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4M8 10.5h5m-2.5-2.5v5"/>',
  unzoom:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4M8 10.5h5"/>',
  pages:'<rect x="3" y="4" width="7" height="7" rx="1"/><rect x="14" y="4" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  spark:'<path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/>'
};
const icon=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tabs=[['heute','Heute','home'],['einkauf','Einkauf','basket'],['plan','Wochenplan','calendar'],['vorrat','Vorrat','box'],['angebote','Angebote','tag']];
const defaults={budget:85,portions:4,effort:35,maxStores:2,store:'Lidl',region:'',avoid:'',vacation:''};
const settings=()=>({...defaults,...db.get('settings','family')});
const items=(groupId='')=>e.forShoppingGroup(db.all('list'),groupId).sort((a,b)=>a.name.localeCompare(b.name,'de'));
const groupPrefix='shopping-group:';
const shoppingGroups=()=>db.all('settings').filter(row=>row.id.startsWith(groupPrefix)).sort((a,b)=>a.name.localeCompare(b.name,'de'));
const groupRow=id=>id.startsWith(groupPrefix)?db.get('settings',id):undefined;
const groupName=id=>groupRow(id)?.name??'Familie';
const shoppingScope=()=>db.familyId()||'local';
const groupStorageKey=()=> 'wk:shopping-group:'+shoppingScope();
function activeGroup() {
  const id=localStorage.getItem(groupStorageKey())??'';
  const group=groupRow(id);
  return group&&!group.deleted&&!group.archived?id:'';
}
const groupForAdd=()=>['einkauf','angebote'].includes(route)?activeGroup():'';
const shoppingTarget=id=>' data-group="'+esc(id)+'" data-scope="'+esc(shoppingScope())+'"';
function assertShoppingTarget(scope,group) {
  if(scope!==shoppingScope()) throw Error('Die Familie wurde gewechselt. Öffne den Dialog erneut.');
  if(group){
    const row=groupRow(group);
    if(!row||row.deleted||row.archived) throw Error('Diese Einkaufsgruppe ist derzeit geschlossen.');
  }
}
const basicSupplies=()=>e.pantryBasics(id=>db.get('settings','basic-pantry:'+id)?.available);
const recipes=()=>Object.assign({...e.recipeBook},Object.fromEntries(db.all('settings')
  .filter(row=>row.id.startsWith('recipe:')&&Array.isArray(row.ingredients)).map(row=>[row.id,row])));
const plannedRecipe=(catalog,id)=>catalog[id]??e.previousRecipeBook[id];
const stock=()=>db.all('pantry');
const meals=()=>db.all('plan').sort((a,b)=>a.day.localeCompare(b.day));
const purchases=(groupId='')=>e.forShoppingGroup(db.all('purchase'),groupId);
const ratings=()=>{
  const totals={};
  for(const row of db.all('rating')) {
    const summary=totals[row.recipe]??{sum:0,count:0};
    summary.sum+=row.value; summary.count++; totals[row.recipe]=summary;
  }
  return Object.fromEntries(Object.entries(totals).map(([id,v])=>[id,v.sum/v.count]));
};
const voteId=id=>id+'|'+(db.me()?.id??'local');
const daycare=()=>Object.fromEntries(db.all('daycare').map(r=>[r.day,r.text]));
const date=(day,opts={weekday:'long',day:'numeric',month:'long'})=>new Date(day+'T12:00:00').toLocaleDateString('de-DE',opts);
const action=(label,name,id='',kind='',disabled=false)=>'<button type="button" class="'+kind+'"'+(disabled?' disabled':'')+' data-action="'+name+'" data-id="'+esc(id)+'">'+label+'</button>';
const iconButton=(label,glyph,name,id='')=>'<button type="button" class="icon" aria-label="'+label+'" title="'+label+'" data-action="'+name+'" data-id="'+esc(id)+'">'+icon(glyph)+'</button>';
const empty=text=>'<p class="empty">'+text+'</p>';
const head=(title,subtitle='',extra='',day='')=>'<div class="pagehead"><div>'+ (day?'<div class="date">'+date(day)+'</div>':'')+'<h1>'+title+'</h1>'+(subtitle?'<p class="subtitle muted">'+subtitle+'</p>':'')+'</div>'+extra+'</div>';
const section=(title,body,glyph='box',extra='')=>'<section class="card"><div class="cardhead"><div class="row"><span class="tileicon">'+icon(glyph)+'</span><h2>'+title+'</h2></div>'+extra+'</div>'+body+'</section>';
const units=['Stk','g','ml'];
const options=(values,selected)=>values.map(v=>'<option '+(v===selected?'selected':'')+'>'+esc(v)+'</option>').join('');
let offers=[];
const offerPhotos=new Map();
const startParams=new URLSearchParams(location.hash.split('?')[1]??'');
const requestedZip=startParams.get('plz')??'';
const inviteStorageKey='wk:pending-invite';
const authCallbackParams=new URLSearchParams(location.hash.slice(1));
const inviteAuthCallback=authCallbackParams.has('access_token')||new URLSearchParams(location.search).has('code');
const socialReturnKey='wk:social-return';
let socialReturn=inviteAuthCallback&&sessionStorage.getItem(socialReturnKey)==='1';
let pendingSocialOptions;
const validInvite=code=>typeof code==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(code);
let pendingInvite=localStorage.getItem(inviteStorageKey)??'';
function receiveInvite(){
  const [page,params]=location.hash.split('?');
  if(page!=='#einladung'||!params) return;
  const code=new URLSearchParams(params).get('code');
  pendingInvite=validInvite(code)?code:'';
  if(pendingInvite) localStorage.setItem(inviteStorageKey,pendingInvite);
  else localStorage.removeItem(inviteStorageKey);
  history.replaceState(null,'',location.pathname+location.search+'#einladung');
}
receiveInvite();
if(!location.hash&&validInvite(pendingInvite)) history.replaceState(null,'',location.pathname+location.search+'#einladung');
const showOfferArticles=()=>new URLSearchParams(location.hash.split('?')[1]).get('ansicht')==='artikel';
let brochures=[];
let brochureOffers=[];
let brochuresLoaded=false;
let brochureId='';
let brochureStore='';
let brochureUndo=null;
let brochureIndex=0;
let flyerSwipe=null;
let flyerZoomed=false;
let flyerSelection=null;
let suppressFlyerClick=false;
let brochureScans={};
let scansLoaded=false;
let regionHint=/^\d{5}$/.test(requestedZip)?requestedZip:'';
let editionHint='';
let offerMarket='';
let shopping=false;
let shoppingStore='';
let showDone=false;
let undoItem=null;
let lastShoppingContext;
let pendingPlan=null;
const basicsKey='wk:grocery-basics';
const defaultBasics=['Milch','Butter','Toast','Pfeffer','Paprikagewürz'];
let groceryBasics=defaultBasics;
try {
  const saved=JSON.parse(localStorage.getItem(basicsKey));
  if(Array.isArray(saved)&&saved.every(name=>typeof name==='string')) groceryBasics=saved;
} catch { /* Use the starter list if no saved list can be read. */ }
function saveBasics(names) {
  localStorage.setItem(basicsKey,JSON.stringify(names));
  groceryBasics=names;
  render();
}
function pinBasic(name) {
  const clean=name.trim().slice(0,100), key=e.normalize(clean);
  if(!key||groceryBasics.some(value=>e.normalize(value)===key)) return false;
  saveBasics([...groceryBasics,clean]);
  return true;
}
const commonProducts=['Milch','Bananen','Eier','Brot','Tomaten','Nudeln','Äpfel','Naturjoghurt','Gurke','Butter','Haferflocken','Reis','Kartoffeln','Karotten','Paprika','Käse','Kaffee','Zwiebeln','Mehl','Wasser'];
function indexOfferPhotos() {
  offerPhotos.clear();
  for(const offer of [...offers,...brochureOffers]){
    const url=offerImageURL(offer.store,offer.image);
    if(!url) continue;
    const name=e.normalize(offer.name);
    offerPhotos.set(offer.store+'|'+name,url);
    if(!offerPhotos.has(name)) offerPhotos.set(name,url);
  }
}
function visualSprite({sheet,x,y,height}){
  return '<span class="visual-sprite '+sheet+'" style="--image-x:'+x+'%;--image-y:'+y+'%;--image-height:'+height+'%"></span>';
}
function visualPhoto(url,alt='',crop){
  if(!url) return '';
  const style=crop?' style="width:'+10000/crop.width+'%;height:'+10000/crop.height+'%;left:'+(-100*crop.left/crop.width)+'%;top:'+(-100*crop.top/crop.height)+'%"':'';
  return '<img class="visual-photo'+(crop?' visual-crop':'')+'" src="'+esc(url)+'" alt="'+esc(alt)
    +'" loading="lazy" decoding="async" referrerpolicy="no-referrer"'+style+'>';
}
function productVisual(item,size='mini'){
  const name=e.normalize(item.name);
  const photo=barcodeImageURL(item.barcodeImage)||offerImageURL(item.store,item.offerImage??item.image)
    ||offerPhotos.get(item.store+'|'+name)||offerPhotos.get(name);
  const crop=item.flyerCrop;
  const cropSource=brochureImage(crop?.source);
  const canCrop=cropSource&&[crop.left,crop.top,crop.width,crop.height].every(Number.isFinite)
    &&crop.left>=0&&crop.top>=0&&crop.width>=3&&crop.height>=3&&crop.left+crop.width<=101&&crop.top+crop.height<=101;
  const foreground=photo?visualPhoto(photo):canCrop?visualPhoto(cropSource,'',crop):'';
  return '<span class="product-visual product-visual-'+size+'" aria-hidden="true">'
    +visualSprite(productPicture(item.name,item.dept))+foreground+'</span>';
}
function storeForQuickAdd() { return route==='einkauf' && shoppingStore ? shoppingStore : settings().store; }
function listPrice(item) {
  if(!(item.quantity>0)) return item;
  const linked=item.offerId&&offers.find(offer=>offer.id===item.offerId&&offer.unit===item.unit);
  if(Number.isFinite(item.price)) return !item.packSize&&linked?.size>0?{...item,packSize:linked.size}:item;
  if(linked&&Number.isFinite(linked.price)&&linked.size>0){
    const quantityPrice=linked.price/linked.size;
    return {...item,price:e.roundPrice(quantityPrice*item.quantity),quantityPrice,packSize:linked.size,
      estimate:Boolean(linked.priceUnverified||linked.condition)};
  }
  const previous=e.lastPaidPrice(item,purchases(item.groupId).filter(purchase=>purchase.store===item.store));
  if(!previous) return item;
  const quantityPrice=previous.price/previous.quantity;
  return {...item,price:e.roundPrice(quantityPrice*item.quantity),quantityPrice,estimate:true};
}
function priceComparison(item,groupId=item.groupId) {
  const previous=e.lastPaidPrice(item,purchases(groupId));
  const difference=e.comparePrice(item,previous);
  if(!difference) return '';
  const {amount,percent,cheaper}=difference;
  const label=amount===0?'Gleich teuer':(percent?percent+' % · ':'')+euro(amount)+(cheaper?' günstiger':' teurer');
  return '<small class="price-comparison">'+(item.estimate?'Ca. ':'')+label+' als beim letzten Kauf</small>';
}
function discountMarkup(discount,count=1){
  if(!discount) return '';
  return '<span class="offer-discount"><span>statt <s>'+euro(e.roundPrice(discount.originalPrice*count))+'</s></span>'
    +(discount.discountPercent>0?'<span class="offer-discount-percent">−'+discount.discountPercent+' %</span>':'')+'</span>';
}
function articleTile(item,{task,label,extraInfo='',hint='',checked,edit='',urgent=false}) {
  const checkable=typeof checked==='boolean';
  return '<article class="grocery-tile'+(checked?' bought':'')+'">'
    +'<button type="button" class="tile-toggle" data-action="'+task+'" data-id="'+esc(item.id)+'" aria-label="'+esc(label)+'"'
    +(checkable?' aria-pressed="'+checked+'"':'')+'>'
    +productVisual(item,'tile')
    +(checkable?'<span class="tile-mark" aria-hidden="true">'+(checked?icon('check'):'')+'</span>':'')
    +'<span class="tile-summary"><strong title="'+esc(item.name)+'">'+esc(item.name)+'</strong>'
    +'<small class="tile-meta">'+metric(item.quantity,item.unit)+'</small>'
    +'<small class="tile-hint'+(urgent?' urgent':'')+'"'+(hint?' title="'+esc(hint)+'"':'')+'>'+esc(hint||extraInfo)+'</small>'
    +'</span></button>'+edit+'</article>';
}
function groceryTile(row) {
  const item=listPrice(row);
  const price=Number.isFinite(item.price)?(item.estimate?'ca. ':'')+euro(item.price):'';
  const hint=item.done?item.actor:item.availableFrom>e.today()?'Ab '+date(item.availableFrom,{day:'numeric',month:'short'}):'';
  const edit=shopping?'':'<span class="tile-edit">'+iconButton(esc(item.name+' bearbeiten'),'edit','edit-list',item.id)+'</span>';
  return articleTile(item,{task:'toggle',label:item.name+(item.done?' zurück auf die Liste':' abhaken'),
    extraInfo:price,hint,checked:Boolean(item.done),edit});
}
function stockTile(item) {
  const day=e.today();
  const expiry=item.expiry?(item.expiry<day?'Abgel. ':'Bis ')+date(item.expiry,{day:'numeric',month:'short'}):'';
  return articleTile(item,{task:'edit-stock',label:item.name+' bearbeiten',hint:expiry,
    urgent:Boolean(item.expiry&&item.expiry<=e.shift(day,2))});
}
function departmentTiles(rows,tile){
  const divided=new Map(e.departments.map(dept=>[dept,[]]));
  for(const item of rows){
    const dept=divided.has(item.dept)?item.dept:productDepartment(item.name);
    divided.get(dept).push(item);
  }
  const sections=[...divided].filter(([,products])=>products.length).map(([dept,products])=>
    '<div class="grocery-dept'+(products.length===1?' single':products.length===2?' pair':'')+'"><h3 title="'+esc(dept)+'">'+esc(dept)+'</h3><div class="grocery-grid">'
    +products.map(tile).join('')+'</div></div>'
  );
  return sections.length?'<div class="department-layout">'+sections.join('')+'</div>':'';
}
let offerStore='';
const selectedAldiEdition=()=>editionHint||(settings().aldiEdition??localStorage.getItem('wk:aldi-edition')??'');
const offerRegion=()=>regionHint||settings().region||'';
let nearby=[];
let marketQuery='';
let marketStatus='';
let offerQuery='';
let offersLoaded=false;
let viewWeek=e.today();
let importedRecipe=null;
let toastTimer;
let route='';
const metric=(quantity,unit)=>new Intl.NumberFormat('de-DE',{maximumFractionDigits:1}).format(quantity)+' '+esc(unit);
function clearToast(){
  clearTimeout(toastTimer);
  $('toast').textContent='';
  undoItem=null;
  brochureUndo=null;
}
function toast(message,undoAction='') {
  const status=$('toast');
  clearTimeout(toastTimer);
  if(undoAction!=='undo-item') undoItem=null;
  if(undoAction!=='book-undo') brochureUndo=null;
  status.innerHTML='<span class="toast-message">'+esc(message)+'</span>'
    +(undoAction?action('Rückgängig',undoAction):'');
  toastTimer=setTimeout(clearToast,undoAction==='book-undo'?7000:4000);
}
const regionalOffers=()=>offers.filter(o=>(o.region==='bundesweit'||o.region===offerRegion())&&(!o.edition||!selectedAldiEdition()||o.edition===selectedAldiEdition()));
const listedOffers=()=>regionalOffers().filter(o=>o.end>=e.today()&&o.start<=e.shift(e.today(),7));
const regionalBranches=rows=>e.regionalBranchOffers(rows,settings().markets??{});
function planningOffers(){
  const edition=selectedAldiEdition(), day=e.today();
  return regionalBranches([...regionalOffers(),...brochureOffers].filter(o=>o.end>=day
    &&(!o.edition||o.edition===edition)&&!o.condition&&!o.priceUnverified));
}
function weekStart(day) {
  const weekday=new Date(day+'T12:00:00').getDay();
  return e.shift(day,-((weekday+6)%7));
}
function weekSpend(day=e.today()) {
  const start=weekStart(day), end=e.shift(start,6);
  return purchases().filter(row=>row.day>=start&&row.day<=end).reduce((total,row)=>total+row.price,0);
}
function nextWeek(day=e.today()) {return e.shift(weekStart(day),7);}
const vacation=()=>settings().vacation>=e.today();
function restock() {
  if(vacation()) return [];
  return e.consumption(purchases(),stock()).filter(p=>p.probability>=(p.stock>0?.72:.55) && (db.get('question',e.normalize(p.name))?.until ?? '')<e.today());
}
function listLine(item,compact=false) {
  return '<div class="line row '+(item.done?'done':'')+'"><button class="check" data-action="toggle" data-id="'+esc(item.id)+'" aria-pressed="'+Boolean(item.done)+'" aria-label="'+(item.done?'Wieder öffnen':'Abhaken')+'">'+(item.done?icon('check'):'')+'</button>'+productVisual(item)+'<div class="grow"><strong>'+esc(item.name)+'</strong><small>'+metric(item.quantity,item.unit)+(compact?' · '+esc(item.store):'')+(item.actor?' · '+esc(item.actor):'')+'</small></div>'+(item.price!=null?'<span class="price">'+(item.estimate?'ca. ':'')+euro(item.price)+'</span>':'')+(!compact&&!shopping?iconButton('Bearbeiten','box','edit-list',item.id):'')+'</div>';
}
const euro=e.euro;
function quick() {
  return '<form id="quick" class="quick"><input name="name" aria-label="Artikelname" placeholder="Artikel hinzufügen …" required maxlength="100"><button class="primary icon" aria-label="Hinzufügen">'+icon('plus')+'</button></form>';
}
function home() {
  const day=e.today(), open=items().filter(i=>!i.done), meal=meals().find(m=>m.day===day);
  const idea=!meal&&!vacation()&&stock().length?pantryIdeas()[0]:null;
  const expiring=vacation()?[]:stock().filter(p=>p.quantity>0&&p.expiry&&p.expiry<=e.shift(day,2)).sort((a,b)=>a.expiry.localeCompare(b.expiry));
  const prompt=restock().find(p=>!open.some(i=>e.normalize(p.name)===e.normalize(i.name)));
  const mealRecipe=plannedRecipe(recipes(),meal?.recipe);
  const mealSubtitle=mealRecipe&&(meal.cooked?'Gekocht':meal.leftover?'Reste vom Vortag':mealRecipe.minutes+' Min. · '+meal.portions+' Portionen');
  const dinner=mealRecipe?'<div class="home-dinner"><div class="meal-heading">'+recipePhoto(mealRecipe,'thumbnail')+'<div><h3>'+esc(mealRecipe.name)+'</h3><small>'+mealSubtitle+'</small></div></div>'
    +action('Rezept ansehen','recipe',meal.id,'soft')+'</div>'
    :idea?'<div class="home-dinner"><div class="meal-heading">'+recipePhoto(idea.recipe,'thumbnail')+'<div><h3>'+esc(idea.recipe.name)+'</h3><small>'
      +idea.recipe.minutes+' Min. · '+(idea.urgent.length?'Bald fällig · '+esc(idea.urgent.join(', ')):'Aus deinem Vorrat · '+esc(idea.available.join(', ')))+'</small></div></div>'
      +action('Für heute ansehen','recipe-open',JSON.stringify([idea.recipe.id,day]),'soft')+'</div>'
    :action('Woche planen','plan-dialog','','soft');
  return head('Heute','','',day)+shoppingActivity()+'<div class="grid home-tasks">'
    +section('Familienliste',quick()+(open.length?open.slice(0,3).map(i=>listLine(i,true)).join(''):''),'basket',action(open.length?'Einkaufen ('+open.length+')':'Liste öffnen',open.length?'family-shop':'family-list','','linkbtn'))
    +(!vacation()||mealRecipe?section(mealRecipe?'Heute Abend':idea?'Heute aus dem Vorrat':'Wochenplan',dinner,'calendar'):'')
    +(vacation()?'<p class="vacation-note muted">Urlaubsmodus bis '+date(settings().vacation,{day:'numeric',month:'short'})+'</p>':'')
    +(expiring.length?section('Haltbarkeit prüfen',expiring.slice(0,3).map(p=>'<div class="line row">'+productVisual(p)+'<strong class="grow">'+esc(p.name)+'</strong><small>'+date(p.expiry,{day:'numeric',month:'short'})+'</small></div>').join(''),'box','<a class="linkbtn" href="#vorrat">Vorrat öffnen</a>'):'')
    +(prompt?section('Noch da?', '<div class="row">'+productVisual(prompt)+'<p class="grow">'+esc(prompt.name)+' ist wahrscheinlich bald aufgebraucht.</p></div><div class="actions section">'+action('Auf die Liste','restock-add',prompt.name,'primary')+action('Noch genug','restock-answer',prompt.name)+action('Menge einschätzen','restock-scale',prompt.name)+'</div>','box'):'')+'</div>';
}
function productSuggestions(query='') {
  const group=activeGroup();
  const rows=items(group);
  const recent=[...purchases(group),...rows].sort((a,b)=>(b.updated_at||'').localeCompare(a.updated_at||''));
  const recipeProducts=Object.values(recipes()).flatMap(recipe=>recipe.ingredients.map(item=>item.name));
  const open=new Set(rows.filter(item=>!item.done&&item.store===storeForQuickAdd()).map(item=>e.normalize(item.name)));
  const names=new Map();
  for(const name of [...recent.map(item=>item.name),...groceryBasics,...commonProducts,...recipeProducts]){
    const key=e.normalize(name);
    if(!names.has(key)&&!open.has(key)) names.set(key,name);
  }
  const entered=e.normalize(query);
  const matches=[...names].filter(([key])=>key.includes(entered)).slice(0,entered?8:5);
  return matches.map(([,name])=>action(productVisual({name},'chip')+esc(name),'quick-product',name)).join('')
    || (entered?'<p class="muted">Mit + als neuen Artikel hinzufügen.</p>':'');
}
function pinnedArticles() {
  const open=new Set(items(activeGroup()).filter(item=>!item.done&&item.store===storeForQuickAdd()).map(item=>e.normalize(item.name)));
  const buttons=groceryBasics.map(name=>{
    const onList=open.has(e.normalize(name));
    return action(productVisual({name},'chip')+esc(name)+(onList?' '+icon('check'):''),'basic-add',name,'',onList);
  }).join('');
  modal('Angeheftete Artikel','<div class="stack">'
    +(buttons?'<div class="quick-products">'+buttons+'</div>':empty('Hefte häufig gekaufte Artikel an.'))
    +action(icon('edit')+' Bearbeiten','manage-basics','','soft')+'</div>');
}
function manageBasics() {
  const rows=groceryBasics.map(name=>'<div class="row line">'+productVisual({name})+'<span class="grow">'+esc(name)+'</span>'
    +iconButton(esc(name+' lösen'),'close','unpin-basic',name)+'</div>').join('');
  modal('Basics bearbeiten','<form id="pin-basic">'+field('Artikel anheften','name','','text','required maxlength="100"')
    +button('Anheften')+'<p id="basics-status" role="status"></p></form>'+(rows?'<div class="section">'+rows+'</div>':''));
  dialog.querySelector('[name="name"]').focus();
}
function actionMenu(label,contents){
  return '<details class="action-menu"><summary aria-label="'+esc(label)+'" title="'+esc(label)+'">'+icon('more')
    +'</summary><div class="stack action-menu-items">'+contents+'</div></details>';
}
function marketFilter(stores){
  return '<label class="market-picker">'+icon('store')+'<select id="shopping-store" aria-label="Nach Markt filtern">'
    +'<option value="">Alle Märkte</option>'+options(stores,shoppingStore)+'</select></label>';
}
function shoppingBudget(group){
  const sum=items(group).filter(item=>!item.done).reduce((total,item)=>total+(listPrice(item).price??0),0);
  const spent=group?purchases(group).reduce((total,p)=>total+p.price,0):weekSpend();
  return {sum,spent,budget:settings().budget};
}
function shareShopping(active){
  if(!db.familyId()||!db.me()) return;
  const id='shopping-now:'+db.me().id;
  if(!active){if(db.get('settings',id)) db.remove('settings',id);return;}
  db.put('settings',id,{name:db.displayName()||'Familienmitglied',store:storeForQuickAdd(),
    group:activeGroup(),until:Date.now()+15*60000});
}
function shoppingActivity(){
  if(!db.familyId()) return '';
  return db.all('settings').filter(row=>row.id.startsWith('shopping-now:')&&row.id!=='shopping-now:'+db.me()?.id&&row.until>Date.now()).map(row=>
    '<div class="row card" data-trip-until="'+Number(row.until)+'"><div class="grow"><strong>'+esc(row.name)+' kauft bei '+esc(row.store)+' ein</strong><small>Liste '+esc(groupName(row.group))+'</small></div>'
    +action('Artikel ergänzen','active-add',row.id,'soft')+'</div>').join('');
}
setInterval(()=>{if(shopping&&route==='einkauf'&&!document.hidden) shareShopping(true);},5*60000);
setInterval(()=>document.querySelectorAll('[data-trip-until]').forEach(el=>{if(Number(el.dataset.tripUntil)<=Date.now()) el.remove();}),60000);
function shoppingPage() {
  const group=activeGroup();
  const allItems=items(group);
  const stores=[...new Set(allItems.map(item=>item.store).filter(Boolean))].sort((a,b)=>e.stores.indexOf(a)-e.stores.indexOf(b));
  if(!shopping&&!stores.includes(shoppingStore)) shoppingStore='';
  const selected=allItems.filter(item=>!shoppingStore||item.store===shoppingStore);
  const open=selected.filter(item=>!item.done);
  const done=selected.filter(item=>item.done);
  const {sum,spent,budget}=shoppingBudget(group);
  const overBudget=!group&&spent+sum>budget;
  const groups=(shoppingStore?[shoppingStore]:stores).map(store=>{
    const branch=settings().markets?.[store];
    const departments=departmentTiles(open.filter(item=>item.store===store),groceryTile);
    return departments?'<section class="grocery-group">'+(shoppingStore?'':'<h2>'+esc(store)+'</h2>')+(branch?'<p class="market-branch">'+esc([branch.address,branch.city].filter(Boolean).join(', '))+'</p>':'')+departments+'</section>':'';
  }).join('');
  const modeButton=shopping||open.length?action(shopping?'Einkauf abschließen':'Einkaufen','shopping','','soft'):'';
  const finished=done.length?'<section class="grocery-finished"><div class="spread">'
    +'<button type="button" class="finished-toggle" data-action="show-done" aria-expanded="'+showDone+'">'
    +icon('check')+' Im Korb ('+done.length+') '+icon(showDone?'up':'down')+'</button>'
    +(showDone&&!shopping?action('Erledigte entfernen','clear-done','','linkbtn'):'')+'</div>'
    +(showDone?'<div class="grocery-grid">'+done.map(groceryTile).join('')+'</div>':'')+'</section>':'';
  const tools=actionMenu('Weitere Einkaufsaktionen',action(icon('mic')+' Diktieren','voice')
    +action(icon('camera')+' Kassenzettel','receipt')+action(icon('edit')+' Mit Details hinzufügen','edit-list')
    +action(icon('bookmark')+' Angeheftete Artikel','pinned-articles')
    +action(icon('wallet')+' '+(group?'Ausgaben':'Wochenbudget'),'shopping-budget')
    +(group&&purchases(group).length?action(icon('history')+' Einkäufe ansehen','history',group):'')
    +(!group?action(icon('store')+' Filialen auswählen','markets'):''));
  return '<div class="list-view compact-view">'+head(shopping?'Im Einkauf':'Einkauf','',modeButton)+shoppingActivity()
    +(shopping?action(icon('store')+' '+esc(storeForQuickAdd()),'trip-store','','soft'):'')
    +'<div class="list-context">'+groupPickerButton(group)+((stores.length>1||shoppingStore)?marketFilter(stores):'')+'</div>'
    +(!shopping?'<section class="grocery-add">'+quick()+iconButton('Barcode scannen','scan','barcode')+tools+'</section>'
      +'<div id="product-suggestions" class="quick-products" hidden></div>':'')
    +(overBudget&&!shopping?action(icon('wallet')+' Über Wochenbudget','shopping-budget','','budget-warning'):'')
    +(groups||'<p class="grocery-empty">'+(done.length?'Alles im Korb':'Deine Liste ist leer')+'</p>')
    +finished+'</div>';
}
function planPage() {
  const monday=weekStart(viewWeek);
  const days=Array.from({length:7},(_,i)=>e.shift(monday,i));
  const menu=daycare(), catalog=recipes();
  const byDay=Object.fromEntries(meals().map(meal=>[meal.day,meal]));
  const scheduled=days.filter(day=>byDay[day]?.recipe).length;
  const range=date(monday,{day:'numeric',month:'short'})+' – '+date(days[6],{day:'numeric',month:'short'});
  return '<div class="compact-view plan-view">'+head('Wochenplan','',action('Rezepte öffnen','recipe-library','','primary'))
    +'<div class="plan-toolbar">'+iconButton('Vorherige Woche','previous','week',e.shift(monday,-7))
    +'<span class="plan-range">'+range+'</span>'+iconButton('Nächste Woche','next','week',nextWeek(monday))
    +(monday!==weekStart(e.today())?action('Heute','week',e.today(),'linkbtn'):'')+'</div>'
    +'<div class="plan-tools">'+action('Woche planen','plan-dialog','','soft')
    +action(icon('tag')+' Rezepte zu Angeboten','offer-recipes',monday,'soft')
    +(scheduled?action('Einkauf berechnen','optimize',monday,'soft'):'')
    +actionMenu('Weitere Planungsaktionen',action(icon('camera')+' Kita-Speiseplan','daycare',monday))+'</div>'
    +'<div class="plan-days">'+days.map(day=>{
      const meal=byDay[day], recipe=plannedRecipe(catalog,meal?.recipe);
      const heading='<span class="plan-day-main"><span class="plan-date">'
        +date(day,{weekday:'long',day:'numeric',month:'short'})+(day===e.today()?' · Heute':'')+'</span>'
        +(recipe?'<strong class="planned-meal-name">'+esc(recipe.name)+'</strong><small>'
          +(meal.cooked?'Gekocht':meal.leftover?'Reste vom Vortag':recipe.minutes+' Min. · '+meal.portions+' Portionen')+'</small>':'')
        +(menu[day]?'<small class="plan-kita">Kita · '+esc(menu[day])+'</small>':'')+'</span>';
      const content=recipe?'<button type="button" class="plan-meal" data-action="recipe" data-id="'+esc(meal.id)
        +'" aria-label="'+esc('Rezept ansehen · '+recipe.name)+'">'+recipePhoto(recipe,'thumbnail')+heading+'</button>':heading;
      const controls=recipe?(meal.cooked?'':(meal.leftover?'':action('Tauschen','swap-meal',day,'linkbtn'))+actionMenu('Aktionen für '+recipe.name,
        action(icon('edit')+' Rezept ändern','recipe-library',day)+action('Aus Wochenplan entfernen','remove-meal',day)))
        :iconButton('Rezept auswählen','plus','recipe-library',day);
      return '<article class="card plan-day'+(day===e.today()?' is-today':'')+'">'+content+controls+'</article>';
    }).join('')+'</div></div>';
}
function pantryPage() {
  const rows=stock().sort((a,b)=>(a.expiry||'9999').localeCompare(b.expiry||'9999')||a.name.localeCompare(b.name,'de'));
  const actions='<div class="compact-actions">'+iconButton('Kassenzettel','camera','receipt')
    +action(icon('plus')+' Eintragen','edit-stock','','primary')+'</div>';
  return '<div class="pantry-view compact-view">'+head('Vorrat','',actions)
    +'<div class="compact-toolbar">'+action('Mit Vorrat kochen','pantry-recipes','','soft')
    +actionMenu('Weitere Vorratsaktionen',action(icon('box')+' Grundzutaten','basic-pantry')
      +action(icon('history')+' Preishistorie','history')
      +(e.consumption(purchases(),rows).length?action(icon('spark')+' Geschätzter Verbrauch','pantry-consumption'):''))+'</div>'
    +(rows.length?departmentTiles(rows,stockTile):'<p class="grocery-empty">Dein Vorrat ist leer</p>')+'</div>';
}
function groupPickerButton(id=activeGroup()) {
  return '<button type="button" class="list-picker" data-action="choose-group" aria-haspopup="dialog" aria-label="Einkaufsliste wechseln · '+esc(groupName(id))+'">'
    +icon('basket')+'<span>'+esc(groupName(id))+'</span>'+icon('down')+'</button>';
}
function selectGroup(id) {
  if(id) localStorage.setItem(groupStorageKey(),id);
  else localStorage.removeItem(groupStorageKey());
}
function groupPicker() {
  const active=activeGroup(), groups=shoppingGroups();
  const entry=(id,name,details='')=>'<div class="group-option">'
    +'<button type="button" data-action="select-group" data-id="'+esc(id)+'"'+(id===active?' aria-current="true"':'')+'>'
    +'<span>'+esc(name)+'</span>'+(details?'<small>'+details+'</small>':'')+(id===active?icon('check'):'')+'</button>'
    +(id?iconButton('Gruppe bearbeiten','box','group-edit',id):'')+'</div>';
  const openCounts=new Map();
  for(const item of db.all('list').filter(row=>!row.done)){
    const id=item.groupId??'';
    openCounts.set(id,(openCounts.get(id)??0)+1);
  }
  const archived=groups.filter(group=>group.archived);
  modal('Einkaufslisten','<div class="stack group-options">'+entry('','Familie',openCounts.get('')?openCounts.get('')+' offen':'')
    +groups.filter(group=>!group.archived).map(group=>entry(group.id,group.name,openCounts.get(group.id)?openCounts.get(group.id)+' offen':'')).join('')
    +action(icon('plus')+' Neue Gruppe','group-edit','','primary')
    +(archived.length?'<details><summary>Archivierte Gruppen ('+archived.length+')</summary><div class="stack">'
      +archived.map(group=>'<div class="row"><strong class="grow">'+esc(group.name)+'</strong>'+action('Wieder öffnen','group-restore',group.id)+'</div>').join('')
      +'</div></details>':'')+'</div>');
}
function editGroup(id) {
  const row=groupRow(id);
  if(id&&(!row||row.deleted||row.archived)) return;
  modal(id?'Gruppe bearbeiten':'Neue Einkaufsgruppe','<form id="shopping-group" data-id="'+esc(id)+'" data-scope="'+esc(shoppingScope())+'">'
    +(!id?'<p class="muted">Für Urlaub, Weihnachten oder andere Anlässe. Die Gruppe hat eine eigene Liste und eigene Ausgaben.</p>':'')
    +field('Name','name',row?.name,'text','required maxlength="40" placeholder="z. B. Weihnachten"')
    +'<div class="actions">'+button(id?'Speichern':'Gruppe anlegen')+(id?action('Archivieren','group-archive',id):'')+'</div></form>');
  dialog.querySelector('input[name="name"]').focus();
}
function editBasics() {
  modal('Grundzutaten','<p class="muted">Markiere, was normalerweise da ist. Erfasste Mengen haben bei der Einkaufsberechnung Vorrang.</p>'
    +'<div id="basic-supplies"'+shoppingTarget('')+'>'+basicSupplies().map(basic=>'<label class="basic-option"><input type="checkbox" data-basic="'+basic.id+'"'
      +(basic.available?' checked':'')+'>'+productVisual(basic,'chip')+'<span>'+esc(basic.name)+'</span></label>').join('')+'</div>'+action('Fertig','close','','primary'));
}
function offerPageHash(articles=false) {
  const params=new URLSearchParams();
  if(articles) params.set('ansicht','artikel');
  if(regionHint) params.set('plz',regionHint);
  return '#angebote'+(params.size?'?'+params:'');
}
function offerHeader(articles=false) {
  const region=offerRegion();
  const marketButton=action(icon('store')+'<span>'+(region?'PLZ '+esc(region):'Region wählen')+'</span>','markets','','offer-region');
  const views=[[false,'Prospekte'],[true,'Einzelangebote']].map(([showArticles,label])=>
    '<a href="'+esc(offerPageHash(showArticles))+'"'+(articles===showArticles?' aria-current="page"':'')+'>'+label+'</a>').join('');
  return '<div class="offer-heading">'+head('Angebote','',marketButton)+'</div>'
    +'<div class="offer-toolbar"><nav class="offer-views" aria-label="Angebotsansicht">'+views+'</nav>'+groupPickerButton()+'</div>';
}
function offersPage() {
  if(!showOfferArticles()) return brochuresPage();
  const matching=listedOffers().filter(o=>(!offerStore||o.store===offerStore)&&e.normalize(o.name).includes(e.normalize(offerQuery)));
  const branches=[...new Map(matching.filter(o=>o.marketId).map(o=>[o.marketId,[o.marketName,o.marketId]])).values()];
  const visible=matching.filter(o=>!offerMarket||o.marketId===offerMarket);
  const marketFilter=offerStore&&branches.length>1?'<div class="store-tabs" aria-label="Filiale">'+[['Alle Filialen',''],...branches].map(([name,id])=>action(esc(name),'offer-market-filter',id,offerMarket===id?'selected':'')).join('')+'</div>':'';
  const current=visible.filter(o=>o.start<=e.today());
  const upcoming=visible.filter(o=>o.start>e.today());
  const learned=new Set(e.consumption(purchases(),stock()).map(p=>e.normalize(p.name)));
  const bulk=vacation()?[]:current.filter(o=>learned.has(e.normalize(o.name))&&Number(o.shelfDays)>=14&&purchases().some(p=>e.normalize(p.name)===e.normalize(o.name)&&p.unit===o.unit&&p.quantity>0&&p.price/p.quantity>o.price/o.size));
  const markets='<div class="store-tabs" aria-label="Supermarkt">'+['',...e.stores].map(s=>action(s||'Alle Märkte','offer-filter',s,offerStore===s?'selected':'')).join('')+'</div>';
  const editions='<div class="store-tabs" aria-label="ALDI-Region">'+['','Nord','Süd'].map(s=>action(s?'ALDI '+s:'Nord &amp; Süd','aldi-edition',s,selectedAldiEdition()===s?'selected':'')).join('')+'</div>';
  return offerHeader(true)
    +'<div class="offer-tools">'+action('Rezepte zu Angeboten','offer-recipes')+'</div>'
    +markets+marketFilter+((!offerStore||offerStore==='Aldi')?editions:'')
    +'<form id="offer-search" class="quick"><input name="query" type="search" aria-label="Angebote suchen" placeholder="Angebote suchen …" value="'+esc(offerQuery)+'"><button>Suchen</button></form><div class="stack">'
    +(bulk.length&&!activeGroup()?section('Für den Vorrat',bulk.map(offerLine).join(''),'box'):'')
    +(current.length?section('Jetzt im Angebot',current.map(offerLine).join(''),'tag'):'')
    +(upcoming.length?section('In den nächsten 7 Tagen',upcoming.map(offerLine).join(''),'calendar'):'')
    +(!visible.length?section('Angebote',empty(!offersLoaded?'Angebote werden geladen …':'Für diese Auswahl sind aktuell keine Angebote verfügbar.'),'tag'):'')
    +((!offerStore||offerStore==='Aldi')?'<p class="muted">ALDI-Angebote · <a href="https://www.aldi-nord.de/angebote.html" target="_blank" rel="noreferrer">Quelle Nord</a> · <a href="https://www.aldi-sued.de/angebote" target="_blank" rel="noreferrer">Quelle Süd</a></p>':'')+'</div>';
}
function availableBrochures() {
  return brochures.filter(book=>(!book.region||book.region===offerRegion())&&(!book.edition||!selectedAldiEdition()||book.edition===selectedAldiEdition())&&(!book.end||book.end>=e.today()));
}
function currentBrochure() {
  return availableBrochures().find(book=>book.id===brochureId);
}
function goToFlyerPage(index,focus='') {
  const book=currentBrochure();
  if(!book) return;
  flyerSwipe=null;
  flyerZoomed=false;
  brochureIndex=brochurePageIndex(index,book.pages.length);
  render();
  const sheet=$('brochure-sheet');
  const controls=$('flyer-controls');
  if(!sheet||!controls) return;
  if(focus){
    const target=controls.querySelector('[data-action="'+focus+'"]');
    (target&&!target.disabled?target:sheet).focus({preventScroll:true});
  }
}

function flyerPagePicker(book){
  const current=brochurePageIndex(brochureIndex,book.pages.length);
  const buttons=book.pages.map((page,i)=>{
    const image=brochureImage(page.image);
    return '<button type="button" class="flyer-thumbnail" data-action="book-jump" data-id="'+i+'" aria-label="Seite '+page.number+'"'
      +(i===current?' aria-current="page"':'')+'>'+(image?'<img src="'+esc(image)+'" loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="">':'')
      +'<span>'+page.number+'</span></button>';
  }).join('');
  modal('Seite auswählen','<div class="flyer-thumbnails">'+buttons+'</div>');
  dialog.querySelector('[aria-current="page"]')?.focus();
}

function flyerSlide(book,page,pins='',direction='current'){
  if(!page) return '';
  const image=brochureImage(page.image);
  const highResolution=brochureImage(page.scanImage);
  const responsiveImage=highResolution&&highResolution!==image?' srcset="'+esc(highResolution)+' 2x"':'';
  const hasSize=page.width>0&&page.height>0;
  const size=hasSize?' width="'+Number(page.width)+'" height="'+Number(page.height)+'"':'';
  const ratio=hasSize?' style="--flyer-ratio:'+Number(page.width)/Number(page.height)+'"':'';
  return '<div class="brochure-slide '+direction+'"'+(direction==='current'?'':' aria-hidden="true"')+'>'
    +(image?'<div class="brochure-paper"'+ratio+'><img data-page-image="'+esc(image)+'" src="'+esc(image)+'" alt="'
      +esc(book.title+' · Seite '+page.number)+'"'+size+responsiveImage+' fetchpriority="'+(direction==='current'?'high':'low')
      +'" decoding="async" draggable="false" referrerpolicy="no-referrer">'+pins+'</div>':'')
    +'<p class="brochure-image-error" '+(image?'hidden':'')+'>Das Seitenbild ist nicht verfügbar.</p></div>';
}

function scannedItems(book,page) {
  return (brochureScans[brochureScanKey(book,page)]??[]).filter(item=>typeof item.name==='string'&&item.name.trim()
    &&[item.x,item.y].every(value=>Number.isFinite(value)&&value>=0&&value<=100));
}
function selectedBookPage(book) {
  return book.pages[brochurePageIndex(brochureIndex,book.pages.length)];
}
function editBookItem(book) {
  const group=activeGroup();
  modal('Artikel aus dem Prospekt','<form id="book-item" data-store="'+esc(book.store)+'"'+shoppingTarget(group)+'>'
    +'<p class="muted">'+esc(book.title)+' · Liste '+esc(groupName(group))+'</p>'+field('Artikel','name','','text','required maxlength="100"')+'<div class="quick-products" id="book-suggestions"></div>'
    +'<div class="formgrid">'+field('Menge','quantity',1,'number',numeric)+select('Einheit','unit',units,'Stk')+'</div>'
    +field('Gesamtpreis (€)','price','','number','min="0" max="100000" step=".01"')+button('Auf die Einkaufsliste')+'</form>');
  if(book.start&&book.start>e.today()) $('book-item').dataset.start=book.start;
}

const bookDates=book=>[book.start,book.end].filter(Boolean)
  .map(day=>date(day,{day:'numeric',month:'short'})).join(' – ');

function brochureShelf(available){
  const stores=[...new Set(available.map(book=>book.store))];
  const store=stores.includes(brochureStore)?brochureStore:'';
  const today=e.today();
  const upcoming=book=>Number(book.start>today);
  const filters=stores.length>1?'<div class="store-tabs" aria-label="Prospekte nach Markt">'+['',...stores].map(chain=>
    action(chain==='Aldi'&&selectedAldiEdition()?'ALDI '+esc(selectedAldiEdition()):esc(chain||'Alle Märkte'),
      'book-filter',chain,store===chain?'selected':'')).join('')+'</div>':'';
  const books=available.filter(book=>!store||book.store===store).sort((a,b)=>upcoming(a)-upcoming(b)).map(book=>{
    const cover=brochureImage(book.pages[0]?.image);
    return action('<span class="flyer-cover">'+visualSprite(productPicture(''))+visualPhoto(cover)
      +'</span><strong>'+esc(book.title)+'</strong>'+(bookDates(book)?'<small>'+bookDates(book)+'</small>':''),'book-open',book.id,'flyer-cover-card');
  }).join('');
  return offerHeader()+filters
    +(available.length?'<div class="flyer-covers">'+books+'</div>':empty(brochuresLoaded?'Für diese Region sind gerade keine Prospekte verfügbar.':'Prospekte werden geladen …'))+action('Rezepte zu Angeboten','offer-recipes','','soft');
}

function pageProducts(book,page) {
  const candidates=regionalOffers().filter(o=>o.end>=e.today()&&matchesBrochure(o,book));
  const offersById=new Map(candidates.map(o=>[o.id,o]));
  const mapped=(page.hotspots??[]).filter(spot=>offersById.has(spot.offerId)&&
    [spot.x,spot.y].every(value=>Number.isFinite(value)&&value>=0&&value<=100))
    .map(spot=>({...spot,name:offersById.get(spot.offerId).name}));
  const native=(page.products??[]).filter(item=>typeof item.name==='string'&&item.name.trim()&&
    [item.x,item.y].every(value=>Number.isFinite(value)&&value>=0&&value<=100));
  const official=mergeFlyerProducts(mapped,[...native,...(page.supplementalProducts??[])]);
  const positioned=mergeFlyerProducts(official,scannedItems(book,page).map(item=>({...item,
    hidePin:official.some(product=>flyerAreaContains(product,item.x,item.y))
  })));
  const withOffer=item=>{
    const offer=matchFlyerOffer(item,candidates);
    const discount=e.offerDiscount(item.price,item.originalPrice,item.discountPercent)??
      e.offerDiscount(offer?.price,offer?.originalPrice,offer?.discountPercent);
    return {...item,offer,name:offer?.name??item.name,price:offer?.price??item.price,
      quantity:offer?.size??item.quantity??1,unit:offer?.unit??item.unit??'Stk',discount};
  };
  const products=positioned.map(withOffer);
  const related=(page.relatedIds??[]).filter(offerId=>offersById.has(offerId)&&!products.some(item=>
    item.offer?.id===offerId||e.normalize(item.name)===e.normalize(offersById.get(offerId).name)));
  return [...products,...related.map(offerId=>withOffer({offerId}))];
}

function listProduct(product,book,rows) {
  return rows.find(row=>row.store===book.store&&row.unit===product.unit&&e.normalize(row.name)===e.normalize(product.name)&&
    (!product.offer||row.offerId===product.offer.id));
}

const flyerProductEstimate=product=>Boolean(product.offer
  ?product.offer.priceUnverified||product.offer.condition
  :product.condition||product.priceSource!=='retailer');
const flyerAmount=(product,count)=>Math.max(1,Math.min(Math.floor(100000/Math.max(1,Number(product.quantity))),99,count));

function showBookProduct(book,product,trigger){
  const image=main.querySelector('.brochure-slide.current img');
  const crop=flyerProductCrop(product);
  const source=brochureImage(image?.currentSrc);
  const group=activeGroup();
  const inList=Boolean(listProduct(product,book,items(group).filter(row=>!row.done)));
  const market=book.edition?'ALDI '+book.edition:book.title;
  let visual=productVisual({...product,store:book.store,image:product.offer?.image??product.image},'detail');
  if(crop&&source&&image.naturalHeight){
    const ratio=image.naturalWidth/image.naturalHeight*crop.width/crop.height;
    visual='<div class="flyer-detail-crop" style="--crop-ratio:'+ratio+'">'+visual+'<img class="visual-photo" alt="Ausschnitt aus dem Prospekt" src="'+esc(source)
      +'" referrerpolicy="no-referrer" style="width:'+10000/crop.width+'%;left:'+(-100*crop.left/crop.width)
      +'%;top:'+(-100*crop.top/crop.height)+'%"></div>';
  }
  flyerSelection={book,product,group,scope:shoppingScope(),focus:trigger?.dataset.bookView==='pin'?trigger.dataset.id:undefined};
  modal(esc(product.name),visual+'<div class="flyer-detail-info"><span>'+esc(market)+'</span>'
    +(product.unit!=='Stk'||product.quantity>1?'<span>'+metric(product.quantity,product.unit)+' pro Packung</span>':'')
    +'<span>Liste '+esc(groupName(group))+'</span>'
    +(product.offer?.condition||product.condition?'<span>'+esc(product.offer?.condition||product.condition)+'</span>':'')
    +'</div><form id="flyer-selection"><input type="hidden" name="count" value="1">'
    +'<div class="flyer-price" aria-live="polite"><span id="flyer-selection-price" class="price"></span>'
    +'<span id="flyer-selection-discount"></span></div><div id="flyer-price-comparison"></div>'
    +(inList?'<p class="flyer-already">'+icon('check')+' Auf der Einkaufsliste</p>':'<div class="flyer-detail-actions">'
      +'<div class="flyer-stepper" role="group" aria-label="Anzahl">'+iconButton('Menge verringern','minus','book-quantity','-1')
      +'<output id="flyer-selection-count" aria-live="polite">1 ×</output>'+iconButton('Menge erhöhen','plus','book-quantity','1')
      +'</div>'+button('Auf die Liste')+'</div>')+'</form>'+action('Was koche ich damit?','flyer-recipes','','linkbtn'),'flyer-detail');
  updateBookAmount(1);
}

function updateBookAmount(value){
  const form=$('flyer-selection');
  if(!form||!flyerSelection) return;
  const {product}=flyerSelection;
  const count=flyerAmount(product,value);
  form.elements.count.value=count;
  const output=$('flyer-selection-count');
  if(output){
    output.textContent=count+' ×';
    form.querySelector('[data-id="-1"]').disabled=count===1;
    form.querySelector('[data-id="1"]').disabled=count===flyerAmount(product,Infinity);
  }
  const price=Number.isFinite(product.price)?e.roundPrice(product.price*count):null;
  const estimate=flyerProductEstimate(product);
  $('flyer-selection-price').textContent=price==null?'Preis offen':(estimate?'ca. ':'')+euro(price);
  $('flyer-selection-discount').innerHTML=discountMarkup(product.discount,count);
  $('flyer-price-comparison').innerHTML=priceComparison({...product,quantity:product.quantity*count,price,estimate},flyerSelection.group);
}

function addBookProduct(count){
  if(!flyerSelection) return;
  const {book,product,group,scope,focus}=flyerSelection;
  assertShoppingTarget(scope,group);
  if(listProduct(product,book,items(group).filter(row=>!row.done))){
    dialog.close();
    toast(product.name+' steht bereits auf der Einkaufsliste');
    return;
  }
  const {offer,price,quantity,unit}=product;
  const crop=flyerProductCrop(product);
  const source=brochureImage(selectedBookPage(book)?.image);
  count=flyerAmount(product,count);
  const result=add(product.name,{store:book.store,quantity:quantity*count,unit,
    price:Number.isFinite(price)?e.roundPrice(price*count):null,packSize:quantity,availableFrom:product.availableFrom??offer?.start??book.start,
    ...(offer?{offerId:offer.id,offerEdition:offer.edition}:{}),
    offerImage:offerImageURL(book.store,offer?.image??product.image),
    ...(crop&&source?{flyerCrop:{...crop,source}}:{}),
    estimate:Number.isFinite(price)&&flyerProductEstimate(product)},{announce:false,groupId:group});
  if(!result) return;
  dialog.close();
  const target=focus===undefined?$('brochure-sheet'):main.querySelector('[data-book-view="pin"][data-id="'+CSS.escape(focus)+'"]');
  target?.focus({preventScroll:true});
  brochureUndo={...result,scope,added:db.get('list',result.id)};
  toast(product.name+' auf der Liste „'+groupName(group)+'“','book-undo');
}

function brochureProductButton(product,i,inList,view,contents,style=''){
  const label=esc(product.name+(inList?' auf der Einkaufsliste':' auswählen'));
  return '<button type="button" class="flyer-'+view+(inList?' added':'')+'"'+style
    +' data-action="book-product" data-book-view="'+view+'" data-id="'+i+'" aria-label="'+label
    +'" aria-haspopup="dialog" title="'+label+'">'+contents+'</button>';
}

function flyerImageFit(image){
  if(image.naturalHeight>0) image.parentElement.style.setProperty('--flyer-ratio',image.naturalWidth/image.naturalHeight);
}

function flyerProducts(book,page){
  const active=items(activeGroup()).filter(row=>!row.done);
  return pageProducts(book,page).map(product=>({...product,inList:Boolean(listProduct(product,book,active))}));
}

function brochuresPage(){
  const book=currentBrochure();
  if(!book) return brochureShelf(availableBrochures());
  const index=brochurePageIndex(brochureIndex,book.pages.length);
  const selected=selectedBookPage(book);
  const products=flyerProducts(book,selected);
  const pins=products.map((product,i)=>{
    if(product.hidePin||!Number.isFinite(product.x)||!Number.isFinite(product.y)) return '';
    const x=Math.min(95,Math.max(5,product.x)), y=Math.min(96,Math.max(4,product.y));
    return brochureProductButton(product,i,product.inList,'pin',icon(product.inList?'check':'plus'),
      ' style="--pin-x:'+x+'%;--pin-y:'+y+'%"');
  }).join('');
  const previous=book.pages[index-1], next=book.pages[index+1];
  const pageButtons='<div class="brochure-controls" id="flyer-controls">'
    +'<button type="button" data-action="book-prev" aria-label="Vorherige Seite"'+(previous?'':' disabled')+'>'+icon('previous')+'<span>Zurück</span></button>'
    +'<button type="button" class="flyer-page-picker" data-action="book-pages" aria-haspopup="dialog" aria-label="Seite '+selected.number+' von '+book.pages.length+' · Seitenübersicht öffnen">'
    +icon('pages')+' <span>Seite '+selected.number+' / '+book.pages.length+'</span></button>'
    +'<button type="button" data-action="book-next" aria-label="Nächste Seite"'+(next?'':' disabled')+'>'+icon('next')+'<span>Weiter</span></button></div>';
  const zoomLabel=flyerZoomed?'Ganze Seite anzeigen':'Vergrößern';
  return '<section class="flyer-viewer" aria-labelledby="flyer-title"><div class="flyer-toolbar">'
    +iconButton('Alle Prospekte','close','book-close')+'<div class="flyer-heading"><h1 id="flyer-title" tabindex="-1">'
    +esc(book.edition?'ALDI '+book.edition:book.title)+'</h1>'
    +(bookDates(book)?'<small>'+bookDates(book)+'</small>':'')+'</div>'
    +'<button type="button" class="icon" data-action="book-zoom" aria-pressed="'+flyerZoomed+'" aria-label="'
    +zoomLabel+'" title="'+zoomLabel+'">'+icon(flyerZoomed?'unzoom':'zoom')+'</button>'
    +'<a class="flyer-list-link" href="#einkauf" aria-label="Einkaufsliste">'+icon('basket')+'<span>Liste</span></a></div>'
    +'<div id="brochure-sheet" class="brochure-sheet'+(flyerZoomed?' zoomed':'')+'" role="region" tabindex="0" aria-label="Prospektseite '+selected.number+' von '+book.pages.length+'">'
    +'<div class="brochure-track">'+flyerSlide(book,previous,'','previous')+flyerSlide(book,selected,pins)+flyerSlide(book,next,'','next')+'</div></div>'
    +'<div class="flyer-footer">'+pageButtons+action('Artikel','book-products','','soft')+'</div></section>';
}

function flyerProductPanel(book){
  const source=brochureSource(book.source);
  const page=selectedBookPage(book);
  const tiles=flyerProducts(book,page).map((product,i)=>{
    const crop=flyerProductCrop(product);
    const visual=productVisual({...product,store:book.store,image:product.offer?.image??product.image,flyerCrop:crop&&{...crop,source:page.image}});
    const info='<span class="flyer-product-info"><strong>'+esc(product.name)+'</strong><small>'
      +(Number.isFinite(product.price)?(flyerProductEstimate(product)?'ca. ':'')+euro(product.price):'Preis offen')+'</small>'
      +discountMarkup(product.discount)+'</span>';
    return brochureProductButton(product,i,product.inList,'product',visual+info+'<span class="flyer-product-icon">'+icon(product.inList?'check':'plus')+'</span>');
  }).join('');
  return (tiles?'<div class="flyer-products">'+tiles+'</div>':empty(scansLoaded?
    'Auf dieser Seite sind keine Artikel zur direkten Übernahme verfügbar.':'Artikel werden geladen …'))
    +'<div class="flyer-tools">'+action('Artikel selbst eintragen','book-manual','','linkbtn')
    +(source?'<a href="'+esc(source)+'" target="_blank" rel="noreferrer">Original beim Händler</a>':'')+'</div>';
}

function offerLine(o) {
  const store=o.marketName??(o.edition?'ALDI '+o.edition:o.store);
  const timing=o.start>e.today()||o.fromOnly?'ab '+date(o.start,{day:'numeric',month:'short'}):'bis '+date(o.end,{day:'numeric',month:'short'});
  const visual=productVisual(o,'offer');
  const inList=items(activeGroup()).some(i=>!i.done&&i.offerId===o.id);
  const discount=discountMarkup(e.offerDiscount(o.price,o.originalPrice,o.discountPercent));
  return '<div class="row line offer-row">'+visual+'<div class="grow"><strong>'+esc(o.name)+'</strong><small>'+esc(store)+' · '+metric(o.size,o.unit)+' · '+timing+'</small>'+(o.condition?'<small>'+esc(o.condition)+'</small>':'')+discount+priceComparison({...o,quantity:o.size,estimate:Boolean(o.priceUnverified||o.condition)},activeGroup())+'</div><span class="price">'+(Number.isFinite(o.price)?euro(o.price):'Preis offen')+'</span>'+iconButton(inList?'Auf der Einkaufsliste':'Zur Liste hinzufügen',inList?'check':'plus','offer-add',o.id)+'</div>';
}
function render() {
  if(location.hash==='#einkauf?familie=1'){
    selectGroup('');
    history.replaceState(null,'','#einkauf');
  }
  route=location.hash.slice(1).split('?')[0];
  if(route!=='einladung'&&!tabs.some(t=>t[0]===route)) route='heute';
  const context=shoppingScope()+'|'+activeGroup();
  if(context!==lastShoppingContext){
    lastShoppingContext=context;
    shopping=false;shoppingStore='';showDone=false;
    if(undoItem) clearToast();
  }
  const nav=tabs.map(([id,label,glyph])=>'<a href="#'+id+'" '+(route===id?'aria-current="page"':'')+'>'+icon(glyph)+'<span>'+label+'</span></a>').join('');
  $('side').innerHTML=nav; $('bottom').innerHTML=nav;
  $('connection').textContent=db.connection();
  const initial=[...db.displayName()][0]||db.me()?.email?.[0]||'F';
  $('account').innerHTML='<span class="avatar">'+esc(initial.toLocaleUpperCase('de'))+'</span><span>Familie</span>';
  if(main.contains(document.activeElement) && document.activeElement.matches('input,select,textarea')) return;
  if(route==='angebote'&&!showOfferArticles()&&flyerSwipe?.dragging&&flyerSwipe.sheet.isConnected) return;
  const oldSheet=$('brochure-sheet');
  const oldPageImage=oldSheet?.querySelector('.current img')?.dataset.pageImage;
  const oldLeft=oldSheet?.scrollLeft, oldTop=oldSheet?.scrollTop;
  const oldImages=new Map(Array.from(main.querySelectorAll('.brochure-slide img[data-page-image]'))
    .filter(image=>image.complete&&image.naturalWidth>0).map(image=>[image.dataset.pageImage,image]));
  main.innerHTML=({heute:home,einkauf:shoppingPage,plan:planPage,vorrat:pantryPage,angebote:offersPage,einladung:invitationPage})[route]();
  for(const image of main.querySelectorAll('.brochure-slide img[data-page-image]')){
    const decoded=oldImages.get(image.dataset.pageImage);
    if(decoded){
      decoded.fetchPriority=image.fetchPriority;
      image.replaceWith(decoded);
      flyerImageFit(decoded);
    } else flyerImageFit(image);
  }
  const sheet=$('brochure-sheet');
  for(const element of document.querySelectorAll('body > header, .layout > aside, #bottom')) element.inert=Boolean(sheet);
  if(sheet&&flyerZoomed&&oldSheet?.classList.contains('zoomed')&&sheet.querySelector('.current img')?.dataset.pageImage===oldPageImage){
    sheet.scrollTo(oldLeft,oldTop);
  }
  const panel=$('flyer-product-panel');
  const book=panel&&currentBrochure();
  if(book){
    const focused=panel.contains(document.activeElement)?document.activeElement.dataset.id:undefined;
    panel.innerHTML=flyerProductPanel(book);
    if(focused!==undefined) panel.querySelector('[data-id="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
  }
}
function modal(title,body,className='') {
  dialog.className=className;
  dialog.setAttribute('aria-labelledby','dialog-title');
  dialog.innerHTML='<div class="cardhead"><h2 id="dialog-title">'+title+'</h2>'+iconButton('Schließen','close','close')+'</div>'+body;
  if(!dialog.open) dialog.showModal();
}
const field=(title,name,value='',type='text',attrs='')=>'<label>'+title+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>';
const select=(title,name,values,value)=>'<label>'+title+'<select name="'+name+'">'+options(values,value)+'</select></label>';
const button=label=>'<button class="primary">'+label+'</button>';
const numeric='min="1" max="100000" step="any" required';
const providers=[['google','Google'],['apple','Apple']];
function socialButtons(){
  if(!db.configured) return '';
  return '<div class="social-auth" data-social-auth aria-label="Anmeldung über Google oder Apple">'
    +providers.map(([provider,label])=>action('Mit '+label+' anmelden','auth-social',provider,'soft',true)).join('')
    +'<p class="muted" data-social-status role="status">Anmeldeoptionen werden geprüft …</p></div>';
}
async function loadSocialButtons(container){
  if(!container) return;
  const status=container.querySelector('[data-social-status]');
  try {
    pendingSocialOptions??=db.socialLoginOptions().finally(()=>{pendingSocialOptions=undefined;});
    const options=await pendingSocialOptions;
    if(!container.isConnected) return;
    for(const button of container.querySelectorAll('[data-action="auth-social"]')){
      button.disabled=!options[button.dataset.id];
    }
    const unavailable=providers.filter(([provider])=>!options[provider]).map(([,label])=>label);
    status.textContent=unavailable.length?unavailable.join(' und ')+' '+(unavailable.length>1?'sind':'ist')+' für Wochenkorb noch nicht aktiviert.':'';
  } catch {
    if(container.isConnected) status.textContent='Google und Apple sind gerade nicht erreichbar. Die Anmeldung per E-Mail steht zur Verfügung.';
  }
}
function authForm(mode='login',email='') {
  const registering=mode==='signup';
  const waiting=mode==='waiting';
  const resetting=mode==='reset';
  const title=registering?'Konto erstellen':waiting?'E-Mail bestätigen':resetting?'Passwort vergessen':'Anmelden';
  if(waiting){
    modal(title,'<div class="stack"><p>Öffne den Bestätigungslink, um dein Konto freizuschalten. Wenn sich der Link im Browser öffnet, kannst du dich danach auch in der installierten App anmelden.</p><div class="actions">'+action('Zur Anmeldung','auth-login',email,'primary')+action('E-Mail erneut senden','auth-resend',email)+'</div><p id="auth-status" role="status"></p></div>');
    return;
  }
  const password=resetting?'':field('Passwort','password','','password',registering?'required minlength="8" autocomplete="new-password"':'required autocomplete="current-password"');
  const name=registering?field('Name','name','','text','required maxlength="60" autocomplete="name" placeholder="z. B. Alex"'):'';
  const alt=registering||resetting?action('Zur Anmeldung','auth-login',email):action('Konto erstellen','auth-signup',email)+action('Passwort vergessen','auth-reset',email);
  modal(title,'<form id="auth-form" data-mode="'+mode+'">'+name+field('E-Mail','email',email,'email','required autocomplete="email" autocapitalize="none"')
    +password+button(resetting?'Link anfordern':title)+'<p id="auth-status" role="status"></p><div class="actions">'+alt+'</div></form>'
    +(resetting?'':socialButtons()));
  void loadSocialButtons(dialog.querySelector('[data-social-auth]'));
}
function recoveryForm() {
  modal('Neues Passwort','<form id="new-password">'+field('Neues Passwort','password','','password','required minlength="8" autocomplete="new-password"')+button('Passwort speichern')+'<p id="auth-status" role="status"></p></form>');
}
function invitationPage(){
  const member=db.familyId();
  const ready=db.me();
  const title=head('Familieneinladung','Gemeinsam einkaufen und planen');
  let content;
  if(!pendingInvite) content=empty('Dieser Einladungslink enthält keinen gültigen Code.');
  else if(!db.configured) content=empty('Die Familienanmeldung ist für diese Installation nicht verfügbar.');
  else if(member) content=empty('Du bist bereits in einer Familie. Der Einladungslink ist für ein Konto ohne Familie gedacht.');
  else if(ready) content='<form id="accept-invite"><p>Nach dem Beitritt siehst du die Familienliste und den Wochenplan.</p>'
    +button('Familie beitreten')+'<p id="invite-status" role="status"></p></form>';
  else content='<p>Melde dich mit deinem eigenen Konto an oder erstelle eines, um die Einladung anzunehmen.</p>'
    +'<div class="actions">'+action('Anmelden','auth-login','','primary')+action('Konto erstellen','auth-signup')+'</div>';
  return title+'<section class="card stack">'+content+action('Zur Startseite','invite-dismiss','','linkbtn')+'</section>';
}
function shareInvite(code){
  if(!validInvite(code)) throw Error('Die Einladung konnte nicht erstellt werden.');
  const url=new URL('./',location.href);
  url.hash='einladung?code='+code;
  const message='Ich lade dich zu unserer Familie in Wochenkorb ein. Öffne den Link und melde dich mit deinem eigenen Konto an. Der Link ist einmalig und zwei Tage gültig.\n\n'+url.href;
  const whatsapp='https://wa.me/?text='+encodeURIComponent(message);
  const mail='mailto:?subject='+encodeURIComponent('Einladung zu Wochenkorb')+'&body='+encodeURIComponent(message);
  modal('Einladung teilen','<div class="stack"><p>Der Link ist einmalig und zwei Tage gültig.</p>'
    +'<div class="actions"><a class="share-link primary" href="'+esc(whatsapp)+'" target="_blank" rel="noopener noreferrer">WhatsApp öffnen</a>'
    +'<a class="share-link" href="'+esc(mail)+'">E-Mail öffnen</a></div>'
    +field('Einladungslink','invite-link',url.href,'url','readonly')
    +'<div class="actions">'+action('Link kopieren','copy',url.href)+action('Code kopieren','copy',code)+'</div></div>');
}
function account() {
  const s=settings();
  const name=db.displayName();
  const profile=db.me()?'<div class="account-profile"><div><strong>'+esc(name||db.me().email)+'</strong>'
    +(name?'<small>'+esc(db.me().email)+'</small>':'')+'</div>'+action(name?'Name ändern':'Name hinzufügen','profile-name','','soft')+'</div>':'';
  const group = !db.configured ? '<p class="muted">Lokaler Modus.</p>'
    : !db.me() ? '<div class="actions">'+action('Anmelden','auth-login','','primary')+action('Konto erstellen','auth-signup')+'</div>'
    : db.familyId()?'<p class="muted">'+esc(db.connection())+'</p><div class="actions">'+action('Einladung erstellen','invite')+action('Abmelden','logout')+'</div>'
    : '<form id="join">'+field('Familienname','name','','text','maxlength="100"')+field('Einladungscode','code',pendingInvite)+button('Familie erstellen oder beitreten')+action('Abmelden','logout')+'</form>';
  const themePreference=document.documentElement.dataset.themePreference??'system';
  const appearance='<label>Darstellung<select id="theme-preference">'
    +[['system','Systemeinstellung'],['light','Hell'],['dark','Dunkel']].map(([value,label])=>
      '<option value="'+value+'"'+(value===themePreference?' selected':'')+'>'+label+'</option>'
    ).join('')+'</select></label>';
  modal('Familie und Einstellungen','<div class="stack">'+profile+group
    +(db.configured&&db.me()?action(icon('bell')+' Mitteilungen','push-settings'):'')
    +appearance+action('Märkte und Region','markets')+'<form id="settings" class="section"><div class="formgrid">'
    +field('Wochenbudget (€)','budget',s.budget,'number','min="1" max="10000" step=".01" required')+field('Portionen','portions',s.portions,'number','min="1" max="24" step=".5" required')
    +field('Kochzeit (Min.)','effort',s.effort,'number','min="5" max="180" required')+field('Max. Märkte','maxStores',s.maxStores,'number','min="1" max="3" required')+'</div>'
    +select('Stammmarkt','store',e.stores,s.store)+field('Region oder PLZ','region',s.region,'text','maxlength="60"')
    +field('Unerwünschte Zutaten (Komma)','avoid',s.avoid,'text','maxlength="250"')+field('Urlaub bis einschließlich','vacation',s.vacation,'date')+button('Speichern')+'</form></div>');
}
let pushView;
async function loadPushSettings(panel,message=''){
  try {
    const view=await readPushSettings();
    if(!panel.isConnected||!dialog.open) return;
    pushView=view;
    if(view.unavailable){
      panel.textContent=view.unavailable;
      return;
    }
    const status=view.blocked?'Mitteilungen sind in den Systemeinstellungen für Wochenkorb gesperrt.'
      :view.enabled?'Auf diesem Gerät aktiviert.':view.otherAccount
      ?'Auf diesem Gerät ist noch ein anderes Konto für Push verbunden.'
      :'Auf diesem Gerät ausgeschaltet.';
    const controls=view.enabled?(view.blocked?'':action('Testmitteilung senden','push-test','','primary'))+action('Ausschalten','push-off')
      :view.otherAccount?action('Gerät entkoppeln','push-off'):view.blocked?'':action('Einschalten','push-on','','primary');
    panel.innerHTML='<p>'+status+'</p>'+(controls?'<div class="actions">'+controls+'</div>':'')
      +'<p id="push-info" role="status">'+esc(message)+'</p>';
  }catch(error){
    if(panel.isConnected) panel.innerHTML='<p role="status">'+esc(error.message)+'</p>'+action('Erneut versuchen','push-settings');
  }
}
function pushSettings(){
  pushView=undefined;
  modal('Mitteilungen','<div class="stack"><p>Bei neuen Artikeln auf der Familienliste erhältst du eine Mitteilung. Mehrere Einträge werden zusammengefasst.</p>'
    +'<div id="push-controls" class="stack"><p role="status">Mitteilungen werden geprüft …</p></div>'
    +action('Zurück','push-back','','linkbtn')+'</div>');
  void loadPushSettings($('push-controls'));
}
async function changePush(task){
  const panel=$('push-controls');
  if(!panel||!pushView||panel.dataset.busy) return;
  const view=pushView;
  panel.dataset.busy='1';
  const controls=[...panel.querySelectorAll('button')];
  for(const control of controls) control.disabled=true;
  try {
    if(task==='push-test'){
      await sendPushTest(view);
      if(panel.isConnected) $('push-info').textContent='Testmitteilung gesendet.';
      return;
    }
    if(task==='push-on') await enablePush(view);
    if(task==='push-off') await disablePush(view.subscription,!view.otherAccount);
    if(panel.isConnected) await loadPushSettings(panel);
  }catch(error){
    if(panel.isConnected) $('push-info').textContent=error.name==='NotAllowedError'
      ?'Die Freigabe wurde abgelehnt. Du kannst sie in den Systemeinstellungen ändern.':error.message;
  }finally{
    delete panel.dataset.busy;
    for(const control of controls) control.disabled=false;
  }
}
function marketDialog() {
  const s=settings();
  const selected=Object.values(s.markets??{});
  const cards=nearby.map(row=>{
    const chosen=s.markets?.[row.chain]?.id===row.id;
    const address=[row.address,[row.postcode,row.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const label=row.edition?'ALDI '+row.edition:row.name;
    return '<div class="row line"><div class="grow"><strong>'+esc(label)+'</strong><small>'+(address?esc(address):'<a href="https://www.openstreetmap.org/'+esc(row.id)+'" target="_blank" rel="noreferrer">Filiale auf der Karte</a>')+(Number.isFinite(row.km)?' · '+row.km.toLocaleString('de-DE',{maximumFractionDigits:1})+' km':'')+'</small></div>'
      +action(chosen?'Ausgewählt':'Wählen','select-market',row.id,chosen?'soft':'')+'</div>';
  }).join('');
  modal('Märkte und Region','<div class="stack">'+action('Standort verwenden','locate','','primary')
    +'<form id="market-search"><div class="quick"><input type="search" aria-label="Ort oder PLZ" name="query" value="'+esc(marketQuery)+'" placeholder="Ort oder PLZ eingeben" required maxlength="70"><button>Suchen</button></div></form>'
    +'<p id="market-status" role="status" class="muted">'+esc(marketStatus)+'</p>'
    +(selected.length?'<p class="muted">Ausgewählt: '+selected.map(row=>esc((row.edition?'ALDI '+row.edition:row.name)+' · '+(row.city||row.postcode||row.address))).join(', ')+'</p>':'')
    +(nearby.length&&/^\d{5}$/.test(marketQuery)?action('Angebote für '+esc(marketQuery)+' anzeigen','apply-region',marketQuery)
      :regionHint?action('PLZ '+esc(regionHint)+' übernehmen','apply-region',regionHint,'soft'):'')
    +cards+'<label>ALDI-Angebotsregion<select id="manual-edition"><option value="">Nord &amp; Süd anzeigen</option>'+['Nord','Süd'].map(region=>'<option value="'+region+'" '+(selectedAldiEdition()===region?'selected':'')+'>ALDI '+region+'</option>').join('')+'</select></label>'
    +'<small>Entfernungen sind Luftlinie. <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap-Mitwirkende</a></small></div>');
}
async function findMarkets(query) {
  const button=dialog.querySelector('[data-action="locate"]');
  if(button) button.disabled=true;
  const message=$('market-status');
  if(message) message.textContent=query?'Filialliste wird durchsucht …':'Standort wird ermittelt …';
  try {
    const coords=query?null:await locate();
    const directory=await marketDirectory();
    nearby=coords?nearbyMarkets(directory,coords.latitude,coords.longitude):searchMarkets(directory,query);
    marketStatus=nearby.length?nearby.length+' Filialen gefunden. Wähle deinen Markt.':'Keine Filiale gefunden. Suche nach einer benachbarten Stadt oder wähle eine ALDI-Region.';
  } catch(error) {
    nearby=[];
    marketStatus=error.message;
  }
  if(dialog.open&&$('market-status')) marketDialog();
}
function chooseEdition(edition) {
  editionHint='';
  const saved=db.get('settings','family')??{};
  db.put('settings','family',{...saved,aldiEdition:edition});
}
function edit(kind,id) {
  const row=db.get(kind,id)??{};
  const group=kind==='list'?(id?row.groupId??'':groupForAdd()):'';
  const title=kind==='list'?'Einkaufsartikel':id?'Vorrat bearbeiten':'Vorrat eintragen';
  modal(title,'<form id="edit" data-kind="'+kind+'" data-id="'+esc(id)+'"'+shoppingTarget(group)+'>'
    +(group?'<p class="muted">Liste '+esc(groupName(group))+'</p>':'')
    +'<div class="article-name-editor">'+(row.name?productVisual(row,'medium'):'')
    +field('Artikel','name',row.name,'text','required maxlength="100"')+'</div>'
    +'<div class="formgrid edit-measures"><div class="stock-quantity"><label for="edit-quantity">Menge</label><div class="quantity-editor">'
    +iconButton('Menge verringern','minus','quantity-step','-1')+'<input id="edit-quantity" name="quantity" type="number" value="'
    +esc(row.quantity??1)+'" '+numeric+'>'+iconButton('Menge erhöhen','plus','quantity-step','1')+'</div></div>'
    +select('Einheit','unit',units,row.unit??'Stk')+'</div>'
    +(kind==='list'?select('Markt','store',e.stores,row.store??storeForQuickAdd()):field('Haltbar bis','expiry',row.expiry,'date'))
    +'<details class="edit-details"><summary>Details</summary><div class="stack">'
    +select('Abteilung','dept',['Automatisch',...e.departments],row.dept??'Automatisch')
    +(kind==='list'?field('Gesamtpreis (€)','price',row.price,'number','min="0" max="100000" step=".01"')+priceComparison(listPrice(row)):'')
    +'</div></details>'
    +'<div class="actions">'+button('Speichern')+(id?action('Löschen','delete-'+kind,id):'')
    +(kind==='pantry'&&id?action('Rezepte dazu','pantry-recipes',id):'')
    +(kind==='list'&&row.name&&!groceryBasics.some(name=>e.normalize(name)===e.normalize(row.name))?action('Als Basic anheften','pin-list-basic',id):'')+'</div></form>');
}
function adjustEditQuantity(form,direction){
  const field=form.elements.quantity, unit=form.elements.unit.value, price=form.elements.price;
  const previous=db.get(form.dataset.kind,form.dataset.id);
  const sized=previous&&unit===previous.unit&&(previous.packSize>0||previous.packs>0);
  const quantity={unit,quantity:field.valueAsNumber||1,price:price?.valueAsNumber,packSize:sized?e.quantityStep(previous):undefined};
  const changed=e.adjustListQuantity(quantity,direction);
  field.value=changed.quantity;
  if(price&&Number.isFinite(changed.price)) price.value=form.dataset.autoPrice=changed.price;
}
function suggestedPlanIngredients(start){
  const firstDay=start>e.today()?start:e.today();
  const lastDay=e.shift(start,6);
  const due=stock().filter(row=>row.quantity>0&&row.expiry>=firstDay&&row.expiry<=lastDay)
    .sort((a,b)=>a.expiry.localeCompare(b.expiry));
  return [...new Set(due.map(row=>row.name))].slice(0,3).join(', ');
}
function planDialog(){
  const current=weekStart(e.today());
  const selected=route==='plan'?weekStart(viewWeek):current;
  const start=selected<current?current:selected;
  modal('Woche planen','<form id="plan-form"><p>Für freie Abende schlägt Wochenkorb passende Gerichte vor. Bald fällige Zutaten sind schon eingetragen.</p>'
    +field('Montag der Woche','start',start,'date','min="'+current+'" required')
    +field('Portionen pro Abend','portions',settings().portions,'number','min="1" max="24" step=".5" required')
    +field('Zutaten verwerten (optional)','preferred',suggestedPlanIngredients(start),'text','maxlength="200" placeholder="z. B. Hähnchen, Paprika, Reis"')
    +button('Vorschläge für freie Tage')+'</form>');
}

const recipePhotoHosts=new Map([
  ['img.chefkoch-cdn.de',{path:/^\/rezepte\//,resize:['/crop-960x540/','/crop-240x135/']}],
  ['img.hellofresh.com',{path:/^\/(?:[^/]+\/)?hellofresh_s3\/image\//,resize:['w_960/','w_256/']}],
  ['marleyspoon.com',{path:/^\/media\/recipes\/\d+\/main_photos\//,resize:['/large/','/small/']}]
]);
function recipePhoto(recipe,kind='detail'){
  let photo='';
  try{
    const url=new URL(recipe.image);
    const host=recipePhotoHosts.get(url.hostname);
    if(url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&host?.path.test(url.pathname)){
      if(kind==='thumbnail') url.pathname=url.pathname.replace(...host.resize);
      photo=visualPhoto(url.href);
    }
  }catch { /* An own recipe can have no provider photo. */ }
  const frame='<span class="recipe-photo recipe-photo-'+kind+'" aria-hidden="true">'+visualSprite(mealPicture(recipe.name))+photo+'</span>';
  return kind==='detail'&&photo&&/^https:\/\//i.test(recipe.imageSource??'')
    ?'<div>'+frame+'<small><a href="'+esc(recipe.imageSource)+'" target="_blank" rel="noopener noreferrer">Foto · Serviervorschlag</a></small></div>'
    :frame;
}
const recipeProviders={chefkoch:'Chefkoch',hellofresh:'HelloFresh',marleyspoon:'Marley Spoon'};
const recipeSourceLabel=recipe=>recipeProviders[recipe.provider]??(recipe.own?'Eigenes Rezept':'Wochenkorb');

function externalRecipes(words,day){
  const saved=new Set(Object.values(recipes()).map(recipe=>recipe.source?.match(/rezepte\/(\d+)/)?.[1]));
  const denied=e.requestedIngredients(settings().avoid||'').map(e.normalize);
  const rows=discoveries.filter(row=>!denied.some(word=>e.normalize(row.name+' '+row.tag).includes(word))).filter(row=>!saved.has(row.source.match(/rezepte\/(\d+)/)?.[1]))
    .map(row=>({row,hits:words.filter(word=>e.normalize(row.tag+' '+row.name).includes(e.normalize(word))).length}))
    .filter(result=>!words.length||result.hits).sort((a,b)=>b.hits-a.hits).slice(0,3);
  return rows.length?'<section class="stack"><h3>Bei Chefkoch entdecken</h3>'+rows.map(({row})=>
    '<div class="row">'+recipePhoto(row,'thumbnail')+'<strong class="grow">'+esc(row.name)+'</strong>'
    +action('Importieren','discover-import',JSON.stringify([row.source,day]),'soft')+'</div>').join('')+'</section>':'';
}
function flyerRecipes(){
  if(!flyerSelection) return;
  const {product,book}=flyerSelection, catalog=recipes(), available=stock(), basics=basicSupplies();
  const day=e.today(), portions=settings().portions;
  const avoid=e.requestedIngredients(settings().avoid||'').map(e.normalize);
  const local=e.activeOffers(offerSuggestionSources(day),day).filter(row=>row.store===book.store&&(!book.marketId||book.marketId===row.marketId));
  const results=Object.values(catalog).filter(recipe=>(recipe.ingredients.some(item=>e.sameIngredient(item.name,product.name))||e.matchingIngredients(recipe,[product.name]).length)
    &&!avoid.some(word=>e.normalize(recipe.name+' '+recipe.ingredients.map(item=>item.name).join(' ')).includes(word))).map(recipe=>{
    const needs=e.needsForPlan([{recipe:recipe.id,day,portions}],available,catalog,basics);
    const deals=needs.filter(item=>local.some(row=>e.sameIngredient(item.name,row.name)));
    const other=needs.filter(item=>!deals.includes(item)&&!e.sameIngredient(item.name,product.name));
    return {recipe,deals,other};
  }).sort((a,b)=>a.other.length-b.other.length||b.deals.length-a.deals.length||a.recipe.minutes-b.recipe.minutes);
  const terms=e.normalize(product.name).split(' ').filter(term=>term.length>3);
  modal('Kochen mit '+esc(product.name),'<div class="stack">'+results.slice(0,3).map(({recipe,deals,other})=>
    '<div class="card">'+recipePhoto(recipe,'thumbnail')+'<h3>'+esc(recipe.name)+'</h3><p>'+recipe.minutes+' Min.</p>'
    +(deals.length?'<small>Im Marktangebot · '+esc(deals.map(i=>i.name).join(', '))+'</small>':'')
    +'<p>'+(other.length?'Zusätzlich einkaufen · '+esc(other.map(i=>i.name).join(', ')):'Vorrat und Angebote decken die erfassten Zutaten')+'</p>'
    +action('Rezept ansehen','recipe-open',JSON.stringify([recipe.id,day]))+'</div>').join('')
    +(!results.length?empty('Kein passendes Rezept in deiner Sammlung.'):'')+externalRecipes(terms,day)+'</div>');
}
function swapMeal(day,mode=''){
  const meal=db.get('plan',day), catalog=recipes();
  if(!meal||meal.deleted||meal.cooked||meal.leftover) return;
  const current=plannedRecipe(catalog,meal.recipe), settingsNow=settings();
  const available=stock(), basics=basicSupplies(), offers=planningOffers(), history=purchases();
  const cost=recipe=>e.recipeCosts(recipe,meal.portions,{offers,purchases:history,store:settingsNow.store,day});
  const base=cost(current);
  const denied=e.requestedIngredients(settingsNow.avoid||'').map(e.normalize);
  const listed=Object.values(catalog).filter(r=>r.id!==meal.recipe&&!denied.some(word=>e.normalize([r.name,...r.ingredients.map(i=>i.name)].join(' ')).includes(word)));
  const rows=listed.map(recipe=>{
    const needs=e.needsForPlan([{recipe:recipe.id,day,portions:meal.portions}],available,catalog,basics);
    const price=mode==='cost'?cost(recipe):null;
    const stocked=recipe.ingredients.filter(item=>available.some(row=>row.quantity>0&&(!row.expiry||row.expiry>=day)&&item.unit===row.unit&&e.samePantryIngredient(item.name,row.name))).length;
    return {recipe,needs,price,stocked};
  }).filter(r=>mode==='fast'?r.recipe.minutes<current.minutes:mode==='cost'?base.total!=null&&r.price.total!=null&&r.price.total<base.total&&r.price.missing<=base.missing:mode==='stock'?r.stocked>0:true)
    .sort((a,b)=>mode==='fast'?a.recipe.minutes-b.recipe.minutes:mode==='cost'?a.price.total-b.price.total:b.stocked-a.stocked||a.needs.length-b.needs.length||a.recipe.minutes-b.recipe.minutes);
  modal('Gericht tauschen','<div class="stack"><p>'+esc(current.name)+' · '+date(day)+'</p><div class="actions">'+[['fast','Schneller'],['cost','Günstiger'],['stock','Mit meinem Vorrat']].map(([key,label])=>action(label,'swap-mode',JSON.stringify([day,key]),mode===key?'primary':'soft')).join('')+'</div>'
    +(mode?rows.slice(0,3).map(({recipe,needs,price})=>'<div class="row">'+recipePhoto(recipe,'thumbnail')+'<div class="grow"><strong>'+esc(recipe.name)+'</strong><small>'+recipe.minutes+' Min. · '+(price?'Bekannte Zutatenkosten ca. '+euro(price.total):needs.length+' Zutaten zukaufen')+'</small></div>'+action('Tauschen','swap-apply',JSON.stringify([day,meal.recipe,recipe.id]))+'</div>').join('')||empty('Keine passende Alternative gefunden.'):'')+'</div>');
}
function recipeSearchResults(query,day){
  const catalog=recipes(), requested=e.requestedIngredients(query);
  const ingredientSearch=requested.length>1&&/[,;+]/.test(query);
  const matches=(ingredientSearch?Object.values(catalog).map(recipe=>({recipe,ingredients:e.matchingIngredients(recipe,requested)}))
    .filter(result=>result.ingredients.length):e.searchRecipes(catalog,query).map(recipe=>({recipe,ingredients:[]})))
    .sort((a,b)=>b.ingredients.length-a.ingredients.length||Number(Boolean(b.recipe.own))-Number(Boolean(a.recipe.own))||a.recipe.name.localeCompare(b.recipe.name,'de'));
  return externalRecipes(requested,day)+(matches.length?matches.map(({recipe,ingredients})=>'<div class="recipe-result"><div class="recipe-result-heading">'
    +recipePhoto(recipe,'thumbnail')+'<div><h3>'+esc(recipe.name)+'</h3><small>'
    +recipe.minutes+' Min. · '+recipeSourceLabel(recipe)+'</small>'
    +(ingredients.length?'<small class="matched-ingredients">'+esc(ingredients.join(', '))+'</small>':'')+'</div></div>'
    +action('Ansehen','recipe-open',JSON.stringify([recipe.id,day]),'soft')+'</div>').join(''):empty('Keine passenden Rezepte in deiner Sammlung.'))
    +(query.trim()?'<a class="linkbtn recipe-web" href="https://www.google.com/search?q='+encodeURIComponent(query.trim()+' Rezept')
      +'" rel="noopener noreferrer" target="_blank">Im Web nach Rezepten suchen</a>':'');
}

function recipeLibrary(day=''){
  modal('Rezepte','<div class="stack">'+(day?'<p class="muted">Für '+date(day)+'</p>':'')
    +'<div class="actions">'+action('Chefkoch-Link importieren','recipe-import',day,'primary')
    +action('Eigenes Rezept hinzufügen','recipe-new',day,'soft')+'</div>'
    +'<label>Rezepte oder Zutaten suchen<input id="recipe-search" type="search" placeholder="z. B. Hähnchen, Paprika, Reis" data-day="'+esc(day)+'"></label>'
    +'<div id="recipe-results" class="recipe-results">'+recipeSearchResults('',day)+'</div></div>');
}

function pantryIdeas(requested=[]){
  const {portions,avoid}=settings();
  return e.pantrySuggestions(recipes(),{pantry:stock(),basics:basicSupplies(),portions,avoid,ratings:ratings(),requested});
}
function pantryRecipeResults(requested){
  const matches=pantryIdeas(requested);
  if(!matches.length) return empty(requested.length?'Für diese Zutaten fehlt ein passendes Rezept.':'Trage Vorräte ein oder suche nach Zutaten.')+externalRecipes(requested,e.today());
  const card=({recipe,urgent,available,wanted,missing})=>'<div class="row line">'+recipePhoto(recipe,'thumbnail')
    +'<div class="grow"><strong>'+esc(recipe.name)+'</strong><small>'+recipe.minutes+' Min.</small>'
    +'<small class="matched-ingredients">'+esc((wanted.length?wanted:available).join(', '))+'</small>'
    +(urgent.length?'<small>Zuerst verbrauchen · '+esc(urgent.join(', '))+'</small>':'')
    +'<small>'+(missing.length?'Noch einkaufen · '+esc(missing.map(item=>item.name).join(', ')):'Alle erfassten Mengen vorhanden')+'</small></div>'
    +action('Ansehen','recipe-open',JSON.stringify([recipe.id,e.today()]),'soft')+'</div>';
  return matches.slice(0,3).map(card).join('')+externalRecipes(requested.length?requested:matches[0].available,e.today())+(matches.length>3?'<details class="suggestion-picker"><summary>Weitere Rezepte ('+(matches.length-3)+')</summary>'+matches.slice(3).map(card).join('')+'</details>':'');
}
function suggestPantryRecipes(stockId=''){
  const day=e.today(), selected=db.get('pantry',stockId)?.name??'';
  const names=[...new Set(stock().filter(row=>row.quantity>0&&(!row.expiry||row.expiry>=day)).map(row=>row.name))]
    .sort((a,b)=>a.localeCompare(b,'de'));
  modal('Rezepte aus dem Vorrat','<div class="stack" id="recipe-suggestions">'
    +field('Zutaten kombinieren','wanted','','search','maxlength="200" placeholder="z. B. Hähnchen, Paprika, Reis"')
    +(names.length?'<details class="suggestion-picker"'+(selected?' open':'')+'><summary>Aus dem Vorrat auswählen</summary>'
      +'<div class="recipe-pantry">'+names.map(name=>'<label><input type="checkbox" name="wanted-stock" value="'+esc(name)+'"'
        +(name===selected?' checked':'')+'>'+productVisual({name},'chip')+esc(name)+'</label>').join('')+'</div></details>':'')
    +'<div id="suggestion-results" class="stack">'+pantryRecipeResults(selected?[selected]:[])+'</div></div>');
}
function offerSuggestionSources(day){
  const flyers=availableBrochures().filter(book=>book.store==='Lidl'&&book.start<=day&&day<=book.end)
    .flatMap(book=>book.pages.flatMap((page,index)=>(page.products??[]).map(product=>({
      name:product.name,store:book.store,marketId:book.marketId,marketName:book.title,
      start:product.availableFrom??book.start,end:book.end,priceUnverified:true,bookId:book.id,pageIndex:index,
      flyerCrop:{...flyerProductCrop(product),source:page.image}
    }))));
  return regionalBranches(e.activeOffers([...planningOffers(),...flyers],day));
}
function offerRecipeResults(form){
  const day=form.elements.day.value, chosenStore=form.elements.store.value;
  const {portions,effort,avoid,store}=settings();
  const requested=e.requestedIngredients(form.elements.wanted.value);
  const offers=offerSuggestionSources(day).filter(offer=>!chosenStore||offer.store===chosenStore);
  const matches=e.recipeOfferSuggestions(recipes(),{offers,day,portions,effort,avoid,ratings:ratings(),
    pantry:stock(),basics:basicSupplies(),requested,preferredStore:store});
  if(!matches.length){
    if(!offersLoaded||!brochuresLoaded) return empty('Angebote werden geladen …');
    return empty(requested.length?'Für diese Zutaten passen hier keine Angebote.':'Für diesen Tag und Markt gibt es gerade keine passenden Rezepte.')
      +(!offerRegion()?action('Region wählen','markets','','soft'):'')+externalRecipes(requested,day);
  }
  const card=({recipe,wanted,deals,missing,market,total})=>{
    const marketName=market.marketName??(market.edition?'ALDI '+market.edition:market.store);
    const dealLabel=deals.every(({offer})=>offer.bookId)?' Prospekttreffer':deals.length===1?' Angebot':' Angebote';
    const details=deals.map(({items,offer,packs,total})=>{
      const packPrice=Number.isFinite(offer.price)&&offer.size>0?euro(offer.price)+' / '+metric(offer.size,offer.unit):'';
      const cost=packs===null
        ?packPrice?packPrice+' · Menge prüfen':'Preis und Gültigkeit im Prospekt prüfen'
        :packs===1?packPrice:packs+' × '+metric(offer.size,offer.unit)+' · '+euro(total);
      return '<div class="row recipe-deal-line">'+productVisual(offer,'chip')+'<div class="grow"><strong>'+esc(items.map(item=>item.name).join(', '))+'</strong>'
        +'<small>'+esc(offer.name)+'</small><small>'+cost+'</small></div>'
        +(offer.bookId?action('S. '+(offer.pageIndex+1),'recipe-flyer',JSON.stringify([offer.bookId,offer.pageIndex]),'soft'):'')+'</div>';
    }).join('');
    return '<article class="card recipe-deal-card"><div class="recipe-result-heading">'+recipePhoto(recipe,'thumbnail')+'<div>'
      +'<h3>'+esc(recipe.name)+'</h3><small>'+recipe.minutes+' Min. · '+portions+' Portionen</small></div></div>'
      +'<div><strong>'+esc(marketName)+'</strong> <small>· '+deals.length+dealLabel+'</small>'
      +'<p class="matched-ingredients">'+esc(deals.flatMap(deal=>deal.items.map(item=>item.name)).join(', '))+'</p>'
      +(wanted.length?'<small>Passt zu '+esc(wanted.join(', '))+'</small>':'')+'</div>'
      +'<details class="suggestion-picker"><summary>'
      +(total===null?'Angebote ansehen':'Angebotspackungen · '+euro(total))+'</summary>'+details+'</details>'
      +(missing.length?'<small>Weiterer Einkauf · '+esc(missing.map(item=>item.name).join(', '))+'</small>':'')
      +action('Rezept ansehen','recipe-open',JSON.stringify([recipe.id,day]),'soft')+'</article>';
  };
  return matches.slice(0,4).map(card).join('')+externalRecipes(requested.length?requested:matches[0].deals.flatMap(d=>d.items.map(i=>i.name)),day)+(matches.length>4
    ?'<details class="suggestion-picker"><summary>Weitere Rezepte ('+(matches.length-4)+')</summary><div class="stack">'
      +matches.slice(4).map(card).join('')+'</div></details>':'');
}
function suggestOfferRecipes(start=''){
  const today=e.today();
  const dates=Array.from({length:8},(_,i)=>e.shift(today,i));
  const day=dates.includes(start)?start:today;
  const stores=[['','Alle Märkte'],...e.stores.map(store=>[store,store==='Aldi'?'ALDI':store==='Edeka'?'EDEKA':store])];
  modal('Rezepte zu Angeboten','<form id="offer-recipe-filters" class="stack"><div class="formgrid">'
    +'<label>Markt<select name="store">'+stores.map(([value,label])=>'<option value="'+esc(value)+'"'
      +(route==='angebote'&&(showOfferArticles()?offerStore:brochureStore)===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'
    +'<label>Einkaufstag<select name="day">'+dates.map(value=>'<option value="'+value+'"'+(value===day?' selected':'')+'>'
      +(value===today?'Heute':date(value,{weekday:'short',day:'numeric',month:'numeric'}))+'</option>').join('')+'</select></label></div>'
    +field('Zutaten kombinieren','wanted','','search','maxlength="200" placeholder="z. B. Hähnchen, Paprika, Reis"')
    +'</form><div id="offer-recipe-results" class="stack" aria-live="polite"></div>');
  refreshOfferRecipeResults();
}
function refreshOfferRecipeResults(){
  const filters=$('offer-recipe-filters');
  if(dialog.open&&filters) $('offer-recipe-results').innerHTML=offerRecipeResults(filters);
}
function pantryChoices(recipe,selected=[]){
  const ingredients=new Map(recipe.ingredients.filter(item=>!item.unmeasured).map(item=>[e.normalize(item.name)+'|'+item.unit,item.name]));
  return ingredients.size?'<fieldset class="recipe-pantry"><legend>Schon da</legend>'+[...ingredients].map(([key,name])=>
    '<label><input type="checkbox" name="on-hand" value="'+esc(key)+'"'+(selected.includes(key)?' checked':'')+'>'+productVisual({name},'chip')+esc(name)+'</label>'
  ).join('')+'</fieldset>':'';
}
function recipeImportForm(day){
  modal('Chefkoch-Rezept importieren','<form id="chefkoch-import" data-day="'+esc(day)+'">'
    +field('Chefkoch-Rezeptlink','link','','url','maxlength="1600" placeholder="https://www.chefkoch.de/rezepte/…" required')
    +button('Rezept laden')+'<p id="recipe-status" role="status"></p></form>'
    +action('Zur Rezeptsammlung','recipe-library',day,'linkbtn'));
}

function customRecipeForm(day,draft=null){
  importedRecipe=draft;
  const row=draft??{};
  modal(draft?'Chefkoch-Rezept prüfen':'Eigenes Rezept hinzufügen',
    (draft?recipePhoto(row)+'<p class="muted">Quelle · Chefkoch'+(row.author?' · '+esc(row.author):'')+'</p>':'')
    +'<form id="custom-recipe" data-day="'+esc(day)+'" data-imported="'+Boolean(draft)+'">'
    +field('Rezeptname','name',row.name??'','text','maxlength="100" required')
    +'<div class="formgrid">'+field('Portionen im Rezept','servings',draft?(row.servings??''):4,'number','min="1" max="24" step=".5" required')
    +field('Kochzeit in Minuten','minutes',draft?(row.minutes??''):25,'number','min="1" max="1440" required')+'</div>'
    +'<label>Zutaten mit Menge und Einheit<textarea name="ingredients" maxlength="12000" required placeholder="250 g Nudeln&#10;400 ml passierte Tomaten&#10;2 Stück Zwiebeln">'+esc(row.ingredients??'')+'</textarea></label>'
    +(draft?'<small>Angaben wie „etwas Salz“ bleiben im Rezept und werden beim Einkauf nicht mit einer Menge angesetzt.</small>':'')
    +'<label>Zubereitung<textarea name="instructions" maxlength="20000" required>'+esc(row.instructions??'')+'</textarea></label>'
    +field(draft?'Quelle':'Rezeptlink (optional)','source',row.source??'','url','maxlength="900" placeholder="https://"'+(draft?' readonly':''))
    +button('Rezept speichern')+'<p id="recipe-status" role="status"></p></form>');
}

function recipeReplaceHint(day){
  const meal=db.get('plan',day), recipe=plannedRecipe(recipes(),meal?.recipe);
  return recipe?esc(meal.cooked?'An diesem Tag ist das Gericht bereits als gekocht markiert.':'Ersetzt '+recipe.name+' an diesem Tag.'):'';
}
function recipeIngredientsAndCosts(recipe,portions,day){
  const store=settings().store;
  const priceDay=day>e.today()?day:e.today();
  const {lines,total,missing}=e.recipeCosts(recipe,portions,{offers:planningOffers(),purchases:purchases(),store,day:priceDay});
  const originalPortions=portions===(recipe.servings??4);
  const summary=total==null?'Keine Preisangaben verfügbar.':missing
    ?'Bekannte Zutatenkosten ca. '+euro(total)+' · '+missing+' ohne Preis'
    :'Ca. '+euro(total)+' gesamt · '+euro(e.roundPrice(total/portions))+' pro Portion';
  return '<div class="card stack"><h3>Zutatenkosten</h3><p>'+summary+'</p>'
    +(total!=null?'<small>Anteilig für die verwendeten Mengen.</small>':'')
    +(!offersLoaded?'<small>Angebote werden geladen …</small>':store==='Aldi'&&!selectedAldiEdition()
      ?action('ALDI Nord oder Süd wählen','markets','','linkbtn'):'')
    +'</div><div class="table">'+recipe.ingredients.map((item,index)=>{
      const {quantity,price,source,store:priceStore,discount}=lines[index];
      const original=originalPortions&&item.original;
      const priceSource=source==='offer'?'Angebot · '+priceStore:source==='purchase'?'Letzter Kauf · '+priceStore:'Richtpreis';
      return '<div class="row line ingredient-line">'+productVisual(item)+'<div class="grow">'+esc(original||item.name)+(price==null?'':'<small>'+esc(priceSource)+'</small>')+discountMarkup(discount)+'</div>'
        +(item.unmeasured||original?'':'<strong>'+metric(quantity,item.measure??item.unit)+'</strong>')
        +'<small class="price">'+(price==null?'Preis offen':euro(price))+'</small></div>';
    }).join('')+'</div>';
}
function renderRecipe(mealId,choice,day=''){
  const meal=mealId?db.get('plan',mealId):null;
  const catalog=recipes();
  const recipe=mealId?plannedRecipe(catalog,meal?.recipe):catalog[choice];
  if(!recipe) return;
  const portions=meal?.portions??settings().portions;
  const initialDay=day||[e.today(),weekStart(viewWeek)].sort().at(-1);
  const source=recipe.source&&/^https?:\/\//i.test(recipe.source)?'<a href="'+esc(recipe.source)+'" target="_blank" rel="noopener noreferrer">Rezeptquelle öffnen</a>':'';
  modal(esc(recipe.name),'<div class="stack">'+recipePhoto(recipe)+'<p class="muted">'+recipe.minutes+' Min. · '+recipeSourceLabel(recipe)
   +(recipe.author?' · '+esc(recipe.author):'')+'</p>'
   +(meal?.leftover?'<p>Das bereits gekochte Essen aufwärmen. Die Zutatenkosten sind beim ursprünglichen Gericht enthalten.</p>'
     :'<div id="recipe-ingredients-costs" class="stack">'+recipeIngredientsAndCosts(recipe,portions,meal?.day??initialDay)+'</div>'
     +'<p class="detail">'+esc(recipe.instructions)+'</p>'+source)
   +'<div class="actions">'+action('👍 Gefällt mir','rating-up',recipe.id,db.get('rating',voteId(recipe.id))?.value===1?'primary':'')
   +action('👎 Weniger davon','rating-down',recipe.id,db.get('rating',voteId(recipe.id))?.value===-1?'primary':'')
   +(meal&&!meal.leftover&&!meal.cooked?action('Gekocht · Vorrat abbuchen','cooked',mealId):'')+'</div>'
   +(meal&&!meal.leftover&&!meal.cooked?'<form id="recipe-pantry" data-day="'+esc(meal.day)+'">'
     +pantryChoices(recipe,meal.onHand)+button('Vorratsauswahl speichern')+'</form>':'')
   +(!meal?'<form id="recipe-assign" data-recipe="'+esc(recipe.id)+'"><div class="formgrid">'
     +field('Tag','day',initialDay,'date','required')+field('Portionen','portions',settings().portions,'number','min="1" max="24" step=".5" required')
     +'</div>'+pantryChoices(recipe)+'<p class="muted" id="recipe-replace">'+recipeReplaceHint(initialDay)+'</p>'
     +button('In den Wochenplan')+'<p id="recipe-status" role="status"></p></form>'
     +action('Zur Rezeptsammlung','recipe-library',day,'linkbtn'):'')+'</div>');
  const costs=$('recipe-ingredients-costs'), assignment=$('recipe-assign');
  const updateCosts=()=>{
    const portionInput=assignment?.elements.portions;
    const dayInput=assignment?.elements.day;
    if(assignment&&(!portionInput.validity.valid||!dayInput.validity.valid)) return;
    costs.innerHTML=recipeIngredientsAndCosts(recipe,portionInput?.valueAsNumber??portions,dayInput?.value??meal?.day??initialDay);
  };
  costs?.addEventListener('offers-updated',updateCosts);
  assignment?.addEventListener('input',event=>{
    if(event.target.name==='portions'||event.target.name==='day') updateCosts();
  });
}
function capture(type,start) {
  const names={receipt:'Kassenzettel',daycare:'Kita-Speiseplan',barcode:'Barcode scannen'};
  const group=type==='daycare'?'':groupForAdd();
  const description={receipt:'Erkannte Artikel und Preise',daycare:'Erkannte Gerichte ab Montag',barcode:'Barcode-Nummer'};
  const hints={receipt:'Eine Zeile je Artikel, z. B. Milch 1,29',daycare:'Eine Zeile je Tag',barcode:'8 bis 14 Ziffern'};
  modal(names[type],'<div class="stack">'+(group?'<p class="muted">Liste '+esc(groupName(group))+'</p>':'')
    +'<label>Foto aufnehmen oder auswählen<input id="capture-file" data-type="'+type+'" type="file" accept="image/*" capture="environment"></label><p id="capture-status" role="status" class="muted"></p><form id="capture-form" data-type="'+type+'"'+shoppingTarget(group)+'>'
    +(type==='daycare'?field('Montag der Kita-Woche','start',start||weekStart(e.today()),'date','required'):type==='receipt'?field('Kaufdatum','day',e.today(),'date','required max="'+e.today()+'"')+select('Markt','store',e.stores,storeForQuickAdd()):'')
    +'<label>'+description[type]+(type==='barcode'?'<input id="capture-text" name="text" type="text" inputmode="numeric" pattern="[0-9]{8,14}" placeholder="'+hints[type]+'" required>':'<textarea id="capture-text" name="text" placeholder="'+hints[type]+'" required></textarea>')+'</label>'
    +(type==='barcode'?button('Produkt suchen'):button(type==='receipt'?'Artikel prüfen':'Speiseplan übernehmen'))+'</form></div>');
}
async function receiptReview(data,group) {
  const scope=shoppingScope(), sourceForm=$('capture-form');
  const {rows,total,sum,balanced}=e.parseReceipt(data.text);
  if(!rows.length) throw Error('Keine Preiszeilen gefunden. Ergänze pro Zeile einen Artikel mit Preis.');
  const fingerprint=JSON.stringify([group,data.day,data.store,rows.map(row=>[e.normalize(row.name),Math.round(row.price*100)])]);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fingerprint));
  const receiptId='receipt:'+Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
  if(!dialog.open||!sourceForm.isConnected) return;
  assertShoppingTarget(scope,group);
  if(db.get('settings',receiptId)?.complete) throw Error('Dieser Bon wurde bereits verbucht.');
  const grouped=new Map();
  for(const row of rows){
    const key=e.normalize(row.name)+'|'+row.price;
    const line=grouped.get(key)??{...row,count:0};
    line.count++;
    grouped.set(key,line);
  }
  const eligible=items(group).filter(item=>item.store===data.store&&!item.receiptId);
  modal('Kassenzettel prüfen','<form id="receipt-review" data-receipt="'+receiptId+'" data-day="'+esc(data.day)+'" data-store="'+esc(data.store)+'"'+shoppingTarget(group)+'>'
    +'<p>'+esc(data.store)+' · '+date(data.day)+(group?' · '+esc(groupName(group)):'')+'</p>'
    +'<p role="status">'+rows.length+' erkannte Positionen · '+euro(sum)+(total===null?'':balanced?' · Bonsumme stimmt überein':' · Bonsumme '+euro(total)+' – bitte prüfen')+'</p>'
    +[...grouped.values()].map((row,i)=>{
      const candidates=eligible.filter(item=>e.sameIngredient(item.name,row.name)||e.sameIngredient(row.name,item.name));
      const match=candidates.length===1?candidates[0]:null;
      return '<div class="card stack"><div class="row spread">'+productVisual({...row,store:data.store},'medium')
    +'<label class="receipt-keep"><input type="checkbox" name="keep'+i+'" checked> Übernehmen</label></div>'
    +'<label>Einkaufsliste<select name="match'+i+'"><option value="">Zusätzlicher Artikel</option>'+eligible.map(item=>'<option value="'+esc(item.id)+'"'+(match?.id===item.id?' selected':'')+'>'+esc(item.name)+' · '+metric(item.quantity,item.unit)+'</option>').join('')+'</select></label>'
    +(match?'<small>'+esc(match.name)+' auf der Liste · '+row.count+' × auf dem Bon</small>':'')
    +field('Artikel','name'+i,row.name,'text','maxlength="100"')+'<div class="formgrid">'+field('Zeilenbetrag (€)','price'+i,e.roundPrice(row.price*row.count),'number','min="0" step=".01" required')
    +field('Menge','quantity'+i,row.count*(match?.packSize||1),'number',numeric)+select('Einheit','unit'+i,units,match?.packSize?match.unit:'Stk')+(group?'':field('Haltbar bis','expiry'+i,'','date'))+'</div></div>';}).join('')
    +button(group?'Für '+esc(groupName(group))+' speichern':'Kauf und Vorrat speichern')+'</form>');
}
function planShopping(start,through=e.shift(start,6)){
  const s=settings();
  const prefix=start+'|';
  const rows=items();
  const manual=rows.filter(item=>!item.planKey&&!item.done);
  const purchased=rows.filter(item=>item.done&&!item.receiptId&&item.planKey?.startsWith(prefix));
  const booked=weekSpend(start)+manual.reduce((sum,item)=>sum+(listPrice(item).price??0),0);
  const plan=meals().filter(meal=>meal.day>=start&&meal.day<=through&&!meal.cooked);
  const needs=e.withRecentPrices(e.needsForPlan(plan,[...stock(),...manual,...purchased],recipes(),basicSupplies()),purchases(),s.store);
  const result=e.optimize(needs,planningOffers(),Math.max(0,s.budget-booked),s.maxStores,s.store,start>e.today()?start:e.today());
  return {result,booked,rows};
}
function syncPlanShopping(start){
  const {result,rows}=planShopping(start);
  const weekly=rows.filter(item=>item.planKey?.startsWith(start+'|'));
  const next=new Map();
  for(const line of result.lines){
    const planKey=start+'|'+e.normalize(line.name)+'|'+line.unit;
    const existing=weekly.find(item=>item.planKey===planKey&&!item.done);
    let id=existing?.id??planKey;
    if(!existing){
      let suffix=0;
      while(weekly.some(item=>item.id===id)) id=planKey+'|'+(++suffix);
    }
    const offerImage=offers.find(offer=>offer.id===line.offerId)?.image??brochureOffers.find(offer=>offer.id===line.offerId)?.image;
    next.set(id,{...line,planKey,done:false,...(offerImage?{offerImage}:{})});
  }
  for(const row of weekly) if(!row.done&&!next.has(row.id)) db.remove('list',row.id);
  for(const [id,row] of next) if(JSON.stringify(db.get('list',id))!==JSON.stringify(row)) db.put('list',id,row);
}
function refreshPlannedShopping(){
  const weeks=new Set(meals().filter(meal=>!meal.cooked&&meal.day>=weekStart(e.today())).map(meal=>weekStart(meal.day)));
  for(const start of weeks) syncPlanShopping(start);
}
function optimize(start){
  const s=settings();
  const scope=shoppingScope();
  const {result,booked,rows}=planShopping(start);
  modal('Einkaufsvorschlag','<div class="stack"><p>'+result.count+' Märkte · ca. '+euro(result.total)+' für Artikel mit Preis</p>'+(!selectedAldiEdition()&&offers.some(o=>o.edition)?'<p>Wähle <a href="'+esc(offerPageHash(true))+'" data-action="open-offers">ALDI Nord oder Süd</a>, damit passende Angebote in die Berechnung einfließen.</p>':'')+(result.lines.some(line=>line.price==null)?'<p class="muted">Bei einigen Zutaten fehlt noch ein Preis.</p>':'')+(booked+result.total>s.budget?'<p>Mit vorhandenen Artikeln liegt der geschätzte Einkauf über dem Wochenbudget.</p>':'')
    +(result.lines.length?result.lines.map(l=>'<div class="row line">'+productVisual({...l,name:l.offerName??l.name})+'<div class="grow"><strong>'+esc(l.name)+'</strong><small>'+esc(l.store)+' · '+(l.offerId||l.pack!=null?l.packs+' Packung(en), ':'')+metric(l.quantity,l.unit)+(l.price==null?'':l.estimate?' · Schätzpreis':' · Angebot'+(l.offerEdition?' ALDI '+esc(l.offerEdition):'')+(l.offerName!==l.name?' · '+esc(l.offerName):''))+'</small></div><span>'+(l.price==null?'Preis offen':euro(l.price))+'</span></div>').join(''):empty('Für diese Tage fehlen keine Zutaten.'))
    +(result.lines.length||rows.some(row=>!row.done&&row.planKey?.startsWith(start+'|'))?action('Familienliste aktualisieren','apply-opt','','primary'):'')
    +action('Grundzutaten prüfen','basic-pantry','','linkbtn')+'</div>');
  dialog.querySelector('[data-action="apply-opt"]')?.addEventListener('click',()=>{
    if(scope!==shoppingScope()){
      dialog.close();toast('Die Familie wurde gewechselt. Berechne den Einkauf erneut.');return;
    }
    syncPlanShopping(start);
    selectGroup('');dialog.close();location.hash='einkauf';render();toast('Familienliste aktualisiert');
  });
}
function add(name,extra={},{announce=true,groupId=groupForAdd()}={}) {
  name=name.trim().slice(0,100);
  if(!name) return;
  const normalized=e.normalize(name);
  const dept=productDepartment(name);
  const store=storeForQuickAdd();
  const market=settings().markets?.[store]?.id;
  const matches=regionalOffers().filter(offer=>offer.store===store&&offer.start<=e.today()&&offer.end>=e.today()&&
    (!market||!offer.marketId||offer.marketId===market)&&e.normalize(offer.name)===normalized&&Number.isFinite(offer.price)&&offer.size>0);
  const offer=Object.keys(extra).length===0&&matches.length===1?matches[0]:null;
  const row=listPrice({name,quantity:1,unit:'Stk',store,dept,done:false,
    ...(offer?{store:offer.store,quantity:offer.size,unit:offer.unit,price:offer.price,packSize:offer.size,
      offerId:offer.id,offerImage:offer.image,estimate:Boolean(offer.priceUnverified||offer.condition)}:{}),...extra,...(groupId?{groupId}:{})});
  const matching=items(groupId).filter(item=>item.store===row.store&&item.unit===row.unit&&e.normalize(item.name)===normalized&&(!row.offerId||item.offerId===row.offerId||(!item.offerId&&!Number.isFinite(item.price)&&item.quantity===row.quantity)));
  const current=matching.find(item=>!item.done);
  if(current){
    const previous=db.get('list',current.id);
    if(!Number.isFinite(current.price)&&Number.isFinite(row.price)&&current.quantity===row.quantity){
      const priced={...previous,price:row.price,estimate:row.estimate,
        ...(row.packSize?{packSize:row.packSize}:{}),
        ...(row.offerId?{offerId:row.offerId,offerEdition:row.offerEdition,offerImage:row.offerImage,availableFrom:row.availableFrom}:{}),
        ...(row.flyerCrop?{flyerCrop:row.flyerCrop}:{}),...(row.barcodeImage?{barcodeImage:row.barcodeImage}:{})};
      db.put('list',current.id,priced);
      if(announce) toast('Preis für '+name+' übernommen');
      return {id:current.id,previous};
    }
    if(row.barcodeImage&&!current.barcodeImage){
      db.put('list',current.id,{...previous,barcodeImage:row.barcodeImage});
      if(announce) toast('Bild für '+name+' übernommen');
      return {id:current.id,previous};
    }
    toast(name+' steht bereits auf der Liste');
    return;
  }
  if(route==='einkauf') document.activeElement?.blur();
  const id=matching[0]?.id??db.uid();
  const previous=db.get('list',id);
  db.put('list',id,row);
  if(announce) toast(name+' hinzugefügt');
  return {id,previous};
}
function voice() {
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  modal('Artikel diktieren','<form id="voice-form"'+shoppingTarget(groupForAdd())+'>'+field('Artikel','name','','text','maxlength="100" required')+'<p id="voice-status" class="muted">Du kannst auch die Diktierfunktion der iPhone-Tastatur verwenden.</p>'+button('Hinzufügen')+'</form>');
  if(!Recognition) return;
  const recognition=new Recognition();
  recognition.lang='de-DE';
  recognition.onresult=event=>{ const input=dialog.querySelector('#voice-form input'); if(input) input.value=event.results[0][0].transcript; };
  recognition.onerror=()=>{const status=$('voice-status'); if(status) status.textContent='Spracheingabe gerade nicht verfügbar. Die Tastatur bleibt verfügbar.';};
  dialog.addEventListener('close',()=>recognition.abort(),{once:true});
  try {recognition.start();} catch { /* Keep keyboard dictation available. */ }
}
function restockReply(name,level) {
  const ranges=[2,4,7,10,14];
  db.put('question',e.normalize(name),{name,level,until:e.shift(e.today(),ranges[level-1])});
}
main.addEventListener('input',event=>{
  if(route!=='einkauf'||event.target.form?.id!=='quick') return;
  const suggestions=$('product-suggestions');
  if(suggestions) {
    const query=event.target.value.trim();
    suggestions.hidden=!query;
    suggestions.innerHTML=query?productSuggestions(query):'';
  }
});
main.addEventListener('change',event=>{
  if(event.target.id!=='shopping-store') return;
  shoppingStore=event.target.value;
  if(shopping) shareShopping(true);
  showDone=false;
  if(undoItem) clearToast();
  event.target.blur();
  render();
  $('shopping-store')?.focus({preventScroll:true});
});
main.addEventListener('submit',event=>{
  if(event.target.id==='offer-search'){
    event.preventDefault();
    offerQuery=String(new FormData(event.target).get('query')??'').trim();
    document.activeElement?.blur();
    render();
    return;
  }
  if(event.target.id!=='quick') return;
  event.preventDefault();
  const name=new FormData(event.target).get('name');
  event.target.reset();
  document.activeElement?.blur();
  add(name);
});
document.addEventListener('click',async event=>{
  const el=event.target.closest('[data-action]');
  for(const menu of main.querySelectorAll('.action-menu[open]')){
    if(el||!menu.contains(event.target)) menu.open=false;
  }
  if(!el) return;
  const {action:task,id}=el.dataset;
  try {
    if(task==='close') dialog.close();
    if(task==='account') account();
    if(task==='markets') marketDialog();
    if(task==='locate') await findMarkets('');
    if(task==='apply-region'){
      const saved=db.get('settings','family')??{};
      const edition=nearby.find(row=>row.chain==='Aldi'&&row.postcode===id&&row.edition)?.edition||(regionHint===id?editionHint:'');
      regionHint='';editionHint='';offerMarket='';
      db.put('settings','family',{...saved,region:id,...(edition?{aldiEdition:edition}:{})});
      dialog.close();location.hash=offerPageHash(route==='angebote'&&showOfferArticles());
    }
    if(task==='select-market'){
      const row=nearby.find(market=>market.id===id);
      if(row){
        const saved=db.get('settings','family')??{};
        const {id,chain,name,edition,postcode,city,address}=row;
        const branch={id,chain,name,edition,postcode,city,address};
        const chosenEdition=edition||(postcode===offerRegion()?selectedAldiEdition():'');
        regionHint='';editionHint='';offerMarket='';
        db.put('settings','family',{...saved,store:chain,region:postcode||saved.region||'',markets:{...saved.markets,[chain]:branch},...(chosenEdition?{aldiEdition:chosenEdition}:{})});
        marketStatus=row.name+' ausgewählt. Artikel ohne Marktzuordnung gehen standardmäßig auf diesen Markt.';
        marketDialog();
      }
    }
    if(['auth-login','auth-signup','auth-reset'].includes(task)){
      authForm(task.slice(5),dialog.querySelector('input[name="email"]')?.value||id);
    }
    if(task==='auth-social'){
      const status=$('auth-status');
      const controls=Array.from(el.closest('[data-social-auth]').querySelectorAll('button'));
      const disabled=controls.map(button=>button.disabled);
      controls.forEach(button=>{button.disabled=true;});
      sessionStorage.setItem(socialReturnKey,'1');
      if(status) status.textContent='Du wirst zur Anmeldung weitergeleitet …';
      try {await db.loginWithProvider(id);}
      catch(error){
        sessionStorage.removeItem(socialReturnKey);
        if(status) status.textContent=error.message;
        controls.forEach((button,i)=>{button.disabled=disabled[i];});
      }
    }
    if(task==='auth-resend'){
      el.disabled=true;
      try {
        await db.emailAction(id,'resend');
        const feedback=$('auth-status');
        if(feedback&&dialog.contains(el)) feedback.textContent='Eine neue Bestätigungs-E-Mail wurde angefordert.';
      } catch(error){
        const feedback=$('auth-status');
        if(feedback&&dialog.contains(el)) feedback.textContent=error.message;
      }
      finally {el.disabled=false;}
    }
    if(task==='family-shop'){selectGroup('');location.hash='einkauf';render();shopping=true;shoppingStore='';showDone=false;shareShopping(true);render();}
    if(task==='shopping'){
      shopping=!shopping;showDone=false;shareShopping(shopping);render();
      if(!shopping) modal('Einkauf abschließen','<div class="stack">'+action('Bon mit Liste abgleichen','receipt','','primary')+action('Ohne Bon beenden','close')+'</div>');
    }
    if(task==='trip-store') modal('Wo kaufst du ein?','<div class="stack">'+e.stores.map(store=>action(store,'trip-select',store,store===storeForQuickAdd()?'primary':'soft')).join('')+'</div>');
    if(task==='trip-select'){shoppingStore=id;shareShopping(true);dialog.close();render();}
    if(task==='active-add'){
      const trip=db.get('settings',id);
      if(!trip||trip.deleted||trip.until<=Date.now()) throw Error('Dieser Einkauf ist beendet.');
      assertShoppingTarget(shoppingScope(),trip.group);
      modal('Artikel ergänzen','<form id="trip-add" data-store="'+esc(trip.store)+'"'+shoppingTarget(trip.group)+'><p>Liste '+esc(groupName(trip.group))+' · '+esc(trip.store)+'</p>'+field('Artikel','name','','text','required maxlength="100"')+button('Auf die Liste')+'</form>');
    }
    if(task==='choose-group') groupPicker();
    if(task==='select-group'||task==='family-list'){
      if(shopping) shareShopping(false);
      assertShoppingTarget(shoppingScope(),id);
      selectGroup(id);
      if(dialog.open) dialog.close();
      if(task==='family-list') location.hash='einkauf';
      render();
      main.querySelector('[data-action="choose-group"]')?.focus({preventScroll:true});
    }
    if(task==='group-edit') editGroup(id);
    if(task==='group-archive'){
      const form=$('shopping-group');
      const row=groupRow(id);
      if(!form||!row||row.deleted||row.archived) return;
      assertShoppingTarget(form.dataset.scope,id);
      if(activeGroup()===id) selectGroup('');
      db.put('settings',id,{...row,archived:true});
      groupPicker();
      toast('Gruppe archiviert');
    }
    if(task==='group-restore'){
      const row=groupRow(id);
      if(!row?.archived||row.deleted) return;
      db.put('settings',id,{...row,archived:false});
      selectGroup(id);dialog.close();render();toast('Gruppe geöffnet');
    }
    if(task==='basic-pantry') editBasics();
    if(task==='show-done'){showDone=!showDone;render();}
    if(task==='quick-product') add(id);
    if(task==='pinned-articles') pinnedArticles();
    if(task==='basic-add'){add(id);pinnedArticles();}
    if(task==='quantity-step'&&el.form?.id==='edit') adjustEditQuantity(el.form,Number(id));
    if(task==='shopping-budget'){
      const group=activeGroup(), {sum,spent,budget}=shoppingBudget(group);
      modal(group?'Ausgaben · '+esc(groupName(group)):'Wochenbudget','<div class="list-budget stack">'
        +'<div class="row"><span>Erfasst</span><strong>'+euro(spent)+'</strong></div>'
        +'<div class="row"><span>Geplant</span><strong>'+euro(sum)+'</strong></div>'
        +(!group?'<div class="row"><span>Wochenbudget</span><strong>'+euro(budget)+'</strong></div>'
          +(spent+sum>budget?'<p class="budget-warning">Budget überschritten</p>':''):'')+'</div>');
    }
    if(task==='manage-basics') manageBasics();
    if(task==='unpin-basic'){
      const index=groceryBasics.indexOf(id);
      saveBasics(groceryBasics.filter(name=>name!==id));
      manageBasics();
      const remaining=dialog.querySelectorAll('[data-action="unpin-basic"]');
      remaining[Math.min(index,remaining.length-1)]?.focus();
    }
    if(task==='pin-list-basic'){
      const row=db.get('list',id);
      if(row&&pinBasic(row.name)){
        dialog.close();
        toast(row.name+' angeheftet');
        main.querySelector('.grocery-add .action-menu summary')?.focus();
      }
    }
    if(task==='toggle'){
      const item=db.get('list',id);
      if(!item||item.deleted) return;
      const updated={...item,done:!item.done};
      if(updated.done) updated.checkedAt=new Date().toISOString();
      else delete updated.checkedAt;
      db.put('list',id,updated);
      if((route==='einkauf'||route==='heute')&&updated.done){
        undoItem={id,checkedAt:updated.checkedAt};
        toast(item.name+' im Korb','undo-item');
      }else if(undoItem?.id===id) clearToast();
      main.querySelector('[data-action="toggle"][data-id="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
    }
    if(task==='undo-item'&&undoItem){
      const {id,checkedAt}=undoItem;
      clearToast();
      const item=db.get('list',id);
      if((route==='einkauf'||route==='heute')&&item?.done&&!item.deleted&&item.checkedAt===checkedAt){
        const updated={...item,done:false};
        delete updated.checkedAt;
        db.put('list',id,updated);
        main.querySelector('[data-action="toggle"][data-id="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
      }
    }
    if(task==='open-offers'){dialog.close();offerStore='Aldi';offerMarket='';}
    if(task==='save-plan'&&pendingPlan){
      const {start,plan}=pendingPlan;
      pendingPlan=null;
      plan.forEach(meal=>{if(!db.get('plan',meal.day)?.recipe) db.put('plan',meal.day,meal);});
      syncPlanShopping(start);
      viewWeek=start;location.hash='plan';dialog.close();render();toast('Wochenplan und Einkaufsliste aktualisiert');
    }
    if(task==='edit-list') edit('list',id);
    if(task==='edit-stock') edit('pantry',id);
    if(task==='flyer-recipes') flyerRecipes();
    if(task==='swap-meal') swapMeal(id);
    if(task==='swap-mode') swapMeal(...JSON.parse(id));
    if(task==='swap-apply'){
      const [day,old,recipe]=JSON.parse(id), meal=db.get('plan',day);
      if(!meal||meal.deleted||meal.cooked||meal.recipe!==old) throw Error('Der Plan wurde inzwischen geändert.');
      const next=db.get('plan',e.shift(day,1));
      if(next?.leftover&&!next.cooked&&next.recipe===old) db.put('plan',next.day,{...next,leftover:false});
      db.put('plan',day,{...meal,recipe,onHand:[],portions:next?.leftover&&next.recipe===old?Math.max(.5,meal.portions-next.portions):meal.portions});
      syncPlanShopping(weekStart(day));
      if(next?.leftover&&weekStart(next.day)!==weekStart(day)) syncPlanShopping(weekStart(next.day));
      dialog.close();toast('Gericht und Einkaufsliste aktualisiert');
    }
    if(task==='discover-import'){
      const [source,day]=JSON.parse(id);
      recipeImportForm(day);
      const form=$('chefkoch-import');
      form.elements.link.value=source;
      form.requestSubmit();
    }
    if(task==='offer-recipes') suggestOfferRecipes(id);
    if(task==='pantry-recipes') suggestPantryRecipes(id);
    if(task==='recipe-flyer'){
      const [bookId,pageIndex]=JSON.parse(id);
      const book=availableBrochures().find(row=>row.id===bookId);
      if(!book) return;
      dialog.close();
      brochureId=book.id;
      brochureIndex=brochurePageIndex(pageIndex,book.pages.length);
      flyerZoomed=false;
      location.hash=offerPageHash();
      render();
      $('flyer-title')?.focus({preventScroll:true});
    }
    if(task==='remove-meal'){
      const meal=db.get('plan',id);
      if(meal&&!meal.cooked){
        const tomorrow=e.shift(id,1);
        const leftover=db.get('plan',tomorrow);
        db.remove('plan',id);
        const start=weekStart(id);
        if(leftover?.leftover&&!leftover.cooked&&leftover.recipe===meal.recipe){
          db.remove('plan',tomorrow);
          if(weekStart(tomorrow)!==start) syncPlanShopping(weekStart(tomorrow));
        }
        syncPlanShopping(start);
        toast('Wochenplan und Einkaufsliste aktualisiert');
      }
    }
    if(task==='delete-list'||task==='delete-pantry'){db.remove(task.slice(7),id);if(task==='delete-pantry') refreshPlannedShopping();dialog.close();}
    if(task==='clear-done') items(activeGroup()).filter(i=>i.done&&(!shoppingStore||i.store===shoppingStore)).forEach(i=>db.remove('list',i.id));
    if(task==='go-plan') {location.hash='plan';}
    if(task==='plan-dialog') planDialog();
    if(task==='week') {viewWeek=id;render();}
    if(task==='recipe') renderRecipe(id);
    if(task==='recipe-library') recipeLibrary(id);
    if(task==='recipe-new') customRecipeForm(id);
    if(task==='recipe-import') recipeImportForm(id);
    if(task==='recipe-open'){
      const [recipe,day]=JSON.parse(id);
      renderRecipe('',recipe,day);
    }
    if(task.startsWith('rating-')) {db.put('rating',voteId(id),{recipe:id,value:task==='rating-up'?1:-1});dialog.close();toast('Bewertung gespeichert');}
    if(task==='cooked') {
      const meal=db.get('plan',id);
      const recipe=plannedRecipe(recipes(),meal?.recipe);
      if(!recipe||meal.cooked||meal.leftover) return;
      for(const item of recipe.ingredients){
        if(item.unmeasured) continue;
        let need=item.quantity*meal.portions/(recipe.servings??4);
        const rows=stock().filter(p=>e.samePantryIngredient(p.name,item.name)&&p.unit===item.unit&&(!p.expiry||p.expiry>=e.today())).sort((a,b)=>(a.expiry||'9999').localeCompare(b.expiry||'9999'));
        for(const p of rows){
          const amount=Math.min(p.quantity,need);
          if(amount<=0) break;
          if(p.quantity===amount) db.remove('pantry',p.id);
          else db.put('pantry',p.id,{...db.get('pantry',p.id),quantity:p.quantity-amount});
          need-=amount;
        }
      }
      db.put('plan',id,{...meal,cooked:true});syncPlanShopping(weekStart(id));dialog.close();toast('Vorrat aktualisiert');
    }
    if(task==='optimize') optimize(id);
    if(['receipt','daycare','barcode'].includes(task)) capture(task,id);
    if(task==='voice') voice();
    if(task==='pantry-consumption'){
      const learned=e.consumption(purchases(),stock());
      modal('Geschätzter Verbrauch',learned.slice(0,12).map(p=>'<div class="row line">'
        +productVisual(p)+'<div class="grow"><strong>'+esc(p.name)+'</strong><small>Rechnerischer Rest '+metric(p.estimated,p.unit)+' · '
        +Math.round(p.probability*100)+' % wahrscheinlich aufgebraucht</small></div>'+action('Bestand angeben','restock-scale',p.name)+'</div>').join(''));
    }
    if(task==='history'){
      const values=purchases(id).sort((a,b)=>b.day.localeCompare(a.day));
      modal(id?'Einkäufe · '+esc(groupName(id)):'Preishistorie',values.length?values.slice(0,100).map(p=>'<div class="row line">'+productVisual(p)+'<div class="grow"><strong>'+esc(p.name)+'</strong><small>'+date(p.day)+' · '+esc(p.store)+' · '+metric(p.quantity,p.unit)+' · '+esc(p.actor)+'</small></div><strong>'+euro(p.price)+'</strong></div>').join(''):empty('Speichere einen Kassenzettel, um Preise zu vergleichen.'));
    }
    if(task==='restock-add'){add(id,{},{groupId:''});restockReply(id,1);}
    if(task==='restock-answer'){restockReply(id,4);toast('Rückmeldung gespeichert');}
    if(task==='restock-scale') modal('Wie viel ist noch da?','<div class="row">'+productVisual({name:id},'medium')+'<p class="grow">'+esc(id)+'</p></div><div class="actions section">'+['Leer','Fast leer','Halb voll','Noch genug','Voll'].map((v,i)=>action(v,'scale-save',JSON.stringify([id,i+1]))).join('')+'</div>');
    if(task==='scale-save'){
      const [name,level]=JSON.parse(id);
      restockReply(name,level);
      if(level===1){
        for(const row of stock().filter(p=>e.normalize(p.name)===e.normalize(name))) db.remove('pantry',row.id);
        add(name,{},{groupId:''});
      }
      dialog.close();toast('Bestandseinschätzung gespeichert');
    }
    if(task==='book-filter'){brochureStore=id;render();}
    if(task==='book-open'||task==='book-close'){
      const previousBook=brochureId;
      brochureId=task==='book-open'?id:'';
      brochureIndex=0;
      flyerZoomed=false;
      render();window.scrollTo(0,0);
      if(brochureId) $('flyer-title')?.focus({preventScroll:true});
      else main.querySelector('[data-action="book-open"][data-id="'+CSS.escape(previousBook)+'"]')?.focus();
    }
    if(task==='book-prev'||task==='book-next'){
      goToFlyerPage(brochureIndex+(task==='book-next'?1:-1),event.detail===0?task:'');
    }
    if(task==='book-zoom'){
      flyerSwipe=null;
      flyerZoomed=!flyerZoomed;
      render();
      const sheet=$('brochure-sheet');
      if(flyerZoomed&&sheet) sheet.scrollTo((sheet.scrollWidth-sheet.clientWidth)/2,(sheet.scrollHeight-sheet.clientHeight)/2);
      main.querySelector('[data-action="book-zoom"]')?.focus({preventScroll:true});
    }
    if(task==='book-products'){
      const book=currentBrochure();
      if(book) modal('Artikel auf dieser Seite','<div id="flyer-product-panel">'+flyerProductPanel(book)+'</div>');
    }
    if(task==='book-pages'){
      const book=currentBrochure();
      if(book) flyerPagePicker(book);
    }
    if(task==='book-jump'){
      dialog.close();
      goToFlyerPage(Number(id),'book-pages');
    }
    if(task==='book-manual'||task==='book-product'){
      const book=currentBrochure();
      if(!book) return;
      if(task==='book-manual') editBookItem(book);
      else {
        const product=pageProducts(book,selectedBookPage(book))[Number(id)];
        if(product) showBookProduct(book,product,el);
      }
    }
    if(task==='book-quantity'&&$('flyer-selection')){
      updateBookAmount(Number($('flyer-selection').elements.count.value)+Number(id));
    }
    if(task==='book-undo'&&brochureUndo){
      const {id,previous,added,scope}=brochureUndo;
      if(scope===shoppingScope()&&JSON.stringify(db.get('list',id))===JSON.stringify(added)){
        db.put('list',id,previous??{deleted:true});
        toast('Hinzufügen rückgängig gemacht');
      } else toast('Der Artikel wurde inzwischen geändert');
    }
    if(task==='offer-filter'){
      offerStore=id;
      const branch=settings().markets?.[id]?.id;
      offerMarket=branch&&listedOffers().some(o=>o.marketId===branch)?branch:'';
      render();
    }
    if(task==='offer-market-filter'){offerMarket=id;render();}
    if(task==='aldi-edition') chooseEdition(id);
    if(task==='offer-add'){
      const o=regionalOffers().find(o=>o.id===id&&o.end>=e.today());
      const manual=el.closest('#book-item');
      const group=manual?.dataset.group??activeGroup();
      if(manual) assertShoppingTarget(manual.dataset.scope,group);
      if(o) add(o.name,{store:o.store,quantity:Number(o.size),unit:o.unit,price:Number.isFinite(o.price)?o.price:null,packSize:Number(o.size),availableFrom:o.start,offerId:o.id,offerEdition:o.edition,offerImage:o.image,estimate:Boolean(o.priceUnverified||o.condition)},{groupId:group});
      if(manual) dialog.close();
    }
    if(task==='invite'){
      el.disabled=true;
      try {shareInvite(await db.invite());} finally {el.disabled=false;}
    }
    if(task==='invite-dismiss'){
      pendingInvite='';localStorage.removeItem(inviteStorageKey);location.hash='heute';
    }
    if(task==='copy'){await navigator.clipboard.writeText(id);toast(id.startsWith('http')?'Link kopiert':'Code kopiert');}
    if(task==='profile-name'){
      modal('Dein Name','<form id="profile"><p class="muted">Deine Familie sieht diesen Namen bei deinen Änderungen.</p>'
        +field('Name','name',db.displayName(),'text','required maxlength="60" autocomplete="name"')+button('Namen speichern')
        +'<p id="auth-status" role="status"></p></form>');
    }
    if(task==='push-settings') pushSettings();
    if(task==='push-back') account();
    if(['push-on','push-off','push-test'].includes(task)) await changePush(task);
    if(task==='logout'){await db.logout(disablePushOnLogout);dialog.close();toast('Abgemeldet');}
  } catch(error){toast(error.message);}
});
$('account').addEventListener('click',account);
main.addEventListener('click',event=>{
  if(!event.target.matches('.brochure-slide.current .brochure-paper img')) return;
  const book=currentBrochure();
  if(!book) return;
  const bounds=event.target.getBoundingClientRect();
  const match=closestBrochureItem(pageProducts(book,selectedBookPage(book)),(event.clientX-bounds.left)/bounds.width*100,(event.clientY-bounds.top)/bounds.height*100);
  if(match) showBookProduct(book,match);
});
main.addEventListener('load',event=>{
  if(event.target.matches('.brochure-paper img')) flyerImageFit(event.target);
},true);
document.addEventListener('load',event=>{
  if(event.target.matches?.('.visual-photo')) event.target.dataset.loaded='';
},true);
document.addEventListener('error',event=>{
  if(event.target.matches?.('.visual-photo')) event.target.remove();
},true);
main.addEventListener('error',event=>{
  if(event.target.matches('.brochure-paper img')){
    if(event.target.hasAttribute('srcset')) {event.target.removeAttribute('srcset');return;}
    const sheet=event.target.closest('.brochure-slide');
    event.target.parentElement.hidden=true;
    sheet.querySelector('.brochure-image-error').hidden=false;
  }
},true);
main.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
    const menu=main.querySelector('.action-menu[open]');
    if(menu){menu.open=false;menu.querySelector('summary').focus();return;}
  }
  if(event.key==='Escape'&&$('brochure-sheet')){
    main.querySelector('[data-action="book-close"]').click();
    return;
  }
  if(flyerZoomed||event.target.id!=='brochure-sheet'||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
  const book=currentBrochure();
  if(!book) return;
  event.preventDefault();
  const target={ArrowLeft:brochureIndex-1,ArrowRight:brochureIndex+1,Home:0,End:book.pages.length-1};
  goToFlyerPage(target[event.key],'sheet');
});
main.addEventListener('pointerdown',event=>{
  const sheet=event.target.closest('#brochure-sheet');
  if(!sheet) return;
  if(flyerZoomed||(window.visualViewport?.scale??1)>1.05){
    suppressFlyerClick=false;
    return;
  }
  if(!event.isPrimary){
    if(flyerSwipe&&!flyerSwipe.finishing) settleFlyerSwipe(0);
    return;
  }
  if(flyerSwipe?.finishing&&flyerSwipe.sheet===sheet) return;
  if(event.button!==0) return;
  suppressFlyerClick=false;
  flyerSwipe={sheet,id:event.pointerId,x:event.clientX,y:event.clientY,started:event.timeStamp,dragging:false};
});
main.addEventListener('pointermove',event=>{
  const swipe=flyerSwipe;
  if(!swipe||swipe.id!==event.pointerId||swipe.finishing) return;
  const dx=event.clientX-swipe.x, dy=event.clientY-swipe.y;
  if(!swipe.dragging){
    if(Math.abs(dy)>10&&Math.abs(dy)>=Math.abs(dx)){flyerSwipe=null;return;}
    if(Math.abs(dx)<10||Math.abs(dx)<Math.abs(dy)*1.25) return;
    swipe.dragging=true;
    swipe.sheet.setPointerCapture(event.pointerId);
    swipe.sheet.classList.add('dragging');
    suppressFlyerClick=true;
  }
  const adjacent=swipe.sheet.querySelector(dx<0?'.next':'.previous');
  const limit=swipe.sheet.clientWidth;
  const offset=adjacent?Math.max(-limit,Math.min(limit,dx)):dx*.18;
  swipe.sheet.style.setProperty('--flyer-shift',offset+'px');
});
function settleFlyerSwipe(direction){
  const swipe=flyerSwipe;
  if(!swipe) return;
  if(!swipe.dragging){flyerSwipe=null;return;}
  const {sheet}=swipe;
  swipe.finishing=true;
  sheet.classList.remove('dragging');
  sheet.classList.add('settling');
  sheet.style.setProperty('--flyer-shift',-direction*sheet.clientWidth+'px');
  const finish=()=>{
    if(flyerSwipe!==swipe) return;
    flyerSwipe=null;
    if(!sheet.isConnected) return;
    if(direction) goToFlyerPage(brochureIndex+direction);
    else render();
  };
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
  else setTimeout(finish,190);
}
main.addEventListener('pointerup',event=>{
  const swipe=flyerSwipe;
  if(!swipe||swipe.id!==event.pointerId||swipe.finishing) return;
  const book=currentBrochure();
  const step=brochureSwipeStep(event.clientX-swipe.x,event.clientY-swipe.y,event.timeStamp-swipe.started,swipe.sheet.clientWidth);
  const target=brochureIndex+step;
  settleFlyerSwipe(book&&target>=0&&target<book.pages.length?step:0);
});
main.addEventListener('pointercancel',event=>{
  if(flyerSwipe?.id===event.pointerId&&!flyerSwipe.finishing) settleFlyerSwipe(0);
});
main.addEventListener('click',event=>{
  if(suppressFlyerClick&&event.detail>0&&event.target.closest('#brochure-sheet')){
    event.stopImmediatePropagation();
    suppressFlyerClick=false;
  }
},true);
dialog.addEventListener('invalid',event=>{
  const details=event.target.closest('.edit-details');
  if(details) details.open=true;
},true);
dialog.addEventListener('input',event=>{
  if(event.target.form?.id==='offer-recipe-filters'){
    refreshOfferRecipeResults();
    return;
  }
  const suggestions=event.target.closest('#recipe-suggestions');
  if(suggestions){
    const words=[...suggestions.querySelectorAll('[name="wanted-stock"]:checked')].map(input=>input.value);
    const requested=e.requestedIngredients([suggestions.querySelector('[name="wanted"]').value,...words].join(','));
    $('suggestion-results').innerHTML=pantryRecipeResults(requested);
    return;
  }
  if(event.target.id==='recipe-search'){
    $('recipe-results').innerHTML=recipeSearchResults(event.target.value,event.target.dataset.day);
    return;
  }
  if(event.target.form?.id!=='book-item'||event.target.name!=='name') return;
  const name=e.normalize(event.target.value);
  const book=currentBrochure();
  const bookSuggestions=$('book-suggestions');
  if(!book||!bookSuggestions) return;
  const matches=name.length>=2?regionalOffers().filter(o=>matchesBrochure(o,book)&&o.end>=e.today()&&e.normalize(o.name).includes(name)).slice(0,5):[];
  bookSuggestions.innerHTML=matches.map(o=>action(productVisual(o,'chip')+esc(o.name)+' · '+euro(o.price),'offer-add',o.id)).join('');
});
dialog.addEventListener('change',async event=>{
  if(event.target.matches('[data-basic]')){
    const id=event.target.dataset.basic;
    try {
      assertShoppingTarget($('basic-supplies').dataset.scope,'');
      db.put('settings','basic-pantry:'+id,{available:event.target.checked});
      refreshPlannedShopping();
    } catch(error){event.target.checked=!event.target.checked;toast(error.message);}
    return;
  }
  if(event.target.form?.id==='plan-form'&&event.target.name==='start'&&event.target.value){
    const preferred=event.target.form.elements.preferred;
    if(preferred.value===preferred.defaultValue){
      preferred.value=preferred.defaultValue=suggestedPlanIngredients(event.target.value);
    }
  }
  if(event.target.form?.id==='recipe-assign'&&event.target.name==='day'){
    $('recipe-replace').innerHTML=recipeReplaceHint(event.target.value);
    return;
  }
  if(event.target.id==='manual-edition'){
    chooseEdition(event.target.value);
    return;
  }
  const input=event.target;
  if(input.id!=='capture-file'||!input.files?.[0]) return;
  const target=$('capture-text'),status=$('capture-status'),type=input.dataset.type;
  const file=input.files[0];
  status.textContent='Foto wird ausgewertet …';
  try {
    const result = type==='barcode' ? await barcodeFromImage(input.files[0]) : await recognize(input.files[0],n=>status.textContent='Texterkennung · '+n+' %',type==='receipt');
    if(!input.isConnected||input.files[0]!==file) return;
    if(type==='receipt'){
      const form=$('capture-form');
      const store=result.match(/\b(edeka|e[ -]?center|aldi|lidl)\b/i)?.[1].toLowerCase();
      if(store) form.elements.store.value=store==='aldi'?'Aldi':store==='lidl'?'Lidl':'Edeka';
      const stamp=result.match(/\b(\d{2})\.(\d{2})\.(\d{4}|\d{2})\b/);
      if(stamp){
        const year=stamp[3].length===2?(Number(stamp[3])<=new Date().getFullYear()%100?'20':'19')+stamp[3]:stamp[3];
        const day=year+'-'+stamp[2]+'-'+stamp[1];
        const date=new Date(day+'T12:00:00');
        if(!isNaN(date)&&e.today(date)===day&&day<=e.today()) form.elements.day.value=day;
      }
    }
    target.value = type==='daycare' ? e.daycareLines(result).join('\n') : result;
    status.textContent='Bitte prüfe das Ergebnis.';
  } catch {status.textContent='Das Foto konnte nicht gelesen werden. Du kannst den Inhalt eintippen.';}
});
dialog.addEventListener('close',()=>{flyerSelection=null;});
dialog.addEventListener('submit',async event=>{
  if(event.target.id==='offer-recipe-filters'){
    event.preventDefault();
    return;
  }
  event.preventDefault();
  const form=event.target, data=Object.fromEntries(new FormData(form,event.submitter));
  const submitter=event.submitter;
  if(submitter) submitter.disabled=true;
  try {
    if(form.id==='pin-basic'){
      if(pinBasic(data.name)){
        manageBasics();
        $('basics-status').textContent='Artikel angeheftet.';
      }else{
        $('basics-status').textContent=e.normalize(data.name)?'Dieser Artikel ist bereits angeheftet.':'Gib einen Artikelnamen ein.';
        form.elements.name.focus();
      }
      return;
    }
    if(form.id==='flyer-selection'){
      addBookProduct(Number(data.count)||1);
      return;
    }
    if(form.id==='auth-form'){
      const mode=form.dataset.mode;
      if(mode==='reset'){
        await db.emailAction(data.email,'reset');
        $('auth-status').textContent='Falls ein Konto zu dieser Adresse gehört, erhältst du einen Link.';
      } else {
        const ready=await db.login(data.email,data.password,mode==='signup',data.name);
        if(ready&&pendingInvite&&!db.familyId()){dialog.close();location.hash='einladung';render();}
        else if(ready) account();
        else authForm('waiting',data.email);
      }
      return;
    }
    if(form.id==='profile'){
      await db.updateName(data.name);
      if(dialog.open&&form.isConnected){account();toast('Name gespeichert');}
      return;
    }
    if(form.id==='new-password'){
      await db.finishRecovery(data.password);
      toast('Passwort gespeichert');
      account();
      return;
    }
    if(form.id==='market-search'){
      marketQuery=data.query.trim();
      await findMarkets(marketQuery);
      return;
    }
    if(form.id==='join'){
      if(!data.name.trim()&&!data.code.trim()) throw Error('Gib einen Familiennamen oder Einladungscode ein.');
      await db.join(data.name.trim(),data.code.trim());
      pendingInvite='';localStorage.removeItem(inviteStorageKey);account();return;
    }
    if(form.id==='settings'){
      regionHint='';editionHint='';offerMarket='';
      for(const key of ['budget','portions','effort','maxStores']) data[key]=Number(data[key]);
      db.put('settings','family',{...db.get('settings','family'),...data,region:data.region.trim()});toast('Einstellungen gespeichert');
    }
    if(form.id==='shopping-group'){
      assertShoppingTarget(form.dataset.scope,form.dataset.id);
      const name=data.name.trim().replace(/\s+/g,' ');
      const id=form.dataset.id||groupPrefix+db.uid();
      const label=e.normalize(name);
      if(!label) throw Error('Gib der Gruppe einen Namen.');
      if(label==='familie'||shoppingGroups().some(row=>row.id!==id&&e.normalize(row.name)===label)){
        throw Error('Es gibt schon eine Gruppe mit diesem Namen.');
      }
      db.put('settings',id,{name,archived:false});
      if(!form.dataset.id) selectGroup(id);
      toast(form.dataset.id?'Gruppenname gespeichert':'Einkaufsgruppe angelegt');
    }
    if(form.id==='edit'){
      const {kind,id,group,scope}=form.dataset;
      assertShoppingTarget(scope,group);
      if(id&&db.get(kind,id)?.deleted) throw Error('Dieser Eintrag wurde inzwischen gelöscht.');
      if(!data.name.trim()) throw Error('Bitte gib einen Artikelnamen ein.');
      const previous=db.get(kind,id);
      const row={...previous,...data,name:data.name.trim(),quantity:Number(data.quantity)};
      if(row.dept==='Automatisch') delete row.dept;
      const renamed=previous&&e.normalize(row.name)!==e.normalize(previous.name);
      if(renamed){
        delete row.offerImage;
        delete row.flyerCrop;
        delete row.barcodeImage;
      }
      if(kind==='list'){
        row.price=data.price===''?null:Number(data.price);
        if(row.price!==previous?.price||row.quantity!==previous?.quantity||row.unit!==previous?.unit){
          delete row.quantityPrice;
          row.estimate=Boolean(form.dataset.autoPrice===data.price&&row.unit===previous?.unit&&previous.estimate);
          if(row.quantity!==previous?.quantity) delete row.packs;
        }
        if(row.unit!==previous?.unit||renamed){
          delete row.packSize;
          delete row.packs;
          delete row.offerId;
        }
        if(group) row.groupId=group;
      }
      db.put(kind,id||db.uid(),row);
      if(kind==='pantry') refreshPlannedShopping();
    }
    if(form.id==='trip-add'){
      assertShoppingTarget(form.dataset.scope,form.dataset.group);
      add(data.name,{store:form.dataset.store},{groupId:form.dataset.group});
    }
    if(form.id==='voice-form'||form.id==='barcode-add'){
      assertShoppingTarget(form.dataset.scope,form.dataset.group);
      const barcodeImage=e.normalize(form.dataset.productName)===e.normalize(data.name)?barcodeImageURL(form.dataset.image):'';
      add(data.name,barcodeImage?{barcodeImage}:{},{groupId:form.dataset.group});
    }
    if(form.id==='book-item'){
      assertShoppingTarget(form.dataset.scope,form.dataset.group);
      if(!data.name.trim()) throw Error('Bitte gib einen Artikelnamen ein.');
      add(data.name,{store:form.dataset.store,quantity:Number(data.quantity),unit:data.unit,
        price:data.price===''?null:Number(data.price),availableFrom:form.dataset.start},{groupId:form.dataset.group});
    }
    if(form.id==='chefkoch-import'){
      $('recipe-status').textContent='Rezept wird geladen …';
      const draft=await db.importChefkoch(data.link.trim());
      if(!dialog.open||!form.isConnected) return;
      const existing=Object.values(recipes()).find(recipe=>recipe.provider==='chefkoch'&&recipe.source===draft.source);
      if(existing){
        renderRecipe('',existing.id,form.dataset.day);
        toast('Dieses Chefkoch-Rezept ist bereits in deiner Sammlung.');
      }else customRecipeForm(form.dataset.day,draft);
      return;
    }
    if(form.id==='custom-recipe'){
      const imported=form.dataset.imported==='true'?importedRecipe:null;
      const name=data.name.trim(), instructions=data.instructions.trim();
      const ingredients=e.recipeIngredients(data.ingredients,{imported:Boolean(imported)});
      const source=imported?.source??data.source.trim();
      if(!name||!instructions||!ingredients.length) throw Error('Ergänze Namen, Zutaten und Zubereitung.');
      if(source&&!/^https?:\/\//i.test(source)) throw Error('Der Rezeptlink muss mit https:// oder http:// beginnen.');
      const id='recipe:'+db.uid();
      db.put('settings',id,{name,instructions,ingredients,source,minutes:Number(data.minutes),servings:Number(data.servings),
        group:e.normalize(name).split(' ')[0],own:true,
        ...(imported?{provider:'chefkoch',image:imported.image,author:imported.author}:{})});
      importedRecipe=null;
      renderRecipe('',id,form.dataset.day);
      toast('Rezept gespeichert');
      return;
    }
    if(form.id==='recipe-pantry'){
      const day=form.dataset.day, meal=db.get('plan',day);
      if(meal&&!meal.cooked&&!meal.leftover){
        db.put('plan',day,{...meal,onHand:new FormData(form).getAll('on-hand')});
        syncPlanShopping(weekStart(day));
        toast('Vorratsauswahl und Einkaufsliste aktualisiert');
      }
    }
    if(form.id==='recipe-assign'){
      const recipe=form.dataset.recipe, existing=db.get('plan',data.day);
      if(existing?.cooked) throw Error('Für diesen Tag ist das Gericht bereits als gekocht markiert.');
      if(!recipes()[recipe]) throw Error('Dieses Rezept ist nicht mehr verfügbar.');
      const tomorrow=e.shift(data.day,1);
      const leftover=db.get('plan',tomorrow);
      if(leftover?.leftover&&leftover.recipe===existing?.recipe){
        if(!leftover.cooked) db.put('plan',tomorrow,{...leftover,leftover:false});
      }
      db.put('plan',data.day,{day:data.day,recipe,portions:Number(data.portions),leftover:false,onHand:new FormData(form).getAll('on-hand')});
      viewWeek=weekStart(data.day);
      syncPlanShopping(viewWeek);
      if(weekStart(tomorrow)!==viewWeek&&leftover?.leftover&&leftover.recipe===existing?.recipe) syncPlanShopping(weekStart(tomorrow));
      location.hash='plan';toast('Wochenplan und Einkaufsliste aktualisiert');
    }
    if(form.id==='plan-form'){
      const s=settings(), catalog=recipes();
      if(weekStart(data.start)!==data.start) throw Error('Wähle den Montag der gewünschten Woche.');
      const dates=Array.from({length:7},(_,i)=>e.shift(data.start,i));
      const byDay=new Map(meals().map(meal=>[meal.day,meal]));
      const fixed=dates.map(day=>byDay.get(day)??(day<e.today()?{day}:null)).filter(Boolean);
      const preferred=e.requestedIngredients(data.preferred??'');
      const plan=e.planWeek({start:data.start,portions:Number(data.portions),effort:s.effort,avoid:s.avoid,
        preferred,ratings:ratings(),pantry:stock(),daycare:daycare(),history:meals(),catalog,fixed,offers:planningOffers()});
      pendingPlan={start:data.start,plan};
      modal('Vorschläge für freie Tage','<div class="stack">'+(plan.length?plan.map(meal=>{
        const recipe=catalog[meal.recipe], used=meal.leftover?[]:e.matchingIngredients(recipe,preferred);
        const dealNames=e.recipeOfferMatches(recipe,e.activeOffers(planningOffers(),meal.day)).map(item=>item.name);
        return '<div class="row line plan-suggestion">'+recipePhoto(recipe,'thumbnail')+'<div class="grow"><small>'+date(meal.day)+'</small><strong>'+esc(recipe.name)+'</strong>'
          +(used.length?'<small class="matched-ingredients">'+esc(used.join(', '))+'</small>':'')+'</div>'
          +(meal.leftover?'<small>Reste</small>':dealNames.length?'<small class="plan-suggestion-deals">Im Angebot · '+esc(dealNames.join(', '))+'</small>':'')+'</div>';
      }).join('')
        +action('Vorschläge übernehmen','save-plan','','primary'):empty('Für diese Woche sind keine passenden Vorschläge für freie Tage verfügbar.'))+'</div>');
      return;
    }
    if(form.id==='capture-form'){
      const {type,group,scope}=form.dataset;
      assertShoppingTarget(scope,group);
      if(type==='receipt'){await receiptReview(data,group);return;}
      if(type==='daycare'){
        if(weekStart(data.start)!==data.start) throw Error('Bitte wähle den Montag der Kita-Woche.');
        e.daycareLines(data.text).forEach((text,i)=>{
          const day=e.shift(data.start,i);
          if(text.trim()) db.put('daycare',day,{day,text:text.trim().slice(0,500)});
          else if(db.get('daycare',day)) db.remove('daycare',day);
        });
        viewWeek=data.start;location.hash='plan';toast('Kita-Speiseplan gespeichert');
      }
      if(type==='barcode'){
        let product={};
        try {product=await barcodeProduct(data.text);} catch { /* Allow manual naming. */ }
        if(!dialog.open||!form.isConnected) return;
        assertShoppingTarget(scope,group);
        modal('Barcode '+esc(data.text),'<form id="barcode-add"'+shoppingTarget(group)+' data-product-name="'+esc(product.name)
          +'" data-image="'+esc(product.barcodeImage)+'">'+productVisual(product,'detail')+field('Produktname','name',product.name,'text','maxlength="100" required')
          +button('Auf die Liste')+'</form>');
        return;
      }
    }
    if(form.id==='receipt-review'){
      const {day,store,scope,group}=form.dataset;
      assertShoppingTarget(scope,group);
      const receiptId=form.dataset.receipt;
      if(db.get('settings',receiptId)?.complete) throw Error('Dieser Bon wurde bereits verbucht.');
      let saved=0;
      for(let i=0;Object.hasOwn(data,'name'+i);i++){
        if(!data['keep'+i]||!data['name'+i].trim()) continue;
        const {['name'+i]:name,['price'+i]:price,['quantity'+i]:quantity,['unit'+i]:unit,['expiry'+i]:expiry}=data;
        const id=receiptId+'|'+i;
        const label=name.trim();
        const offerImage=offerPhotos.get(store+'|'+e.normalize(label));
        const item={name:label,quantity:Number(quantity),unit,...(offerImage?{store,offerImage}:{})};
        db.put('purchase',id,{...item,price:Number(price),day,store,...(group?{groupId:group}:{expiry})});
        if(!group) db.put('pantry',id,{...item,expiry});
        const itemId=data['match'+i], listed=itemId&&db.get('list',itemId);
        if(listed&&!listed.deleted&&(listed.groupId??'')===group&&listed.store===store&&!listed.receiptId){
          db.put('list',itemId,{...listed,done:true,checkedAt:listed.checkedAt??new Date().toISOString(),receiptId});
        }
        saved++;
      }
      if(!saved) throw Error('Wähle mindestens eine Position aus.');
      db.put('settings',receiptId,{complete:true});
      if(!group) refreshPlannedShopping();
      toast(group?'Einkauf für „'+groupName(group)+'“ gespeichert':'Kauf und Vorrat gespeichert');
    }
    dialog.close();render();
  } catch(error){const feedback=$('auth-status')??$('recipe-status')??$('invite-status')??$('basics-status');if(feedback) feedback.textContent=error.message;else toast(error.message);}
  finally {if(submitter) submitter.disabled=false;}
});
$('logo').innerHTML=icon('basket');
window.addEventListener('pageshow',event=>{
  if(!event.persisted||!dialog.open) return;
  const social=dialog.querySelector('[data-social-auth]');
  if(!social) return;
  sessionStorage.removeItem(socialReturnKey);
  if($('auth-status')) $('auth-status').textContent='';
  void loadSocialButtons(social);
});
window.addEventListener('hashchange',()=>{
  if(undoItem) clearToast();
  receiveInvite();document.activeElement?.blur();render();window.scrollTo(0,0);
});
main.addEventListener('submit',async event=>{
  if(event.target.id!=='accept-invite') return;
  event.preventDefault();
  const submitter=event.submitter;
  submitter.disabled=true;
  try {
    if(!validInvite(pendingInvite)) throw Error('Der Einladungslink ist ungültig.');
    await db.join('',pendingInvite);
    pendingInvite='';localStorage.removeItem(inviteStorageKey);location.hash='heute';
    toast('Du bist der Familie beigetreten');
  }catch(error){
    const feedback=$('invite-status');
    if(feedback) feedback.textContent=error.message;
  }finally{submitter.disabled=false;}
});
db.subscribe(()=>{
  const inviteReturn=inviteAuthCallback&&pendingInvite&&db.me()&&!db.familyId()&&!db.recovering()&&!location.hash;
  if(inviteReturn) history.replaceState(null,'',location.pathname+location.search+'#einladung');
  render();
  if(db.recovering()&&db.me()&&!$('new-password')) recoveryForm();
  const feedback=db.takeAuthFeedback();
  if(feedback){
    socialReturn=false;sessionStorage.removeItem(socialReturnKey);
    if(pendingInvite) history.replaceState(null,'',location.pathname+location.search+'#einladung');
    render();authForm();$('auth-status').textContent=feedback;
  }else if(socialReturn&&db.me()){
    socialReturn=false;sessionStorage.removeItem(socialReturnKey);
    if(!pendingInvite&&!db.familyId()) account();
  }
});
db.initialize();
render();
async function loadBrochures(){
  brochures=await fetch('./brochures.json',{cache:'no-store'}).then(response=>response.ok?response.json():[]).then(rows=>Array.isArray(rows)?rows:[]).catch(()=>[]);
  brochureOffers=brochurePriceOffers(brochures);
  indexOfferPhotos();
  brochuresLoaded=true;
  render();
  refreshOfferRecipeResults();
  if(dialog.open) $('recipe-ingredients-costs')?.dispatchEvent(new Event('offers-updated'));
  const lookup=await fetch('./brochure-ocr.json',{cache:'no-store'}).then(response=>response.ok?response.json():null).catch(()=>null);
  brochureScans=[1,2,3,4].includes(lookup?.revision)&&lookup.pages?lookup.pages:{};
  scansLoaded=true;
  render();
}
void loadBrochures();
window.addEventListener('online',loadBrochures);
async function loadOffers(){
  const local=fetch('./retailer-offers.json',{cache:'no-store'}).then(response=>response.ok?response.json():[]).catch(()=>[]);
  const [rows,extra]=await Promise.all([db.marketOffers(),local]);
  offers=[...new Map([...rows,...(Array.isArray(extra)?extra:[])].map(row=>[row.id,row])).values()];
  indexOfferPhotos();
  offersLoaded=true;
  render();
  refreshOfferRecipeResults();
  if(dialog.open) $('recipe-ingredients-costs')?.dispatchEvent(new Event('offers-updated'));
}
if(regionHint) void marketDirectory().then(directory=>{
  const match=searchMarkets(directory,regionHint).find(row=>row.chain==='Aldi'&&row.postcode===regionHint&&row.edition);
  if(match){editionHint=match.edition;render();refreshOfferRecipeResults();}
}).catch(()=>{});
void loadOffers();
window.addEventListener('online',loadOffers);
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
