import test from 'node:test';
import assert from 'node:assert/strict';
import {imageURL,packSize,parseNord,parseSued} from '../scripts/import-aldi.mjs';

test('ALDI Nord importiert Originalpreise, Aktionsdaten und Packungsgrößen',()=>{
  const item={objectID:'451',name:'Limo',salesUnit:'0,75-L-Flasche',assets:[{type:'primary',url:'https://s7g10.scene7.com/is/image/aldinord/limo'}],promotionPrices:[{
    priceValue:.99,strikePrice:{strikePriceValue:1.99},priceTagLabels:{promoText1:'-50 %'},
    validFromLocalDate:'2026-12-03',validUntilLocalDate:'2026-12-09'
  }]};
  const apiData=JSON.stringify([['OFFER_GET',{res:{algoliaDataMap:{451:item,452:{...item,isRecall:true}}}}]]);
  const html='<script id="__NEXT_DATA__" type="application/json">'+JSON.stringify({props:{pageProps:{apiData}}})+'</script>';
  const [row,...rest]=parseNord(html);
  assert.equal(rest.length,0);
  assert.deepEqual([row.edition,row.name,row.price,row.unit,row.size,row.start,row.end],['Nord','Limo',.99,'ml',750,'2026-12-03','2026-12-09']);
  assert.deepEqual([row.originalPrice,row.discountPercent],[1.99,50]);
  assert.equal(row.image,'https://s7g10.scene7.com/is/image/aldinord/limo?wid=240');
  assert.equal(imageURL('https://s7g10.scene7.com.example.com/img'),'');
  assert.deepEqual(packSize('12x100-g-Packung'),{size:1200,unit:'g'});
  assert.deepEqual(packSize('6er-Packung'),{size:6,unit:'Stk'});
});

test('ALDI Süd verwendet den veröffentlichten Wochenzeitraum auch über den Jahreswechsel',()=>{
  const data=[{sku:1,name:2,onSaleDate:-1,sellingSize:3,price:4},'941','Joghurt','500 g',
    {amountRelevant:5,wasPriceDisplay:6,savingsDisplay:7,comparisonDisplay:8},149,'1,99 €','25 %','2,98 €/kg'];
  const html='<p>Angebote der aktuellen Woche. Mo., 28.12. – Sa., 02.01.</p><script id="__NUXT_DATA__">'+JSON.stringify(data)+'</script>';
  const [row]=parseSued(html,undefined,'2027-01-01',true);
  assert.deepEqual([row.edition,row.price,row.size,row.start,row.end],['Süd',1.49,500,'2026-12-28','2027-01-02']);
  assert.deepEqual([row.originalPrice,row.discountPercent],[1.99,25]);
  assert.equal(parseSued(html.replace('1,99 €','2,98 €/kg'),undefined,'2027-01-01',true)[0].originalPrice,undefined);
  assert.throws(()=>parseSued(html.replace('Angebote der aktuellen Woche.',''),undefined,'2027-01-01',true));
});
