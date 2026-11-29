import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nearbyMarkets,searchMarkets} from '../app/markets.js';

const directory=JSON.parse(readFileSync(new URL('../app/markets.json',import.meta.url),'utf8'))
  .map(([id,chain,name,lat,lon,postcode,city,edition,address])=>({id,chain,name,lat,lon,postcode,city,edition,address}));

test('Standortsuche findet mehrere Ketten und die richtige belegte ALDI-Region',()=>{
  for(const [lat,lon,edition] of [[52.52,13.40,'Nord'],[48.14,11.58,'Süd']]){
    const results=nearbyMarkets(directory,lat,lon);
    assert.deepEqual(new Set(results.map(row=>row.chain)),new Set(['Aldi','Lidl','Edeka']));
    assert.equal(results.find(row=>row.chain==='Aldi').edition,edition);
    assert.ok(results[0].km<5);
  }
});

test('Filialen lassen sich auch ohne Standortfreigabe mit PLZ oder Ortsnamen finden',()=>{
  assert.ok(searchMarkets(directory,'10115').some(row=>row.postcode==='10115'));
  assert.ok(searchMarkets(directory,'Muenchen').some(row=>row.city==='München'));
  assert.ok(searchMarkets(directory,'München').some(row=>row.city==='München'));
  assert.deepEqual(searchMarkets(directory,'10'),[]);
});
