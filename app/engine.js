import {catalogRecipes} from './recipe-catalog.js';

export const today = (date = new Date()) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};
export function shift(day, count) {
  const date = new Date(day + 'T12:00:00');
  date.setDate(date.getDate() + count);
  return today(date);
}
export const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
export const normalize = name => String(name).trim().toLocaleLowerCase('de').replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const euro = value => new Intl.NumberFormat('de-DE', {style:'currency',currency:'EUR'}).format(value);
export const stores = ['Aldi', 'Lidl', 'Edeka'];
export const departments = ['Obst & Gemüse', 'Brot & Backwaren', 'Kühlregal', 'Trockenwaren', 'Tiefkühlung', 'Getränke', 'Haushalt', 'Sonstiges'];
export const basicPantry = [
  {id:'salt',name:'Salz',available:true,aliases:['Speisesalz','Tafelsalz','Jodsalz']},
  {id:'pepper',name:'Schwarzer Pfeffer',available:true,aliases:['Pfeffer','Pfeffer schwarz','Pfeffer gemahlen']},
  {id:'oil',name:'Pflanzenöl',available:true,aliases:['Öl','Speiseöl','neutrales Öl']},
  {id:'vinegar',name:'Essig',available:true},
  {id:'sugar',name:'Zucker',available:true,aliases:['Haushaltszucker','Kristallzucker']},
  {id:'flour',name:'Weizenmehl',available:true,aliases:['Mehl','Weizenmehl Type 405']},
  {id:'olive-oil',name:'Olivenöl'},
  {id:'broth',name:'Gemüsebrühe'},
  {id:'paprika',name:'Paprikapulver',aliases:['Paprikapulver edelsüß']},
  {id:'rice',name:'Reis'},
  {id:'pasta',name:'Nudeln'},
  {id:'oats',name:'Haferflocken'},
  {id:'tomato-paste',name:'Tomatenmark'}
];

const pantryName=name=>normalize(name).replace(/^bio /,'');
const pantryKeys=new Map(basicPantry.flatMap(basic=>[basic.name,...(basic.aliases??[])].map(name=>[pantryName(name),basic.id])));
const pantryKey=name=>{
  const label=pantryName(name), basic=pantryKeys.get(label);
  return basic?'basic:'+basic:label;
};
export const samePantryIngredient = (name,candidate) => pantryKey(name)===pantryKey(candidate);
export function pantryBasics(saved=()=>undefined) {
  return basicPantry.map(basic=>({...basic,available:saved(basic.id)??Boolean(basic.available)}));
}
export const forShoppingGroup = (rows, groupId='') => rows.filter(row=>(row.groupId??'')===groupId);
const ingredient = (name, quantity, unit, dept, cost, pack = quantity) => ({name, quantity, unit, dept:departments[dept], cost, pack});
const tomato = ingredient('Tomaten', 400, 'g', 0, 2.19, 500);
const pasta = ingredient('Nudeln', 300, 'g', 3, 1.19, 500);
const carrot = ingredient('Karotten', 400, 'g', 0, 1.39, 1000);
const potato = ingredient('Kartoffeln', 750, 'g', 0, 2.39, 1500);
const yogurt = ingredient('Naturjoghurt', 250, 'g', 2, 1.09, 500);
const previousRecipes = [
  ['pasta','Pasta mit Ofentomaten',25,'nudeln',[pasta,tomato,ingredient('Mozzarella',125,'g',2,1.19)],'Tomaten mit Öl und Salz bei 210 °C rösten. Nudeln kochen. Mit Tomaten und Mozzarella mischen.'],
  ['blech','Buntes Ofengemüse mit Dip',40,'kartoffel',[potato,carrot,yogurt],'Gemüse würfeln und bei 210 °C mit Öl etwa 30 Minuten rösten. Joghurt würzen und dazu reichen.'],
  ['linsen','Karotten-Linsen-Suppe',30,'suppe',[carrot,ingredient('Rote Linsen',250,'g',3,2.19,500)],'Karotten würfeln, mit Linsen und Gemüsebrühe weich kochen und pürieren.'],
  ['pfanne','Reis-Gemüse-Pfanne',25,'reis',[ingredient('Reis',250,'g',3,1.99,1000),carrot,ingredient('TK-Erbsen',250,'g',4,1.79,450)],'Reis kochen. Gemüse in der Pfanne garen und mit dem Reis abschmecken.'],
  ['omelett','Kartoffel-Omelett',30,'ei',[potato,ingredient('Eier',6,'Stk',2,2.49,10)],'Kartoffeln in dünne Scheiben schneiden und gar braten. Verquirlte Eier zugeben und stocken lassen.'],
  ['wrap','Bohnen-Wraps mit Tomaten',20,'bohnen',[tomato,yogurt,ingredient('Wraps',6,'Stk',3,1.99,6),ingredient('Kidneybohnen',425,'g',3,.99)],'Bohnen abspülen und erwärmen. Wraps mit Bohnen, Tomaten und Joghurt füllen.'],
  ['couscous','Couscous mit Kichererbsen',15,'couscous',[tomato,ingredient('Couscous',250,'g',3,1.69,500),ingredient('Kichererbsen',425,'g',3,.99)],'Couscous quellen lassen und mit abgetropften Kichererbsen, Tomaten und Zitronensaft mischen.'],
  ['salat','Kartoffelsalat mit Erbsen',25,'kartoffel',[potato,yogurt,ingredient('TK-Erbsen',250,'g',4,1.79,450)],'Kartoffeln und Erbsen garen. Mit gewürztem Joghurt und etwas Essig mischen.'],
  ['lachs','Ofenlachs mit Kartoffeln',35,'fisch',[potato,carrot,ingredient('Lachs',500,'g',2,7.99)],'Kartoffeln und Karotten im Ofen rösten. Den Lachs zum Schluss mitgaren.'],
  ['pesto','Nudeln mit Erbsenpesto',20,'nudeln',[pasta,ingredient('TK-Erbsen',250,'g',4,1.79,450),ingredient('Parmesan',100,'g',2,2.99,150)],'Nudeln kochen. Erbsen garen und mit Parmesan, Öl und etwas Kochwasser pürieren.'],
  ['taco','Hähnchen-Fajitas mit Paprika',30,'hähnchen',[ingredient('Hähnchenbrust',450,'g',2,5.49,500),ingredient('Paprika',350,'g',0,2.49,500),ingredient('Wraps',8,'Stk',3,1.99,8),yogurt],'Hähnchen und Paprika in Streifen schneiden. Das Fleisch in Öl mit Paprikapulver und etwas Kreuzkümmel durchbraten, Paprika 5 Minuten mitbraten. Wraps erwärmen, füllen und mit Joghurt servieren.'],
  ['bolognese','Spaghetti Bolognese',40,'nudeln',[ingredient('Spaghetti',360,'g',3,1.19,500),ingredient('Rinderhackfleisch',400,'g',2,5.49,500),ingredient('Passierte Tomaten',500,'ml',3,1.19),ingredient('Zwiebeln',1,'Stk',0,.30),carrot],'Zwiebel und eine nach Geschmack abgemessene Menge Karotten fein würfeln und anschwitzen. Hackfleisch krümelig durchbraten, Tomaten zugeben und 20 Minuten köcheln. Spaghetti kochen und mit der Soße servieren.'],
  ['gnocchi','Cremige Gnocchi mit Spinat',20,'gnocchi',[ingredient('Gnocchi',600,'g',2,1.99,600),ingredient('Blattspinat',250,'g',4,1.99,450),ingredient('Frischkäse',160,'g',2,1.49,200),ingredient('Gemüsebrühe',150,'ml',3,1.19,1000)],'Gnocchi in Öl goldbraun braten. Spinat mit etwas Brühe erhitzen. Frischkäse einrühren, mit Salz und Pfeffer abschmecken und die Gnocchi kurz in der Soße ziehen lassen.'],
  ['curry','Mildes Kokos-Curry mit Kichererbsen',30,'curry',[ingredient('Kichererbsen',480,'g',3,.99,240),ingredient('Kokosmilch',400,'ml',3,1.79),ingredient('Paprika',250,'g',0,2.49,500),ingredient('Reis',260,'g',3,1.99,1000)],'Reis kochen. Paprikawürfel mit mildem Currypulver in Öl anbraten. Kichererbsen abspülen, mit Kokosmilch zugeben und 12 Minuten köcheln. Abschmecken und mit Reis servieren.'],
  ['kartoffelgratin','Kartoffelgratin mit Brokkoli',50,'kartoffel',[potato,ingredient('Brokkoli',400,'g',0,2.49,500),ingredient('Schlagsahne',200,'ml',2,1.19),ingredient('Gouda',150,'g',2,2.49,200)],'Ofen auf 190 °C Ober-/Unterhitze vorheizen. Kartoffeln dünn schneiden und mit Brokkoliröschen in eine Form geben. Sahne mit 100 ml Wasser, Salz und Muskat mischen. Mit Gouda bestreuen und rund 40 Minuten backen, bis die Kartoffeln weich sind.'],
  ['tacos-fisch','Knusprige Fisch-Tacos mit Krautsalat',25,'fisch',[ingredient('Fischstäbchen',450,'g',4,3.49),ingredient('Wraps',8,'Stk',3,1.99,8),ingredient('Weißkohl',350,'g',0,1.79,1000),yogurt,ingredient('Zitronen',1,'Stk',0,.60)],'Fischstäbchen nach Packungsangabe backen. Kohl fein hobeln, mit Salz kurz kneten und mit Joghurt und Zitrone mischen. Warme Wraps mit Krautsalat und Fischstäbchen füllen.'],
  ['chili','Chili sin Carne mit Mais und Bohnen',30,'bohnen',[ingredient('Kidneybohnen',480,'g',3,.99,240),ingredient('Mais',285,'g',3,1.29),ingredient('Passierte Tomaten',500,'ml',3,1.19),ingredient('Paprika',300,'g',0,2.49,500),ingredient('Zwiebeln',1,'Stk',0,.30)],'Zwiebel und Paprika würfeln und in Öl anbraten. Bohnen und Mais abtropfen lassen. Mit Tomaten und mildem Paprikapulver zur Pfanne geben, 18 Minuten köcheln und abschmecken.'],
  ['fladenpizza','Fladenbrotpizza mit Mozzarella',22,'pizza',[ingredient('Fladenbrot',2,'Stk',1,1.49),ingredient('Passierte Tomaten',200,'ml',3,1.19,500),ingredient('Mozzarella',250,'g',2,1.29,125),ingredient('Champignons',200,'g',0,1.99,250)],'Ofen auf 220 °C vorheizen. Fladenbrote längs halbieren und mit gewürzten Tomaten bestreichen. Mit Pilzscheiben und Mozzarella belegen. Rund 12 Minuten backen, bis der Käse bräunt.'],
  ['bratlinge','Hafer-Karotten-Bratlinge mit Gurkendip',35,'bratlinge',[carrot,ingredient('Haferflocken',120,'g',3,1.19,500),ingredient('Eier',2,'Stk',2,2.49,10),ingredient('Gurke',1,'Stk',0,1.19),yogurt],'Karotten fein raspeln und mit Haferflocken, Eiern und Salz mischen. Zehn Minuten quellen lassen, kleine Bratlinge formen und in Öl beidseitig braten. Gurke raspeln und unter den Joghurt rühren.'],
  ['huehnerfrikassee','Hühnerfrikassee mit Reis und Erbsen',35,'reis',[ingredient('Hähnchenbrust',450,'g',2,5.49,500),ingredient('Reis',250,'g',3,1.99,1000),ingredient('TK-Erbsen',200,'g',4,1.79,450),ingredient('Schlagsahne',200,'ml',2,1.19)],'Reis kochen. Hähnchen würfeln und in Öl vollständig durchbraten. Erbsen und Sahne zugeben und 8 Minuten köcheln lassen. Mit Zitronensaft, Salz und Pfeffer abschmecken und mit Reis servieren.'],
  ['pfannkuchen','Herzhafte Pfannkuchen mit Pilzen',30,'pfannkuchen',[ingredient('Weizenmehl',250,'g',3,.99,1000),ingredient('Milch',450,'ml',2,1.19,1000),ingredient('Eier',3,'Stk',2,2.49,10),ingredient('Champignons',300,'g',0,1.99,250),ingredient('Frischkäse',150,'g',2,1.49,200)],'Mehl, Milch, Eier und etwas Salz glatt rühren und dünne Pfannkuchen ausbacken. Pilze kräftig anbraten, Frischkäse mit einem Schuss Wasser einrühren und die Pfannkuchen damit füllen.']

];
// Keep the original IDs resolvable for meals already on the calendar.
export const previousRecipeBook = Object.fromEntries(previousRecipes.map(([id,name,minutes,group,ingredients,instructions]) => [id,{id,name,minutes,group,ingredients,instructions}]));
const regularIngredients=previousRecipes.flatMap(([, , , ,ingredients])=>ingredients);
const regularIngredient=item=>regularIngredients.find(row=>row.unit===item.unit&&sameIngredient(row.name,item.name));
const recipeSearchKey=value=>normalize(String(value??'').normalize('NFD').replace(/\p{M}/gu,''));
export function requestedIngredients(text) {
  const entries=text.split(/[,;\n+]/).map(name=>name.trim()).filter(Boolean);
  return [...new Map(entries.map(name=>[recipeSearchKey(name),name])).values()].slice(0,15);
}
export function matchingIngredients(recipe, requested) {
  return requested.filter(name=>{
    const key=recipeSearchKey(name);
    return recipe.ingredients.some(item=>
      samePantryIngredient(name,item.name)||sameIngredient(name,item.name)||sameIngredient(item.name,name)||
      (' '+recipeSearchKey(item.name)+' ').includes(' '+key+' ')||
      (key==='hahnchen'&&/^hahnchen(?:brust|filet|fleisch)/.test(recipeSearchKey(item.name))));
  });
}
export function searchRecipes(catalog,query){
  const terms=recipeSearchKey(query).split(' ').filter(Boolean);
  return Object.values(catalog).filter(recipe=>{
    const text=recipeSearchKey([recipe.name,recipe.group,...recipe.ingredients.map(item=>item.name)].join(' '));
    return terms.every(term=>text.includes(term));
  });
}

const basicUnits=/^(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|stk\.?|stücke|stück)\s+(.{1,100})$/iu;
const importUnits=/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)\s+(?:(kg|g|ml|l|stk\.?|stücke|stück|bund|dosen?|packung(?:en)?|pck\.?|becher|gläser|glas|zehen?|scheiben?|tassen?|tuben?|zweige?|blätter|stängel|tl|el|prisen?)\s+)?(.{1,200})$/iu;
const symbols={ '½':'1/2','¼':'1/4','¾':'3/4','⅓':'1/3','⅔':'2/3','⅛':'1/8' };

function recipeAmount(value){
  return (value??'').split(/\s+/).reduce((sum,part)=>{
    const [number,divisor]=part.replace(',','.').split('/').map(Number);
    return sum+number/(divisor??1);
  },0);
}
function recipeIngredientName(text){
  return text.replace(/^m\.-große[nr]?\s+|^(?:kleine|große|mittelgroße)[nr]?\s+/i,'')
    .replace(/([\p{L}])\((er|en|n|e|s)\)(?=\W|$)/gu,'$1$2')
    .replace(/\s*\([^)]*\)\s*$/,'').trim().slice(0,100);
}
export function recipeIngredients(text,{imported=false}={}){
  return text.split(/\r?\n/).map(row=>row.trim()).filter(Boolean).map(row=>{
    const prepared=imported?row.replace(/[½¼¾⅓⅔⅛]/g,char=>' '+symbols[char]).replace(/\b(TL|EL),/gi,'$1 ').trim():row;
    const match=prepared.match(imported?importUnits:basicUnits);
    const name=imported?recipeIngredientName(match?.[3]??''):(match?.[3]??'').trim();
    const label=(match?.[2]??'').toLowerCase();
    const amount=recipeAmount(match?.[1])*(label==='kg'||label==='l'?1000:1);
    const uncertain=!name||!(amount>0&&amount<=100000)||
      (imported&&(/^(?:tl|el|prisen?)$/.test(label)||/^[-–—,\/]/.test(name)));
    if(uncertain){
      if(imported) return {name:row.slice(0,200),quantity:0,unit:'Stk',unmeasured:true};
      throw Error('Zutat bitte mit Menge und Einheit schreiben, etwa „250 g '+(name||'Nudeln')+'“.');
    }
    const unit=label==='kg'||label==='g'?'g':label==='ml'||label==='l'?'ml':'Stk';
    const similar=regularIngredient({name,unit});
    const measure=imported&&unit==='Stk'&&!/^(?:stk\.?|stücke|stück)?$/.test(label)?match[2]:'';
    return {name,quantity:amount,unit,dept:similar?.dept??'Sonstiges',pack:similar?.pack??null,cost:similar?.cost??null,
      ...(imported?{original:row.slice(0,240)}:{}),...(measure?{measure}:{})};
  });
}

export function planWeek({start, portions, effort, avoid='', preferred=[], ratings={}, pantry=[], daycare={}, history=[], catalog=recipeBook, fixed=[], offers=[]}) {
  const used = new Map();
  const avoided = avoid.split(',').map(normalize).filter(Boolean);
  const available = pantry.map(p => ({...p}));
  const result = [];
  const reserved=new Map(fixed.map(meal=>[meal.day,meal]));
  const wanted=new Set(preferred);
  const matching=new Map(Object.values(catalog).map(recipe=>[recipe.id,matchingIngredients(recipe,preferred)]));
  for(const meal of fixed) for(const ingredient of matching.get(meal.recipe)??[]) wanted.delete(ingredient);
  let leftovers = null;
  for (let offset = 0; offset < 7; offset++) {
    const day = shift(start, offset);
    const lunch = normalize(daycare[day] ?? '');
    const planned=reserved.get(day);
    if(planned){
      const group=(catalog[planned.recipe]??previousRecipeBook[planned.recipe])?.group;
      if(group) used.set(group,(used.get(group)??0)+1);
      leftovers=null;
      continue;
    }
    if (leftovers && !lunch.includes(leftovers.group)) {
      result.push({day, recipe: leftovers.id, portions, leftover: true});
      leftovers = null;
      continue;
    }
    leftovers = null;
    const deals = activeOffers(offers, day);
    const options = Object.values(catalog).filter(recipe => !avoided.some(word => normalize(recipe.name).includes(word) || recipe.ingredients.some(i => normalize(i.name).includes(word))));
    const score = recipe => {
      const amount = recipe.ingredients.reduce((total, item) => item.unmeasured?total:total + Math.min(1, available.filter(p => normalize(p.name) === normalize(item.name) && p.unit === item.unit && (!p.expiry || p.expiry >= day)).reduce((n,p) => n + p.quantity * (p.expiry && daysBetween(day,p.expiry) <= 2 ? 1.7 : 1),0) / (item.quantity * portions/(recipe.servings??4))),0);
      const preferredScore=matching.get(recipe.id).reduce((total,name)=>total+(wanted.has(name)?6:.5),0);
      return amount * 2 + Math.min(4, recipeOfferMatches(recipe, deals).length * 2) + preferredScore + (ratings[recipe.id] ?? 0) * 3 + (recipe.own?1.5:0) - (used.get(recipe.group) ?? 0) * 5 - (lunch.includes(recipe.group) ? 8 : 0) - Math.max(0, recipe.minutes - effort) / 3 - history.filter(h => h.recipe === recipe.id && h.day < start && daysBetween(h.day,start) <= 10).length;
    };
    const recipe = options.sort((a,b) => score(b)-score(a))[0];
    if (!recipe) break;
    for(const ingredient of matching.get(recipe.id)) wanted.delete(ingredient);
    used.set(recipe.group, (used.get(recipe.group) ?? 0) + 1);
    const nextLunch = normalize(daycare[shift(day,1)] ?? '');
    const double = offset === 2 && !reserved.has(shift(day,1)) && !nextLunch.includes(recipe.group);
    const servings = portions * (double ? 2 : 1);
    for (const item of recipe.ingredients) {
      if(item.unmeasured) continue;
      let needed = item.quantity * servings / (recipe.servings??4);
      for (const p of available.filter(p => normalize(p.name) === normalize(item.name) && p.unit === item.unit && (!p.expiry || p.expiry >= day)).sort(byExpiry)) {
        const take = Math.min(p.quantity, needed);
        p.quantity -= take;
        needed -= take;
      }
    }
    result.push({day, recipe:recipe.id, portions:servings, leftover:false});
    if (double) leftovers = recipe;
  }
  return result;
}
const byExpiry = (a,b) => (a.expiry || '9999').localeCompare(b.expiry || '9999');
export function needsForPlan(plan, pantry, catalog=recipeBook, basics=[]) {
  const stock = pantry.map(p => ({...p})).sort(byExpiry);
  const assumed = new Set(basics.filter(entry=>entry.available).map(basic=>basic.id));
  const needs = new Map();
  for (const meal of plan.filter(m => !m.leftover && !m.cooked).sort((a,b) => a.day.localeCompare(b.day))) {
    const recipe=catalog[meal.recipe]??previousRecipeBook[meal.recipe];
    if(!recipe) continue;
    for (const item of recipe.ingredients) {
      if(item.unmeasured) continue;
      const tracked=stock.filter(p=>p.unit===item.unit&&samePantryIngredient(p.name,item.name));
      if(!tracked.length&&assumed.has(pantryKeys.get(pantryName(item.name)))) continue;
      let amount = item.quantity * meal.portions / (recipe.servings??4);
      const key = pantryKey(item.name) + '|' + item.unit;
      const onHandKey=normalize(item.name)+'|'+item.unit;
      for (const p of tracked.filter(p=>!p.expiry||p.expiry>=meal.day)) {
        const take = Math.min(p.quantity, amount);
        p.quantity -= take;
        amount -= take;
      }
      if (amount > 0 && !meal.onHand?.includes(onHandKey)) needs.set(key,{...item,quantity:(needs.get(key)?.quantity ?? 0)+amount, neededThrough:meal.day});
    }
  }
  return [...needs.values()];
}
export const activeOffers = (offers, day = today()) => offers.filter(o => o.start <= day && day <= o.end);
const ingredientVariants = {
  tomaten: /^(?:mini ?)?(?:(?:cherry|cocktail|roma|rispen|dattel|fleisch|pflaumen|honig) ?)*tomaten$/,
  karotten: /^(?:bund ?|speise ?)?(?:karotten|möhren|mohren)$/,
  kartoffeln: /^(?:(?:speise|früh|fruh) ?)?kartoffeln(?: festkochend| mehligkochend| vorwiegend festkochend)?$/,
  paprika: /^(?:(?:rote|gelbe|grüne) )?(?:spitz ?paprika|paprika)(?: rot| gelb| grün| mix)?$/,
  'rote paprika': /^(?:rote (?:spitz ?)?paprika|(?:spitz ?)?paprika rot)$/,
  'gelbe paprika': /^(?:gelbe (?:spitz ?)?paprika|(?:spitz ?)?paprika gelb)$/,
  'grüne paprika': /^(?:grüne (?:spitz ?)?paprika|(?:spitz ?)?paprika grün)$/,
  champignons: /^(?:(?:braune|weisse) )?champignons(?: braun| weiss)?$/,
  gurke: /^(?:salatgurken?|gurken?|mini ?gurken)$/,
  hokkaidokürbis: /^(?:fränkischer )?hokkaido ?kürbis$/,
  zwiebeln: /^(?:speise ?)?zwiebeln?$/,
  frischkäse: /^(?:doppelrahm )?frischkäse(?: natur)?$/,
  reis: /^(?:jasmin|basmati|langkorn|natur|parboiled|vollkorn) ?reis$/,
  nudeln: /^(?:hartweizen )?(?:pasta|spaghetti|penne|fusilli|rigatoni|makkaroni)$/,
  milch: /^(?:haltbare milch|vollmilch|frischmilch|h milch)(?: \d+(?: \d+)?(?: prozent)? (?:fett|haltbare fettarme milch))?$/,
  rinderhackfleisch: /^(?:rinderhack|rinder hackfleisch|hackfleisch vom rind)$/,
  'gemischtes hackfleisch': /^(?:hackfleisch gemischt|hackfleisch halb halb|hackfleisch vom rind und schwein)$/,
  naturjoghurt: /^(?:bio )?joghurt natur$|^(?:bio )?naturjoghurt(?: mild)?$/,
  lachs: /^(?:schottische[sr]? )?lachsfilets?(?: natur| mit haut| ohne haut)?$/,
  hähnchenbrustfilet: /^(?:hähnchen ?brust(?: ?filets?)?|hähnchenbrust innenfilets?)$/
};
const ingredientNames = new Map([
  ['tomate','tomaten'],['karotte','karotten'],['möhre','karotten'],['möhren','karotten'],
  ['kartoffel','kartoffeln'],['zwiebel','zwiebeln'],['ei','eier'],['salatgurke','gurke'],
  ['rinder hackfleisch','rinderhackfleisch'],['rinderhack','rinderhackfleisch'],
  ['lachsfilet','lachs'],['lachsfilets','lachs'],['hähnchenbrust','hähnchenbrustfilet'],
  ['hokkaido kürbis','hokkaidokürbis'],['rote spitzpaprika','rote paprika'],['gelbe spitzpaprika','gelbe paprika'],
  ['grüne spitzpaprika','grüne paprika'],['braune champignons','champignons']
]);
function ingredientKey(name){
  const key=normalize(name).replace(/^(?:(?:edeka herzstücke|edeka regional|gut günstig|looye|weihenstephan|bio naturland|bio|frisch(?:e|er|es|en)?) )+/,'')
    .replace(/ \d+(?: \d+)? (?:g|kg|ml|l|stk)$/,'');
  return ingredientNames.get(key)??key;
}
function sameIngredientKey(key,label){
  return Boolean(key)&&(key===label||Boolean(ingredientVariants[key]?.test(label)));
}
export function sameIngredient(name, candidate) {
  return sameIngredientKey(ingredientKey(name),ingredientKey(candidate));
}
function matchesIngredientOffer(item,offer){
  return !item.unmeasured&&!item.measure&&offer.unit===item.unit&&Number.isFinite(offer.size)&&offer.size>0&&
    Number.isFinite(offer.price)&&offer.price>=0&&sameIngredient(item.name,offer.name);
}
export function recipeOfferMatches(recipe, offers) {
  return recipe.ingredients.filter(item=>offers.some(offer=>matchesIngredientOffer(item,offer)));
}

export function pantrySuggestions(catalog,{day=today(),pantry=[],basics=[],portions=4,requested=[],avoid='',ratings={}}){
  const fresh=pantry.filter(row=>row.quantity>0&&(!row.expiry||row.expiry>=day));
  const soon=shift(day,2);
  const excluded=avoid.split(',').map(normalize).filter(Boolean);
  return Object.values(catalog).flatMap(recipe=>{
    const names=[recipe.name,...recipe.ingredients.map(item=>item.name)].map(normalize);
    if(excluded.some(word=>names.some(name=>name.includes(word)))) return [];
    const wanted=matchingIngredients(recipe,requested);
    const available=[], urgent=[];
    for(const item of recipe.ingredients){
      if(item.unmeasured||item.measure) continue;
      const rows=fresh.filter(row=>row.unit===item.unit&&samePantryIngredient(row.name,item.name));
      if(rows.length) available.push(item.name);
      if(rows.some(row=>row.expiry&&row.expiry<=soon)) urgent.push(item.name);
    }
    if(requested.length?!wanted.length:!available.length) return [];
    const missing=needsForPlan([{day,recipe:recipe.id,portions}],fresh,catalog,basics);
    return [{recipe,wanted,available,urgent,missing,rating:ratings[recipe.id]??0}];
  }).sort((a,b)=>b.wanted.length-a.wanted.length||b.urgent.length-a.urgent.length||
    a.missing.length-b.missing.length||b.available.length-a.available.length||b.rating-a.rating||a.recipe.minutes-b.recipe.minutes);
}

export function regionalBranchOffers(offers, selectedMarkets={}){
  const preferred=new Map();
  for(const offer of offers){
    if(offer.marketId&&!preferred.has(offer.store)) preferred.set(offer.store,selectedMarkets[offer.store]?.id??offer.marketId);
  }
  return offers.filter(offer=>!offer.marketId||preferred.get(offer.store)===offer.marketId);
}

function recipeDeal(items,offer){
  const priced=!offer.priceUnverified&&!offer.condition&&items.every(item=>matchesIngredientOffer(item,offer));
  const packs=priced?Math.ceil(items.reduce((sum,item)=>sum+item.quantity,0)/offer.size):null;
  return {items,offer,packs,total:packs===null?null:roundPrice(packs*offer.price)};
}

export function recipeOfferSuggestions(catalog, {offers, day=today(), portions=4, pantry=[], basics=[],
  requested=[], avoid='', ratings={}, effort=Infinity, preferredStore}){
  const byMarket=new Map();
  for(const offer of activeOffers(offers,day)){
    const key=offer.marketId||offer.store+'|'+(offer.edition??'');
    if(!byMarket.has(key)) byMarket.set(key,[]);
    byMarket.get(key).push({offer,nameKey:ingredientKey(offer.name)});
  }
  const avoided=avoid.split(',').map(normalize).filter(Boolean);
  const matches=[];
  for(const recipe of Object.values(catalog)){
    const names=[recipe.name,...recipe.ingredients.map(item=>item.name)].map(normalize);
    if(avoided.some(word=>names.some(name=>name.includes(word)))) continue;
    const wanted=matchingIngredients(recipe,requested);
    if(requested.length&&!wanted.length) continue;
    const needed=needsForPlan([{day,recipe:recipe.id,portions}],pantry,catalog,basics);
    const options=[];
    for(const market of byMarket.values()){
      const byOffer=new Map(), missing=[];
      for(const item of needed){
        const key=ingredientKey(item.name);
        const best=market.filter(row=>!item.measure&&sameIngredientKey(key,row.nameKey))
          .map(({offer})=>recipeDeal([item],offer)).sort((a,b)=>(a.total??Infinity)-(b.total??Infinity))[0]?.offer;
        if(best) byOffer.set(best,[...(byOffer.get(best)??[]),item]);
        else missing.push(item);
      }
      if(!byOffer.size) continue;
      const deals=[...byOffer].map(([offer,items])=>recipeDeal(items,offer));
      const priced=deals.filter(deal=>deal.packs!==null);
      const marketOffer=market[0].offer;
      const score=deals.length*2+priced.length+3*deals.length/needed.length
        +(ratings[recipe.id]??0)*1.5-Math.max(0,recipe.minutes-effort)/12
        +Number(marketOffer.store===preferredStore)*.25;
      options.push({recipe,wanted,deals,missing,market:marketOffer,score,
        total:priced.length===deals.length?roundPrice(priced.reduce((sum,deal)=>sum+deal.total,0)):null});
    }
    if(options.length) matches.push(options.sort((a,b)=>b.score-a.score)[0]);
  }
  return matches.sort((a,b)=>b.wanted.length-a.wanted.length||b.score-a.score||a.recipe.minutes-b.recipe.minutes);
}
export function optimize(needs, offers, budget, maxStores, regularStore = 'Lidl', now = today()) {
  const available = activeOffers(offers, now);
  const masks = Array.from({length:7},(_,i)=>stores.filter((_,j)=>(i+1)&(1<<j))).filter(group => group.length <= maxStores);
  const options = masks.map(group => {
    const lines = needs.map(item => {
      const choices = available.filter(o => group.includes(o.store) && matchesIngredientOffer(item,o) && (!o.shelfDays || shift(now,o.shelfDays) >= (item.neededThrough ?? now)));
      if (group.includes(regularStore)) choices.push({size:item.measure?item.quantity:item.pack??item.quantity,price:item.measure?null:item.cost,store:regularStore});
      if (!choices.length) return null;
      return choices.map(o => {
        const packs = Math.ceil(item.quantity/o.size);
        return {...item, store:o.store, quantity:packs*o.size, packs, price:o.price==null?null:Math.round(packs*o.price*100)/100, estimate:!o.id, ...(o.id?{offerId:o.id,offerName:o.name,offerEdition:o.edition}: {})};
      }).sort((a,b)=>(a.price??Infinity)-(b.price??Infinity) || a.quantity-b.quantity)[0];
    });
    if (lines.includes(null)) return null;
    const total = Math.round(lines.reduce((n,l)=>n+(l.price??0),0)*100)/100;
    return {lines,total,count:new Set(lines.map(l=>l.store)).size,missing:lines.filter(line=>line.price==null).length};
  }).filter(Boolean);
  return options.sort((a,b)=>a.missing-b.missing||Number(a.total>budget)-Number(b.total>budget)||a.count-b.count||a.total-b.total)[0] ?? {lines:[],total:0,count:0,missing:0};
}
export function consumption(purchases, pantry, day = today()) {
  const grouped = new Map();
  for (const purchase of purchases.filter(p => p.day <= day)) {
    const key = normalize(purchase.name);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(purchase);
  }
  return [...grouped.values()].flatMap(rows => {
    const dates = [...new Set(rows.map(r=>r.day))].sort();
    if (dates.length < 2) return [];
    const elapsed = Math.max(0,daysBetween(dates.at(-1),day));
    const gaps = dates.slice(1).map((d,i)=>daysBetween(dates[i],d));
    const scale = (7 + gaps.reduce((n,g)=>n+g,0))/(gaps.length+1);
    const spread = Math.max(2, Math.sqrt(gaps.reduce((n,g)=>n+(g-scale)**2,0)/gaps.length));
    const probability = 1/(1+Math.exp(-(elapsed-scale)/spread));
    const latest = rows.filter(r=>r.day===dates.at(-1)).at(-1);
    const verifiedStock = pantry.filter(p=>normalize(p.name)===normalize(latest.name) && p.unit===latest.unit && p.quantity>0 && (!p.expiry || p.expiry>=day));
    const estimated = Math.max(0,(latest.quantity ?? 1)*(1-elapsed/scale));
    return [{name:latest.name,unit:latest.unit, probability, estimated, interval:scale, stock:verifiedStock.reduce((n,p)=>n+p.quantity,0), purchases:dates.length}];
  }).sort((a,b)=>b.probability-a.probability);
}
export function parseReceipt(text) {
  const rows=[];
  let total=null;
  for(const raw of text.split(/\r?\n/)){
    const line=raw.trim();
    const match=line.match(/^(.+?)\s+([0-9Oo]{1,5})\s*[,.]\s*([0-9Oo]{2})\s*(?:EUR|€)?\s*[A-D*]?\s*$/i);
    if(/^\s*(?:bar(?:zahlung)?|r[üu]ckgeld|rueckgeld|wechselgeld|gegeben|kartenzahlung|enthaltene\s+mehrwertsteuer|mwst|netto)\b/i.test(line)) break;
    if(!match) continue;
    const name=match[1].trim();
    const price=Number((match[2]+'.'+match[3]).replace(/o/gi,'0'));
    if(/^(?:summe|gesamt(?:betrag|summe)?|endsumme|total)\b/i.test(name)){
      total=price;
      continue;
    }
    if(!/\p{L}/u.test(name)||/steuer|rabatt|zwischensumme|mwst|\d\s*%/i.test(name)) continue;
    rows.push({name,price});
  }
  const cents=rows.reduce((sum,row)=>sum+Math.round(row.price*100),0);
  return {rows,total,sum:cents/100,balanced:total!==null&&Math.round(total*100)===cents};
}
export function receiptLines(text) {
  return parseReceipt(text).rows;
}
export function daycareLines(text) {
  const weekdays=['montag','dienstag','mittwoch','donnerstag','freitag'];
  const lines=text.split(/\r?\n/);
  const result=Array(5).fill('');
  let day=-1;
  for(const line of lines) {
    const match=line.trim().match(/^(Montag|Dienstag|Mittwoch|Donnerstag|Freitag)\b\s*[:–-]?\s*(.*)$/i);
    if(match) {
      day=weekdays.indexOf(match[1].toLowerCase());
      result[day]=match[2];
    } else if(day>=0 && line.trim()) {
      result[day]=[result[day],line.trim()].filter(Boolean).join(' ');
    }
  }
  return day>=0 ? result : lines.slice(0,5);
}
export function withRecentPrices(needs,purchases,store,day=today()) {
  return needs.map(item=>{
    if(item.measure) return item;
    const latest=recentIngredientPurchase(item,purchases,store,day);
    if(latest){
      const pack=item.pack??latest.quantity;
      return {...item,pack,cost:latest.price/latest.quantity*pack};
    }
    if(Number.isFinite(item.cost)&&item.pack>0) return item;
    const baseline=regularIngredient(item);
    return baseline?{...item,pack:baseline.pack,cost:baseline.cost}:item;
  });
}

export const roundPrice = amount => Math.round((amount + Number.EPSILON) * 100) / 100;

export function offerDiscount(price,originalPrice,advertisedPercent){
  if(!Number.isFinite(price)||price<0||!Number.isFinite(originalPrice)||originalPrice<=price) return null;
  const originalCents=Math.round(originalPrice*100), priceCents=Math.round(price*100);
  if(originalCents<=priceCents) return null;
  const exactPercent=(originalCents-priceCents)*100/originalCents;
  const discountPercent=Number.isInteger(advertisedPercent)&&advertisedPercent>0&&Math.abs(advertisedPercent-exactPercent)<1
    ?advertisedPercent:Math.floor(exactPercent);
  return {originalPrice,discountPercent};
}

export function lastPaidPrice(item, purchases, day = today(), matchesName = (name,label)=>normalize(name)===normalize(label)) {
  return purchases.filter(purchase => purchase.day <= day && purchase.unit === item.unit &&
    matchesName(item.name,purchase.name) && Number.isFinite(purchase.quantity) && purchase.quantity > 0 &&
    Number.isFinite(purchase.price) && purchase.price >= 0)
    .sort((a, b) => b.day.localeCompare(a.day) || (b.updated_at ?? '').localeCompare(a.updated_at ?? ''))[0];
}

function recentIngredientPurchase(item,purchases,store,day){
  return lastPaidPrice(item,purchases.filter(purchase=>purchase.store===store&&daysBetween(purchase.day,day)<=90),day,sameIngredient);
}

export function comparePrice(item, previous) {
  if (!(previous?.price > 0) || !(item.quantity > 0) || !Number.isFinite(item.price)) return null;
  const reference = previous.price / previous.quantity * item.quantity;
  const difference = item.price - reference;
  return {amount: roundPrice(Math.abs(difference)), percent: Math.round(Math.abs(difference) / reference * 100), cheaper: difference < 0};
}

export function quantityStep(item) {
  if (item.packSize > 0) return item.packSize;
  if (item.packs > 0 && item.quantity > 0) return item.quantity / item.packs;
  return item.unit === 'Stk' ? 1 : 50;
}

export function adjustListQuantity(item, direction) {
  const step = quantityStep(item);
  const quantity = Math.round((item.quantity + direction * step) * 1000) / 1000;
  if (quantity < Math.min(item.packSize > 0 || item.packs > 0 ? step : 1, item.quantity) || quantity > 100000 || quantity === item.quantity) return item;
  const unitPrice = item.quantityPrice ?? (Number.isFinite(item.price) ? item.price / item.quantity : null);
  return {...item, quantity, quantityPrice: unitPrice,
    ...(item.packs > 0 ? {packs: item.packs + direction, packSize: step} : {}),
    price: unitPrice == null ? null : roundPrice(unitPrice * quantity)};
}


export function recipeCosts(recipe, portions, {offers = [], purchases = [], store, day = today()} = {}) {
  const available = activeOffers(offers, day).filter(offer=>!offer.priceUnverified&&!offer.condition);
  const scale = portions / (recipe.servings ?? 4);
  const lines = recipe.ingredients.map(ingredient => {
    const quantity = ingredient.quantity * scale;
    if (ingredient.unmeasured || ingredient.measure || !(quantity > 0)) return {quantity, price: null};
    const offer=available.filter(row=>matchesIngredientOffer(ingredient,row))
      .sort((a,b)=>a.price/a.size-b.price/b.size||Number(b.store===store)-Number(a.store===store))[0];
    if(offer){
      const price=roundPrice(offer.price/offer.size*quantity);
      const discount=offerDiscount(offer.price,offer.originalPrice,offer.discountPercent);
      const originalPrice=discount&&roundPrice(discount.originalPrice/offer.size*quantity);
      return {quantity,price,source:'offer',store:offer.store,
        ...(originalPrice>price?{discount:{...discount,originalPrice}}:{})};
    }
    const previous=recentIngredientPurchase(ingredient,purchases,store,day);
    if(previous) return {quantity,price:roundPrice(previous.price/previous.quantity*quantity),source:'purchase',store:previous.store};
    const baseline=Number.isFinite(ingredient.cost)&&ingredient.cost>=0&&ingredient.pack>0?ingredient:regularIngredient(ingredient);
    return baseline?{quantity,price:roundPrice(baseline.cost/baseline.pack*quantity),source:'estimate'}:{quantity,price:null};
  });
  const priced = lines.filter(line => line.price != null);
  const total = priced.length ? roundPrice(priced.reduce((sum, line) => sum + line.price, 0)) : null;
  return {lines, total, missing: lines.length - priced.length};
}

export const recipeBook = Object.fromEntries(catalogRecipes.map(recipe => [recipe.id, {
  ...recipe,
  ingredients: recipeIngredients(recipe.ingredients, {imported:true})
}]));
