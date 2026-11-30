import {departments,normalize} from './engine.js';

const produce=departments[0], bakery=departments[1], chilled=departments[2], dry=departments[3];
const frozen=departments[4], drinks=departments[5], household=departments[6], other=departments[7];

const products=[
  [/apfel|apfelmus|aldiamo/,produce,0], [/banan/,produce,1], [/orange|mandarin|clementin|zitrone|limette/,produce,2],
  [/beere|beeren|erdbeer|himbeer|heidelbeer/,produce,3], [/birne/,produce,4], [/trauben/,produce,5],
  [/tomat/,produce,6], [/gurk/,produce,7], [/karott|mohr/,produce,8],
  [/kartoffel/,produce,9], [/zwiebel/,produce,10], [/salat|spinat|rucola|endivie|romana/,produce,11],
  [/paprika/,produce,12], [/brokkoli|broccoli/,produce,13], [/pilz|champignon/,produce,14],
  [/knoblauch/,produce,15], [/avocado/,produce,16], [/zucchini/,produce,17],
  [/milch|haferdrink|sojadrink/,chilled,18], [/joghurt|quark|skyr|schmand|sahne/,chilled,19],
  [/kase|mozzarella|gouda|parmesan|feta|raclette/,chilled,20],
  [/\bei(?:er)?\b/,chilled,21], [/butter|margarin/,chilled,22], [/hahnchen|huhn|puten|fleisch|braten|bacon|schinken|wurst/,chilled,23],
  [/brot|brotchen|toast|baguette|backwar|brezel/,bakery,24], [/nudel|pasta|spaghetti|fusilli|penne|tagliatelle/,dry,25],
  [/reis/,dry,26], [/mehl|speisestarke|backpulver/,dry,27], [/\bol\b|speiseol|pflanzenol|olivenol|rapsol|sonnenblumenol/,dry,28],
  [/tomatenmark|passiert|stuckige tomaten|ketchup/,dry,29], [/lachs|fisch|forelle|hering|thunfisch|garnelen/,chilled,30],
  [/bohnen|linsen|kichererbs|erbsen/,dry,31],
  [/salz|pfeffer|gewurz|paprikapulver|paprika (?:edelsuss|rosenscharf|gemahlen|gerauchert)|oregano|zimt|kummel/,dry,32],
  [/wasser/,drinks,33], [/papier|kuchenrolle|taschentuch/,household,34]
];

const basics=[
  [/haferflocken|musli|porridge/,dry,0], [/kaffee|espresso|cappuccino/,dry,1], [/schokolade|kakao|pralinen/,dry,2],
  [/honig|sirup/,dry,3], [/essig/,dry,4], [/zucker/,dry,5], [/bruhe|bruhwurfel|bouillon/,dry,6],
  [/tiefkuhl|\btk\b|speiseeis|eiscreme/,frozen,7], [/waschmittel|waschpulver|weichspuler/,household,8],
  [/reiniger|spulmittel|schwamm|reinigung/,household,9], [/windeln/,household,10],
  [/seife|shampoo|duschgel|creme|deo|zahnpasta/,household,11], [/saft|limo|cola|wein|bier/,drinks,12],
  [/dose|konserve/,dry,13]
];

const productRows=[[25,235],[239,445],[449,660],[666,871],[875,1068],[1069,1254]];
function motif(sheet,index,columns){
  const row=Math.floor(index/columns), x=index%columns/(columns-1)*100;
  if(sheet==='products'){
    const [top,bottom]=productRows[row];
    const height=bottom-top;
    return {sheet,x,y:100*top/(1254-height),height:125400/height};
  }
  return {sheet,x,y:row/(columns-1)*100,height:columns*100};
}
const matches=(rows,name)=>rows.find(([pattern])=>pattern.test(name));
function matchProduct(name){
  const key=normalize(name).normalize('NFD').replace(/\p{M}/gu,'');
  // Match pantry staples before more general terms such as “Tomate” and “Milch”.
  const precise=products.find(([pattern,,index])=>[29,32].includes(index)&&pattern.test(key));
  const essential=matches(basics,key);
  if(essential) return {...motif('essentials',essential[2],4),dept:essential[1]};
  const product=precise??matches(products,key);
  if(product) return {...motif('products',product[2],6),dept:product[1]};
}

const fallback={
  [produce]:motif('products',11,6),[bakery]:motif('products',24,6),[chilled]:motif('products',18,6),
  [dry]:motif('essentials',13,4),[frozen]:motif('essentials',7,4),[drinks]:motif('products',33,6),
  [household]:motif('essentials',9,4),[other]:motif('essentials',14,4)
};

export function productDepartment(name){
  return matchProduct(name)?.dept??other;
}

export function productPicture(name,dept){
  return matchProduct(name)??fallback[dept]??fallback[other];
}

export function mealPicture(name){
  return /suppe|eintopf|brühe/i.test(name)?motif('essentials',15,4):motif('products',35,6);
}
