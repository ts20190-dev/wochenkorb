import test from 'node:test';
import assert from 'node:assert/strict';
import {brochureImage,brochurePageIndex,matchesBrochure} from '../app/brochures.js';
import {parseLidlBook,parseSuedBook} from '../scripts/import-brochures.mjs';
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
      {id:'missing',left:20,top:30,width:10,height:20}
    ]}]
  }};
  const book=parseLidlBook(data,'01234');
  assert.deepEqual(book.pages[0].hotspots,[{x:25,y:40,offerId:parseLidl(data,'01234')[0].id}]);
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
