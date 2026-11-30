import test from 'node:test';
import assert from 'node:assert/strict';
import {brochureImage,brochurePageIndex,matchesBrochure,brochureSwipeStep,mergeFlyerProducts,flyerProductCrop,flyerAreaContains} from '../app/brochures.js';
import {parseLidlBook,parseSuedBook,parseSuedProducts} from '../scripts/import-brochures.mjs';
import {parseLidl} from '../scripts/import-retailers.mjs';

test('Lidl-Markierung liegt im Original und verwendet dieselbe Artikel-ID wie die Liste',()=>{
  const product={productId:'123',title:'Testprodukt',price:'2.99',image:'https://www.lidl.de/assets/item.jpg'};
  const data={flyer:{
    id:'lidl-test',name:'Aktionsprospekt',regions:[{code:'25'}],
    offerStartDate:'2026-11-30',offerEndDate:'2026-12-05',
    flyerUrlAbsolute:'https://www.lidl.de/l/prospekte/test',
    products:{link:product},
    pages:[{number:1,image:'https://imgproxy.leaflets.schwarz/page.jpg',links:[
      {id:'link',left:20,top:30,width:10,height:20},
      {id:'missing',left:20,top:30,width:10,height:20},
      {id:'recipe',displayType:'recipe',left:45,top:40,width:20,height:10,
        url:'https://rezepte.lidl.de/alle-rezepte?q=Cherrytomaten&utm_content=Dattelcherrytomaten'}
    ]}]
  }};
  const book=parseLidlBook(data,'01234');
  assert.deepEqual(book.pages[0].hotspots,[{x:25,y:40,width:10,height:20,offerId:parseLidl(data,'01234')[0].id}]);
  assert.deepEqual(book.pages[0].products,[{name:'Dattelcherrytomaten',x:55,y:45,width:20,height:10}]);
  assert.equal(brochurePageIndex(-5,10),0);
  assert.equal(brochurePageIndex(15,10),9);
});
test('ALDI Süd übernimmt die Prospektwoche über den Jahreswechsel',()=>{
  const page={number:1,images:{at1200:'/book/page.jpg'},text:'Gültig von Mo. 28.12. – Sa. 2.1.'};
  const book=parseSuedBook([{pages:[page]}],'https://prospekt.aldi-sued.de/test','2026-12-29');
  assert.deepEqual([book.start,book.end],['2026-12-28','2027-01-02']);
  assert.equal(book.pages[0].image,'https://prospekt.aldi-sued.de/book/page.jpg');
  assert.ok(matchesBrochure({store:'Aldi',edition:'Süd',start:'2026-12-30',end:'2027-01-02'},book));
  assert.ok(!matchesBrochure({store:'Aldi',edition:'Nord',start:'2026-12-30',end:'2027-01-02'},book));
  assert.equal(brochureImage('https://prospekt.aldi-sued.de.example.org/image.jpg'),'');
});

test('Textpositionen erkennen Lebensmittel ohne Katalogeintrag und ordnen einen Druckpreis zu',async()=>{
  const {selectRecognizedItems}=await import('../scripts/prospect-ocr.mjs');
  const {closestBrochureItem}=await import('../app/brochures.js');
  const tsv=[
    'level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext',
    '1\t1\t0\t0\t0\t0\t0\t0\t1000\t1200\t-1\t',
    '5\t1\t1\t1\t1\t1\t180\t160\t80\t16\t93\tPaprika',
    '5\t1\t1\t1\t1\t2\t266\t160\t35\t16\t91\tMix',
    '5\t1\t2\t1\t1\t1\t208\t205\t85\t25\t92\t1.29',
    '5\t1\t3\t1\t1\t1\t727\t168\t125\t18\t82\tLauchzwiebeln'
  ].join('\n');
  const items=selectRecognizedItems(tsv);
  assert.equal(items.find(item=>item.name==='Paprika Mix').price,1.29);
  assert.equal(items.find(item=>item.name==='Lauchzwiebeln').price,undefined);
  assert.equal(closestBrochureItem(items,23,12).name,'Paprika Mix');
  assert.equal(closestBrochureItem(items,98,95),undefined);
});

test('Nur einen Treffer für einen über zwei Zeilen getrennten Produktnamen anzeigen',async()=>{
  const {selectRecognizedItems}=await import('../scripts/prospect-ocr.mjs');
  const rows=[
    'header',
    '1\t1\t0\t0\t0\t0\t0\t0\t1000\t1200\t-1\t',
    '5\t1\t1\t1\t1\t1\t480\t330\t105\t18\t93\tDattelcherry-',
    '5\t1\t2\t1\t1\t1\t480\t350\t86\t16\t95\tTomaten'
  ].join('\n');
  assert.deepEqual(selectRecognizedItems(rows).map(row=>row.name),['Dattelcherrytomaten']);
});

test('Ein Tipp im Händlerbereich hat Vorrang und leere Stellen bleiben ohne Treffer',async()=>{
  const {closestBrochureItem}=await import('../app/brochures.js');
  const offer={x:35,y:30,width:34,height:40,name:'Händlerartikel'};
  const ocr={x:48,y:41,name:'Erkannter Artikel'};
  assert.equal(closestBrochureItem([offer,ocr],50,42),offer);
  assert.equal(closestBrochureItem([offer,ocr],60,45),ocr);
  assert.equal(closestBrochureItem([offer,ocr],62,46),undefined);
  assert.equal(closestBrochureItem([{name:'Ohne Bildposition'}],30,30),undefined);
});

test('Prospekte blättern nur bei einem deutlichen horizontalen Wischen',()=>{
  assert.equal(brochureSwipeStep(-110,18,420,390),1);
  assert.equal(brochureSwipeStep(115,-20,400,390),-1);
  assert.equal(brochureSwipeStep(-36,4,75,390),1);
  assert.equal(brochureSwipeStep(-36,4,310,390),0);
  assert.equal(brochureSwipeStep(-91,105,225,390),0);
  assert.equal(brochureSwipeStep(0,1,35,390),0);
});

test('ALDI übernimmt Artikelpositionen und führt OCR-Treffer am selben Produkt zusammen',()=>{
  const row={type:'product',clickable:true,position:{left:.1,top:.2,width:.4,height:.2},products:[
    {title:'Spitzpaprika rot',price:'2.99',discountedPrice:'1.99',customLabel1:'3.12.',customLabel2:'je 500-g-Packung',photoSharingUrl:'https://aldi-assets.publitas.com/paprika.png'},
    {title:'Serviervorschlag für die Feiertage',price:''}
  ]};
  const [product]=parseSuedProducts([row],'2026-11-30','2026-12-05');
  assert.equal(product.name,'Spitzpaprika rot');
  assert.equal(Math.round(product.x),30);
  assert.equal(product.availableFrom,'2026-12-03');
  assert.deepEqual([product.price,product.priceSource,product.quantity,product.unit],[1.99,'retailer',500,'g']);
  assert.deepEqual([product.originalPrice,product.discountPercent],[2.99,33]);
  const [noDiscount]=parseSuedProducts([{...row,products:[{...row.products[0],discountedPrice:''}]}],'2026-11-30','2026-12-05');
  assert.equal(noDiscount.originalPrice,undefined);
  assert.equal(product.image,'https://aldi-assets.publitas.com/paprika.png');
  const merged=mergeFlyerProducts([product],[{name:'Spitzpaprika',x:47,y:37,price:2.99},{name:'Spitzpaprika',x:70,y:70}]);
  assert.equal(merged.length,2);
  assert.equal(merged[0].price,1.99);
  assert.equal(merged[0].width,40);
});

test('ALDI-Prospektpreise werden nur mit eindeutiger Packung und ohne App-Bedingung für Rezepte verwendet',async()=>{
  const {brochurePriceOffers,matchFlyerOffer}=await import('../app/brochures.js');
  const fields={start:'2026-11-30',end:'2026-12-05'};
  const product={name:'Bio-Karotten',price:1.11,originalPrice:1.69,discountPercent:34,priceSource:'retailer',quantity:1000,unit:'g',availableFrom:'2026-12-03'};
  const catalog={id:'web-offer',...fields,name:'Bio Karotten 1 kg',size:1000,unit:'g',price:1.11};
  const other={...catalog,id:'other',size:500};
  assert.equal(matchFlyerOffer(product,[catalog,other]),catalog);
  assert.equal(matchFlyerOffer(product,[catalog,{...catalog,id:'same'}]),undefined);
  const book={id:'aldi-sued:test',store:'Aldi',edition:'Süd',...fields,pages:[{products:[product,
    {...product,name:'App-Artikel',condition:'App-Preis'},{...product,name:'Packung unbekannt',quantity:undefined}]}]};
  const offers=brochurePriceOffers([book]);
  assert.equal(offers.length,1);
  assert.deepEqual([offers[0].price,offers[0].size,offers[0].start,offers[0].end],[1.11,1000,'2026-12-03','2026-12-05']);
  assert.deepEqual([offers[0].originalPrice,offers[0].discountPercent],[1.69,34]);
});

test('Produktausschnitte bleiben an den Seitenrändern innerhalb des Originals',()=>{
  assert.deepEqual(flyerProductCrop({x:12,y:95,width:24,height:10}),
    {left:0,top:88.5,width:25.5,height:11.5});
  assert.equal(flyerProductCrop({x:45,y:30}),null);
});

test('Eine erkannte Variante innerhalb eines Händlerfelds braucht keine weitere Markierung im Bild',()=>{
  const iceCream={x:49.6,y:84.4,width:30.9,height:21.3};
  assert.equal(flyerAreaContains(iceCream,41.6,83),true);
  assert.equal(flyerAreaContains(iceCream,80,83),false);
});
