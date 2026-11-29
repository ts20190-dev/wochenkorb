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
const ingredient = (name, quantity, unit, dept, cost, pack = quantity) => ({name, quantity, unit, dept:departments[dept], cost, pack});
const tomato = ingredient('Tomaten', 400, 'g', 0, 2.19, 500);
const pasta = ingredient('Nudeln', 300, 'g', 3, 1.19, 500);
const carrot = ingredient('Karotten', 400, 'g', 0, 1.39, 1000);
const potato = ingredient('Kartoffeln', 750, 'g', 0, 2.39, 1500);
const yogurt = ingredient('Naturjoghurt', 250, 'g', 2, 1.09, 500);
const recipes = [
  ['pasta','Pasta mit Ofentomaten',25,'nudeln',[pasta,tomato,ingredient('Mozzarella',125,'g',2,1.19)],'Tomaten mit Öl und Salz bei 210 °C rösten. Nudeln kochen. Mit Tomaten und Mozzarella mischen.'],
  ['blech','Buntes Ofengemüse mit Dip',40,'kartoffel',[potato,carrot,yogurt],'Gemüse würfeln und bei 210 °C mit Öl etwa 30 Minuten rösten. Joghurt würzen und dazu reichen.'],
  ['linsen','Karotten-Linsen-Suppe',30,'suppe',[carrot,ingredient('Rote Linsen',250,'g',3,2.19,500)],'Karotten würfeln, mit Linsen und Gemüsebrühe weich kochen und pürieren.'],
  ['pfanne','Reis-Gemüse-Pfanne',25,'reis',[ingredient('Reis',250,'g',3,1.99,1000),carrot,ingredient('TK-Erbsen',250,'g',4,1.79,450)],'Reis kochen. Gemüse in der Pfanne garen und mit dem Reis abschmecken.'],
  ['omelett','Kartoffel-Omelett',30,'ei',[potato,ingredient('Eier',6,'Stk',2,2.49,10)],'Kartoffeln in dünne Scheiben schneiden und gar braten. Verquirlte Eier zugeben und stocken lassen.'],
  ['wrap','Bohnen-Wraps mit Tomaten',20,'bohnen',[tomato,yogurt,ingredient('Wraps',6,'Stk',3,1.99,6),ingredient('Kidneybohnen',425,'g',3,.99)],'Bohnen abspülen und erwärmen. Wraps mit Bohnen, Tomaten und Joghurt füllen.'],
  ['couscous','Couscous mit Kichererbsen',15,'couscous',[tomato,ingredient('Couscous',250,'g',3,1.69,500),ingredient('Kichererbsen',425,'g',3,.99)],'Couscous quellen lassen und mit abgetropften Kichererbsen, Tomaten und Zitronensaft mischen.'],
  ['salat','Kartoffelsalat mit Erbsen',25,'kartoffel',[potato,yogurt,ingredient('TK-Erbsen',250,'g',4,1.79,450)],'Kartoffeln und Erbsen garen. Mit gewürztem Joghurt und etwas Essig mischen.'],
  ['lachs','Ofenlachs mit Kartoffeln',35,'fisch',[potato,carrot,ingredient('Lachs',500,'g',2,7.99)],'Kartoffeln und Karotten im Ofen rösten. Den Lachs zum Schluss mitgaren.'],
  ['pesto','Nudeln mit Erbsenpesto',20,'nudeln',[pasta,ingredient('TK-Erbsen',250,'g',4,1.79,450),ingredient('Parmesan',100,'g',2,2.99,150)],'Nudeln kochen. Erbsen garen und mit Parmesan, Öl und etwas Kochwasser pürieren.']
];
export const recipeBook = Object.fromEntries(recipes.map(([id,name,minutes,group,ingredients,instructions]) => [id,{id,name,minutes,group,ingredients,instructions}]));
export function planWeek({start, portions, effort, avoid = '', ratings = {}, pantry = [], daycare = {}, history = []}) {
  const used = new Map();
  const avoided = avoid.split(',').map(normalize).filter(Boolean);
  const available = pantry.map(p => ({...p}));
  const result = [];
  let leftovers = null;
  for (let offset = 0; offset < 7; offset++) {
    const day = shift(start, offset);
    const lunch = normalize(daycare[day] ?? '');
    if (leftovers && !lunch.includes(leftovers.group)) {
      result.push({day, recipe: leftovers.id, portions, leftover: true});
      leftovers = null;
      continue;
    }
    leftovers = null;
    const options = Object.values(recipeBook).filter(recipe => !avoided.some(word => normalize(recipe.name).includes(word) || recipe.ingredients.some(i => normalize(i.name).includes(word))));
    const score = recipe => {
      const amount = recipe.ingredients.reduce((total, item) => total + Math.min(1, available.filter(p => normalize(p.name) === normalize(item.name) && p.unit === item.unit && (!p.expiry || p.expiry >= day)).reduce((n,p) => n + p.quantity * (p.expiry && daysBetween(day,p.expiry) <= 2 ? 1.7 : 1),0) / (item.quantity * portions/4)),0);
      return amount * 2 + (ratings[recipe.id] ?? 0) * 2 - (used.get(recipe.group) ?? 0) * 5 - (lunch.includes(recipe.group) ? 8 : 0) - Math.max(0, recipe.minutes - effort) / 3 - history.filter(h => h.recipe === recipe.id && h.day < start && daysBetween(h.day,start) <= 10).length;
    };
    const recipe = options.sort((a,b) => score(b)-score(a))[0];
    if (!recipe) break;
    used.set(recipe.group, (used.get(recipe.group) ?? 0) + 1);
    const nextLunch = normalize(daycare[shift(day,1)] ?? '');
    const double = offset === 2 && !nextLunch.includes(recipe.group);
    const servings = portions * (double ? 2 : 1);
    for (const item of recipe.ingredients) {
      let needed = item.quantity * servings / 4;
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
export function needsForPlan(plan, pantry) {
  const stock = pantry.map(p => ({...p})).sort(byExpiry);
  const needs = new Map();
  for (const meal of plan.filter(m => !m.leftover).sort((a,b) => a.day.localeCompare(b.day))) {
    for (const item of recipeBook[meal.recipe].ingredients) {
      let amount = item.quantity * meal.portions / 4;
      const key = normalize(item.name) + '|' + item.unit;
      for (const p of stock.filter(p => normalize(p.name) === normalize(item.name) && p.unit === item.unit && (!p.expiry || p.expiry >= meal.day))) {
        const take = Math.min(p.quantity, amount);
        p.quantity -= take;
        amount -= take;
      }
      if (amount > 0) needs.set(key,{...item,quantity:(needs.get(key)?.quantity ?? 0)+amount, neededThrough:meal.day});
    }
  }
  return [...needs.values()];
}
export const activeOffers = (offers, day = today()) => offers.filter(o => o.start <= day && day <= o.end);
const ingredientVariants = {
  tomaten: /^(?:cherry |cocktail |roma |rispen |dattel |fleisch |mini )?tomaten$|^(?:cherry|cocktail|roma|rispen|dattel|fleisch)tomaten$/,
  karotten: /^(?:bio |bund )?(?:karotten|möhren|mohren)$/,
  kartoffeln: /^(?:speise|früh|fruh)?kartoffeln(?: festkochend| mehligkochend| vorwiegend festkochend)?$/,
  nudeln: /^(?:hartweizen )?(?:pasta|spaghetti|penne|fusilli|rigatoni|makkaroni)$/,
  naturjoghurt: /^(?:bio )?joghurt natur$|^(?:bio )?naturjoghurt(?: mild)?$/,
  lachs: /^(?:frisches? )?lachsfilet(?: natur)?$/
};
export function sameIngredient(name, candidate) {
  const key=normalize(name);
  const label=normalize(candidate).replace(/^bio /,'').replace(/ \d+(?: \d+)? (?:g|kg|ml|l)$/, '');
  if(key==='tomaten'&&/^(?:cherry|cocktail|roma|dattel|mini) rispentomaten$/.test(label)) return true;
  return key===label || Boolean(ingredientVariants[key]?.test(label));
}
export function optimize(needs, offers, budget, maxStores, regularStore = 'Lidl', now = today()) {
  const available = activeOffers(offers, now);
  const masks = Array.from({length:7},(_,i)=>stores.filter((_,j)=>(i+1)&(1<<j))).filter(group => group.length <= maxStores);
  const options = masks.map(group => {
    const lines = needs.map(item => {
      const choices = available.filter(o => group.includes(o.store) && sameIngredient(item.name,o.name) && o.unit === item.unit && o.size > 0 && (!o.shelfDays || shift(now,o.shelfDays) >= (item.neededThrough ?? now)));
      if (group.includes(regularStore)) choices.push({size:item.pack,price:item.cost,store:regularStore});
      if (!choices.length) return null;
      return choices.map(o => {
        const packs = Math.ceil(item.quantity/o.size);
        return {...item, store:o.store, quantity:packs*o.size, packs, price:Math.round(packs*o.price*100)/100, estimate:!o.id, ...(o.id?{offerId:o.id,offerName:o.name,offerEdition:o.edition}: {})};
      }).sort((a,b)=>a.price-b.price || a.quantity-b.quantity)[0];
    });
    if (lines.includes(null)) return null;
    const total = Math.round(lines.reduce((n,l)=>n+l.price,0)*100)/100;
    return {lines,total,count:new Set(lines.map(l=>l.store)).size};
  }).filter(Boolean);
  return options.sort((a,b)=>Number(a.total>budget)-Number(b.total>budget)||a.count-b.count||a.total-b.total)[0] ?? {lines:[],total:0,count:0};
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
export function receiptLines(text) {
  return text.split(/\r?\n/).flatMap(line => {
    const match = line.trim().match(/^(.+?)\s+(\d{1,4}[,.]\d{2})\s*(?:€|[A-D])?$/i);
    if (!match || /summe|gegeben|rückgeld|steuer|rabatt|gesamt|mwst/i.test(match[1])) return [];
    return [{name:match[1].trim(),price:Number(match[2].replace(',','.'))}];
  });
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
  const recent=purchases.filter(p=>p.store===store&&p.day<=day&&daysBetween(p.day,day)<=90&&p.quantity>0).sort((a,b)=>b.day.localeCompare(a.day));
  return needs.map(item=>{
    const latest=recent.find(p=>normalize(p.name)===normalize(item.name)&&p.unit===item.unit);
    if(!latest) return item;
    return {...item,cost:latest.price/latest.quantity*item.pack};
  });
}
