import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEdeka,parseLidl,lidlLatest} from '../scripts/import-retailers.mjs';

test('EDEKA behält Filiale und Originalbild und rechnet mit einem regulären Preis',()=>{
  const payload=['show_promotion',{
    promotion_item_name:'Apfelsaft',promotion_item_price:.89,promotion_id:'42',
    promotion_item_expiration_date:'2026-12-05T00:00:00Z'
  }];
  const card='<article data-tracking-event="'+JSON.stringify(payload).replace(/"/g,'&quot;')+'">'
    +'<strong>ab 01.12.</strong><span>App Preis von 0.89€</span><span>Festpreis von 1.29€</span>'
    +'<p class="line-clamp-2">0,75 Liter Flasche</p><img src="https://offer-images.api.edeka/apfelsaft.png?imwidth=550"></article>';
  const page='Gültig vom <strong>30.11.2026</strong> bis zum <strong>05.12.2026</strong> Marktadresse: <a>EDEKA Test, Straße 2, 01234 Musterstadt</a>'+card;
  const [row]=parseEdeka(page,'https://www.edeka.de/maerkte/test/angebote/','way/1');
  assert.deepEqual([row.region,row.marketId,row.price,row.size,row.unit,row.start,row.condition],['01234','way/1',1.29,750,'ml','2026-12-01','']);
  assert.equal(row.image,'https://offer-images.api.edeka/apfelsaft.png?imwidth=240');
  const [conditional]=parseEdeka(page.replace('<span>Festpreis von 1.29€</span>',''),'https://www.edeka.de/maerkte/test/angebote/','way/1');
  assert.equal(conditional.condition,'App-Preis');
  assert.deepEqual(parseEdeka(page.replace('offer-images.api.edeka','other.example'),'https://www.edeka.de/maerkte/test/angebote/','way/1'),[]);
});

test('Lidl lehnt fremde Regionen ab und hält Prospektpreise aus der Preisoptimierung heraus',()=>{
  const source={flyer:{
    name:'Aktionsprospekt',regions:[{code:'25'}],
    offerStartDate:'2026-11-30',offerEndDate:'2026-12-05',
    flyerUrlAbsolute:'https://www.lidl.de/l/prospekte/aktion/ar/16?tracking=x',
    products:{a:{productId:'4711',title:'Getränk 500 ml',price:'1.99',image:'https://www.lidl.de/assets/bild.jpg'}}
  }};
  const [row]=parseLidl(source,'01234');
  assert.equal(row.region,'01234');
  assert.equal(row.priceUnverified,true);
  assert.equal(row.image,'https://www.lidl.de/assets/bild.jpg');
  assert.ok(!row.source.includes('tracking'));
  assert.throws(()=>parseLidl({flyer:{...source.flyer,regions:[{code:'0'}]}},'01234'));
  assert.equal(lidlLatest('<a href="/l/prospekte/latest-leaflet-f5771509-f19a-11e9-b196-005056ab0fb6/view/flyer">'), 'latest-leaflet-f5771509-f19a-11e9-b196-005056ab0fb6');
});
