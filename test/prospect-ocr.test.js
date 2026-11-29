import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeFlyerProducts} from '../app/brochures.js';
import {selectRecognizedItems} from '../scripts/prospect-ocr.mjs';

const header='level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext';
const documentRow='1\t1\t0\t0\t0\t0\t0\t0\t1000\t1000\t-1\t';
const tsv=(x,y,text)=>`${header}\n${documentRow}\n5\t1\t1\t1\t1\t1\t${x}\t${y}\t100\t50\t90\t${text}\n`;

test('overlapping OCR crops place products on the original page',()=>{
  const area={x:40,y:40,width:60,height:60};
  const whole=selectRecognizedItems(tsv(520,550,'Schokolade'));
  const overlap=selectRecognizedItems(tsv(200,250,'Schokolade'),[],area);
  const newItem=selectRecognizedItems(tsv(700,650,'Mandeln'),[],area);
  assert.deepEqual(overlap,[{name:'Schokolade',x:55,y:56.5}]);
  assert.deepEqual(mergeFlyerProducts(whole,[...overlap,...newItem]),[
    ...whole,{name:'Mandeln',x:85,y:80.5}
  ]);
});

test('a TSV line spanning two columns yields both product positions',()=>{
  const text=tsv(100,200,'Schokolade')+'5\t1\t1\t1\t1\t2\t700\t200\t100\t50\t90\tMandeln\n';
  assert.deepEqual(selectRecognizedItems(text),[
    {name:'Schokolade',x:15,y:22.5},
    {name:'Mandeln',x:75,y:22.5}
  ]);
});

test('Edeka OCR recovers unambiguous catalog prefixes and single-letter errors',()=>{
  const options={matchStoreNames:true};
  const offer={id:'1',marketId:'edeka/test',name:'Bernard Matthews Puten Steaks oder Nuggets'};
  const prefix=tsv(100,200,'Bernard Matthews Puten Steaks');
  assert.deepEqual(selectRecognizedItems(prefix,[offer]),[]);
  assert.equal(selectRecognizedItems(prefix,[offer],undefined,options)[0]?.offerId,'1');
  assert.deepEqual(selectRecognizedItems(prefix,[offer,{...offer,id:'2',name:'Bernard Matthews Puten Steaks mariniert'}],undefined,options),[]);
  const wine={...offer,id:'3',name:'Castell Silvaner'};
  assert.equal(selectRecognizedItems(tsv(100,200,'Castell Siivaner'),[wine],undefined,options)[0]?.offerId,'3');
  assert.deepEqual(selectRecognizedItems(tsv(100,200,'Castell Silvaner 2'),[{...wine,name:'Castell Silvaner 1'}],undefined,options),[]);
});
