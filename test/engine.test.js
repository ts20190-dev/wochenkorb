import test from 'node:test';
import assert from 'node:assert/strict';
import {activeOffers, adjustListQuantity, comparePrice, consumption, daycareLines, forShoppingGroup, lastPaidPrice, matchingIngredients, needsForPlan, optimize, pantryBasics, planWeek, previousRecipeBook, receiptLines, recipeBook, recipeCosts, recipeOfferSuggestions, regionalBranchOffers, requestedIngredients, shift, withRecentPrices} from '../app/engine.js';
import {normalizeOffer} from '../scripts/import-offers.mjs';

const start='2026-02-02';
const dates={start,end:shift(start,6),region:'bundesweit',shelfDays:20};
const item={name:'Reis',unit:'g',quantity:1200,pack:1000,cost:3,neededThrough:shift(start,5)};
const deal={...dates,id:'deal',store:'Aldi',name:'Reis',unit:'g',size:600,price:2};

test('Sieben Tage planen, Menge für Reste verdoppeln und unerwünschte Zutaten meiden',()=>{
  const plan=planWeek({start,portions:3,effort:25,catalog:previousRecipeBook,avoid:'Lachs',daycare:{[start]:'Nudeln mit Soße'}});
  assert.equal(plan.length,7);
  assert.ok(plan.every(p=>p.recipe!=='lachs'));
  assert.notEqual(previousRecipeBook[plan[0].recipe].group,'nudeln');
  assert.equal(plan[2].portions,6);
  assert.equal(plan[3].recipe,plan[2].recipe);
  assert.equal(plan[3].leftover,true);
  assert.ok(new Set(plan.map(p=>p.recipe)).size>=5);
});
test('Vorrat nur einmal und nur bis zum Haltbarkeitsdatum berücksichtigen',()=>{
  const plan=[{day:start,recipe:'pasta',portions:4},{day:shift(start,1),recipe:'pasta',portions:4},{day:shift(start,2),recipe:'pasta',portions:4,leftover:true}];
  const noodles=needsForPlan(plan,[{name:'Nudeln',unit:'g',quantity:500,expiry:start}]).find(item=>item.name==='Nudeln');
  assert.equal(noodles.quantity,300);
});
test('Grundzutaten lassen sich abwählen und erfasste Mengen gehen vor',()=>{
  const catalog={test:{ingredients:[
    {...item,name:'Pfeffer',quantity:15},
    {...item,name:'Mehl',quantity:400},
    {...item,name:'Mandelmehl',quantity:200},
    item
  ]}};
  const plan=[{day:start,recipe:'test',portions:4}];
  const stock=[{name:'Weizenmehl',unit:'g',quantity:100,expiry:start}];
  assert.deepEqual(needsForPlan(plan,stock,catalog,pantryBasics()).map(row=>[row.name,row.quantity]),[
    ['Mehl',300],['Mandelmehl',200],['Reis',1200]
  ]);
  const changed=pantryBasics(id=>({pepper:false,rice:true})[id]);
  assert.deepEqual(needsForPlan(plan,stock,catalog,changed).map(row=>row.name),['Pfeffer','Mehl','Mandelmehl']);
});
test('Alte Einträge bleiben auf der Familienliste und Sonderkäufe bleiben aus der Kaufhistorie',()=>{
  const base={name:'Mehl',quantity:500,unit:'g',store:'Lidl',price:2};
  const family=[{...base,day:start},{...base,groupId:'',day:shift(start,7),price:3}];
  const holiday=[{...base,groupId:'shopping-group:holiday',day:shift(start,8),price:1}];
  const rows=[...family,...holiday,{...base,groupId:'shopping-group:christmas',day:shift(start,9)}];
  assert.deepEqual(forShoppingGroup(rows),family);
  assert.deepEqual(forShoppingGroup(rows,'shopping-group:holiday'),holiday);
  assert.equal(consumption(forShoppingGroup(rows),[],shift(start,9))[0].purchases,2);
  assert.equal(withRecentPrices([{...item,name:'Mehl'}],forShoppingGroup(rows),'Lidl',shift(start,9))[0].cost,6);
});
test('Packungen, Budget, Haltbarkeit und Marktlimit einhalten',()=>{
  assert.equal(optimize([item],[deal],5,1,'Lidl',start).lines[0].packs,2);
  assert.equal(optimize([item],[deal],5,1,'Lidl',start).total,4);
  assert.equal(optimize([item],[{...deal,shelfDays:2}],5,1,'Lidl',start).lines[0].store,'Lidl');
  const other={...item,name:'Mehl',quantity:1000};
  assert.equal(optimize([item,other],[deal],7,2,'Lidl',start).count,2);
  assert.equal(optimize([item,other],[deal],10,2,'Lidl',start).count,1);
  assert.equal(activeOffers([deal],shift(start,7)).length,0);
});
test('Kaufintervalle brauchen zwei Tage und erhöhen die Leerwahrscheinlichkeit mit der Zeit',()=>{
  const purchase={name:'Milch',quantity:1000,unit:'ml',day:start};
  const rows=[purchase,{...purchase,day:shift(start,7)}];
  assert.equal(consumption([purchase,purchase],[],start).length,0);
  const near=consumption(rows,[],shift(start,8))[0];
  const late=consumption(rows,[],shift(start,16))[0];
  assert.ok(late.probability>near.probability);
  assert.ok(late.estimated<near.estimated);
});
test('OCR-Text für Beleg und Kita strukturieren',()=>{
  assert.deepEqual(receiptLines('Milch 1,29 A\nSumme 1,29\nKarotten 2.39'),[{name:'Milch',price:1.29},{name:'Karotten',price:2.39}]);
  assert.deepEqual(daycareLines('Speisekarte\nMontag: Nudeln\nmit Soße\nMittwoch Kartoffeln'),['Nudeln mit Soße','','Kartoffeln','','']);
});
test('Import ist reproduzierbar, validiert Daten und entfernt URL-Geheimnisse',()=>{
  const row=normalizeOffer('Aldi',deal,'https://example.org/feed?key=secret');
  assert.equal(row.source,'https://example.org');
  assert.equal(row.id,normalizeOffer('Aldi',{...deal,price:3},'https://example.org/feed').id);
  assert.throws(()=>normalizeOffer('Aldi',{...deal,start:'2026-02-30'},'https://example.org'));
});

test('Jüngste passende Kaufpreise verbessern die Schätzung im Stammmarkt',()=>{
  const history=[{name:'Reis',quantity:500,unit:'g',price:1.25,store:'Lidl',day:start}];
  assert.equal(withRecentPrices([item],history,'Lidl',start)[0].cost,2.5);
  assert.equal(withRecentPrices([item],history,'Aldi',start)[0].cost,item.cost);
});

test('Angebote mit passender Produktvariante verwenden, verarbeitete Zutaten auslassen',()=>{
  const tomato={name:'Tomaten',unit:'g',quantity:400,pack:500,cost:3,neededThrough:start};
  const offer={...deal,name:'Cherry-Rispentomaten',size:500,price:1.49,edition:'Nord'};
  const result=optimize([tomato],[offer],2,1,'Aldi',start);
  assert.equal(result.lines[0].offerId,offer.id);
  assert.equal(result.lines[0].offerEdition,'Nord');
  assert.equal(result.total,1.49);
  const dried={...offer,name:'Getrocknete Tomaten'};
  assert.equal(optimize([tomato],[dried],2,1,'Aldi',start).lines[0].estimate,true);
});

test('Eigene Rezepte sind auffindbar und ihre Zutaten werden auf die gewählte Portionszahl skaliert',async()=>{
  const {searchRecipes,recipeIngredients}=await import('../app/engine.js');
  const ingredients=recipeIngredients('0,5 kg Grünkohl\n2 Stück Zwiebeln');
  const recipe={id:'recipe:test',name:'Grünkohlpfanne',group:'grünkohl',servings:2,minutes:30,ingredients,own:true};
  const catalog={...recipeBook,[recipe.id]:recipe};
  assert.deepEqual(searchRecipes(catalog,'grunkohl zwiebel').map(item=>item.id),[recipe.id]);
  const day={day:start,portions:3,recipe:recipe.id};
  const needs=needsForPlan([day],[],catalog);
  assert.equal(needs.find(item=>item.name==='Grünkohl').quantity,750);
  const shopping=optimize(needs,[],80,1,'Lidl',start).lines.find(item=>item.name==='Grünkohl');
  assert.equal(shopping.price,null);
  assert.equal(shopping.quantity,750);
  assert.throws(()=>recipeIngredients('eine Handvoll Spinat'));
});

test('Wochenvorschläge lassen bereits geplante Tage frei und planen daneben keine zusätzlichen Reste ein',()=>{
  const fixed=[{day:shift(start,3),recipe:'pasta',portions:4}];
  const plan=planWeek({start,portions:4,effort:25,fixed,catalog:previousRecipeBook});
  assert.ok(!plan.some(meal=>meal.day===fixed[0].day));
  assert.equal(plan.find(meal=>meal.day===shift(start,2)).portions,4);
});
test('Wochenvorschläge berücksichtigen mehrere Wunschzutaten und verteilen sie über die Woche',()=>{
  const recipe=(id,names)=>({id,name:id,group:id,minutes:20,ingredients:names.map(name=>({...item,name}))});
  const catalog={
    plain:recipe('plain',['Kartoffeln']),
    one:recipe('one',['Jasminreis']),
    both:recipe('both',['Paprika','Hähnchenbrust']),
    seasoning:recipe('seasoning',['Paprikapulver'])
  };
  const preferred=requestedIngredients('Reis, Paprika + Hahnchen; REIS');
  assert.equal(preferred.length,3);
  assert.deepEqual(matchingIngredients(catalog.both,preferred),['Paprika','Hahnchen']);
  assert.deepEqual(matchingIngredients(catalog.seasoning,preferred),[]);
  const plan=planWeek({start,portions:4,effort:30,catalog,preferred});
  assert.deepEqual(plan.slice(0,2).map(meal=>meal.recipe),['both','one']);
  const withFixed=planWeek({start,portions:4,effort:30,catalog,preferred,fixed:[{day:shift(start,2),recipe:'both'}]});
  assert.equal(withFixed[0].recipe,'one');
});

test('Importierte Mengen, Haushaltsmaße und Gewürze bleiben nutzbar',async()=>{
  const {recipeIngredients}=await import('../app/engine.js');
  const list=recipeIngredients('400 g Rinderhackfleisch\n2 Ei(er)\n1 m.-große Zwiebel(n)\n½ Bund Petersilie\n1 TL, gehäuft Kreuzkümmel\netwas Oregano',{imported:true});
  assert.deepEqual(list.map(item=>[item.name,item.quantity]),[
    ['Rinderhackfleisch',400],['Eier',2],['Zwiebeln',1],['Petersilie',.5],
    ['1 TL, gehäuft Kreuzkümmel',0],['etwas Oregano',0]
  ]);
  assert.equal(list[3].measure,'Bund');
  const custom={...previousRecipeBook.pasta,id:'recipe:chefkoch',ingredients:list};
  assert.ok(needsForPlan([{day:start,recipe:custom.id,portions:4}],[],{[custom.id]:custom})
    .every(item=>!item.unmeasured&&item.quantity>0));
});

test('Chefkoch-Import löst Rezeptbild, Autor und verschachtelte Schritte auf',async()=>{
  const {chefkochRecipeURL,parseChefkochRecipe}=await import('../supabase/functions/import-chefkoch/recipe.mjs');
  const url='https://www.chefkoch.de/rezepte/12345678/Test.html';
  const image='https://img.chefkoch-cdn.de/rezepte/12345678/bilder/1/test.jpg';
  const html='<script type="application/ld+json">'+JSON.stringify({'@graph':[
    {'@type':'Recipe',name:'Testgericht von Person',author:{'@id':'author'},image:{'@id':'plate'},recipeYield:['4 Portionen'],
      prepTime:'PT10M',cookTime:'PT15M',recipeIngredient:['300 g Kartoffeln'],
      recipeInstructions:[{'@type':'HowToSection',itemListElement:[{text:'Schälen &amp; waschen.'},{text:'Kochen.'}]}]},
    {'@type':'ImageObject','@id':'plate',contentUrl:image},{'@type':'Person','@id':'author',name:'Person'}
  ]})+'</script>';
  assert.equal(chefkochRecipeURL(url+'?utm_source=ios#details'),url);
  assert.equal(chefkochRecipeURL('https://www.chefkoch.de.example.org/rezepte/12345678/Test.html'),null);
  assert.deepEqual(parseChefkochRecipe(html,url),
    {name:'Testgericht',author:'Person',source:url,image,servings:4,minutes:25,ingredients:'300 g Kartoffeln',instructions:'Schälen & waschen.\n\nKochen.'});
});


test('Mengenänderungen verwenden Packungsgrößen und runden den Preis ohne Rundungsdrift',()=>{
  const item={quantity:1500,unit:'g',packs:3,price:4.99};
  const fewer=adjustListQuantity(item,-1);
  assert.equal(fewer.quantity,1000);
  assert.equal(fewer.price,3.33);
  assert.equal(adjustListQuantity(fewer,1).price,4.99);
  const single=adjustListQuantity(fewer,-1);
  assert.equal(adjustListQuantity(single,-1),single);
  const loose={quantity:20,unit:'g',price:null};
  assert.equal(adjustListQuantity(adjustListQuantity(loose,1),-1).quantity,20);
});

test('Preisvergleich verwendet den jüngsten Kauf mit gleicher Einheit und rechnet auf die Zielmenge um',()=>{
  const item={name:'Milch',quantity:1000,unit:'ml',price:1.5};
  const history=[
    {name:'Milch',day:'2026-02-01',quantity:500,unit:'ml',price:1},
    {name:'Milch',day:'2026-02-02',quantity:1,unit:'Stk',price:3}
  ];
  const previous=lastPaidPrice(item,history,start);
  assert.deepEqual(comparePrice(item,previous),{amount:.5,percent:25,cheaper:true});
  assert.equal(comparePrice(item,{...previous,price:0}),null);
});


test('Rezeptkosten verwenden anteilige Mengen und kennzeichnen Zutaten ohne Preis',()=>{
  const recipe={servings:4,ingredients:[
    {name:'Tomaten',quantity:400,unit:'g',cost:3,pack:500},
    {name:'Reis',quantity:200,unit:'g',cost:2,pack:1000},
    {name:'Salz',quantity:0,unmeasured:true}
  ]};
  const priced=recipeCosts(recipe,2,{day:start,store:'Lidl',
    offers:[{...dates,store:'Lidl',name:'Tomaten',unit:'g',size:500,price:2,originalPrice:2.5}],
    purchases:[{day:start,store:'Lidl',name:'Reis',unit:'g',quantity:500,price:1.5}]});
  assert.deepEqual(priced,{lines:[{quantity:200,price:.8,source:'offer',store:'Lidl',discount:{originalPrice:1,discountPercent:20}},
    {quantity:100,price:.3,source:'purchase',store:'Lidl'},{quantity:0,price:null}],total:1.1,missing:1});
  assert.equal(recipeCosts({ingredients:[{name:'Salz',quantity:0,unmeasured:true}]},4).total,null);
});

test('Rezeptkosten finden passende Marktangebote und halten Richtpreise und Einkaufsmenge auseinander',()=>{
  const needs=[{name:'Frische Tomaten',quantity:400,unit:'g'}, {name:'Kartoffel',quantity:750,unit:'g'}];
  const offer={...dates,id:'tomato',name:'EDEKA Herzstücke Mini Pflaumentomaten',store:'Edeka',unit:'g',size:250,price:1.99};
  const choices=[offer,{...offer,price:1,condition:'App-Preis'},{...offer,price:.5,start:shift(start,1)},
    {...offer,price:.4,name:'Getrocknete Tomaten'}];
  const result=recipeCosts({ingredients:needs},4,{offers:choices,store:'Aldi',day:start});
  assert.deepEqual(result.lines,[{quantity:400,price:3.18,source:'offer',store:'Edeka'},
    {quantity:750,price:1.2,source:'estimate'}]);
  const shopping=optimize(withRecentPrices(needs,[],'Aldi',start),[offer],20,2,'Aldi',start);
  assert.equal(shopping.lines[0].store,'Aldi');
  const withoutEstimate=optimize(needs,[offer],20,2,'Aldi',start);
  assert.deepEqual(withoutEstimate.lines.map(line=>[line.quantity,line.price]),[[500,3.98],[750,null]]);
});

test('Angebotsrezepte verwenden fehlende Zutaten, gültige Filialangebote und ganze Packungen',()=>{
  const catalog={pan:{id:'pan',name:'Gemüsepfanne mit Reis',minutes:25,servings:2,ingredients:[
    {name:'Karotten',quantity:600,unit:'g'},
    {name:'rote Paprika',quantity:250,unit:'g'},
    {name:'grüne Paprika',quantity:250,unit:'g'},
    {name:'Reis',quantity:150,unit:'g'},
    {name:'Öl',quantity:50,unit:'ml'}
  ]}};
  const vegetables=[
    {...dates,store:'Edeka',marketId:'one',name:'Bio Naturland Karotten 1 kg',size:1000,unit:'g',price:1.11},
    {...dates,store:'Edeka',marketId:'one',name:'Spitzpaprika rot 500 g',size:500,unit:'g',price:1.99},
    {...dates,store:'Edeka',marketId:'one',name:'Paprika grün',size:500,unit:'g',price:1.49,start:shift(start,1)},
    {...dates,store:'Edeka',marketId:'two',name:'Paprika grün',size:500,unit:'g',price:1.49}
  ];
  assert.deepEqual(regionalBranchOffers(vegetables,{Edeka:{id:'two'}}),[vegetables[3]]);
  const settings={day:start,portions:4,basics:pantryBasics(),pantry:[{name:'Reis',quantity:300,unit:'g'}],
    offers:regionalBranchOffers(vegetables),requested:['Paprika','Reis']};
  const [result]=recipeOfferSuggestions(catalog,settings);
  assert.deepEqual(result.wanted,['Paprika','Reis']);
  assert.deepEqual(result.missing.map(item=>item.name),['grüne Paprika']);
  assert.deepEqual(result.deals.map(({packs,total})=>[packs,total]),[[2,2.22],[1,1.99]]);
  assert.equal(result.total,4.21);
  const [tomorrow]=recipeOfferSuggestions(catalog,{...settings,day:shift(start,1)});
  assert.equal(tomorrow.deals.length,3);
  assert.deepEqual(recipeOfferSuggestions(catalog,{...settings,avoid:'Paprika'}),[]);
});

test('Prospektprodukte ohne Packungsangabe zählen als Treffer ohne erfundenen Preis',()=>{
  const catalog={meal:{id:'meal',name:'Nudeln mit Tomaten',minutes:15,ingredients:[
    {name:'Tomaten',quantity:3,unit:'Stk'},{name:'Nudeln',quantity:250,unit:'g'}
  ]}};
  const offers=[{...dates,store:'Lidl',name:'Dattelcherrytomaten',priceUnverified:true},
    {...dates,store:'Lidl',name:'Nudeln',priceUnverified:true}];
  const [result]=recipeOfferSuggestions(catalog,{day:start,offers});
  assert.deepEqual(result.deals.map(({packs,total})=>[packs,total]),[[null,null],[null,null]]);
  assert.equal(result.total,null);
});


test('Vorratsauswahl gilt je Gericht und gekochte Gerichte erzeugen keinen Einkaufsbedarf',()=>{
  const recipe={servings:4,ingredients:[{name:'Reis',quantity:200,unit:'g'}]};
  const plan=[{recipe:'a',day:start,portions:4,onHand:['reis|g']},
    {recipe:'a',day:shift(start,1),portions:4},{recipe:'a',day:shift(start,2),portions:4,cooked:true}];
  assert.equal(needsForPlan(plan,[{name:'Reis',quantity:50,unit:'g'}],{a:recipe})[0].quantity,200);
});

test('Ein passendes gültiges Angebot beeinflusst den Wochenvorschlag',()=>{
  const catalog={
    pasta:{id:'pasta',name:'Pasta',group:'pasta',minutes:20,ingredients:[{name:'Nudeln',quantity:200,unit:'g'}]},
    rice:{id:'rice',name:'Reis',group:'reis',minutes:20,ingredients:[{name:'Reis',quantity:200,unit:'g'}]}
  };
  const settings={start,portions:4,effort:30,catalog};
  assert.equal(planWeek(settings)[0].recipe,'pasta');
  assert.equal(planWeek({...settings,offers:[deal]})[0].recipe,'rice');
  assert.equal(planWeek({...settings,offers:[{...deal,start:shift(start,1)}]})[0].recipe,'pasta');
});

test('Die Rezeptsammlung enthält die 45 Gerichte mit Quellen und Zutaten für den Wochenplan',async()=>{
  const {searchRecipes}=await import('../app/engine.js');
  const recipes=searchRecipes(recipeBook,'');
  assert.equal(recipes.length,45);
  assert.deepEqual(Object.fromEntries(['chefkoch','hellofresh','marleyspoon'].map(provider=>[
    provider, recipes.filter(recipe=>recipe.provider===provider).length
  ])),{chefkoch:30,hellofresh:14,marleyspoon:1});
  assert.equal(new Set(recipes.map(recipe=>recipe.image)).size,45);
  const imageHosts={chefkoch:'img.chefkoch-cdn.de',hellofresh:'img.hellofresh.com',marleyspoon:'marleyspoon.com'};
  for(const recipe of recipes){
    const image=new URL(recipe.image);
    assert.equal(image.protocol,'https:');
    assert.equal(image.hostname,imageHosts[recipe.provider]);
    assert.match(recipe.source,/^https:\/\//);
    assert.ok(recipe.servings>0&&recipe.minutes>0&&recipe.instructions);
    assert.ok(recipe.ingredients.some(item=>item.quantity>0&&item.name));
  }
  assert.deepEqual(searchRecipes(recipeBook,'Bolognese Spaghetti Pack').map(recipe=>recipe.id),['spaghetti-bolognese-pack']);
  assert.match(recipeBook['spaghetti-bolognese-pack'].instructions,/fertigen Spaghetti-Bolognese-Pack/);
  assert.equal(searchRecipes(recipeBook,'Pasta mit Ofentomaten').length,0);
  const plan=planWeek({start,portions:4,effort:35});
  assert.equal(plan.length,7);
  assert.ok(plan.every(meal=>recipeBook[meal.recipe]));
  const fettuccine=needsForPlan([{day:start,recipe:'haehnchen-parmigiana',portions:4}],[])
    .find(item=>item.name==='Fettuccine');
  assert.equal(fettuccine.quantity,540);
});

test('Bon behält doppelte Artikel und überspringt Barzahlung und Steuerblock',()=>{
  const text='Birnen 1, 49 A\nBirnen 1,49 A\nSUMME EUR 2,98 *\nBAR 10,00\nRÜCKGELD 7,02\nNETTO 2,79';
  assert.deepEqual(receiptLines(text),[{name:'Birnen',price:1.49},{name:'Birnen',price:1.49}]);
});
