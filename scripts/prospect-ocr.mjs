import {normalize} from '../app/engine.js';

const groceries=[
  'Dattelcherrytomaten','Cherrytomaten','Rispentomaten','Cocktailtomaten','Tomaten','Lauchzwiebeln','Frühlingszwiebeln','Paprika Mix','Spitzpaprika','Paprika','Mini Romana Salat','Romanasalat','Salatgurke','Gurke','Blumenkohl','Brokkoli','Rosenkohl','Feldsalat','Eisbergsalat','Suppengemüse','Möhren','Karotten','Kartoffeln','Süßkartoffeln','Zwiebeln','Zucchini','Auberginen','Champignons','Knoblauch','Clementinen','Mandarinen','Orangen','Zitronen','Kiwi','Bananen','Avocado','Kaki','Granatapfel','Galia Melone','Wassermelone','Äpfel','Birnen','Trauben','Erdbeeren','Heidelbeeren','Walnusskerne','Erdnüsse','Mandeln','Weizenmehl','Butter','Schlagsahne','Vollmilch','H Milch','Haferdrink','Naturjoghurt','Fruchtjoghurt','Skyr','Frischkäse','Gouda','Mozzarella','Emmentaler','Raclettekäse','Lachsfilet','Hähnchenbrust','Putenschnitzel','Rinderhackfleisch','Schweinefilet','Rumpsteak','Eier','Schokolade','Lebkuchen','Spekulatius','Apfelsaft','Orangensaft','Mineralwasser','Kaffeebohnen','Kaffee','Spaghetti','Penne','Nudeln','Basmati Reis','Reis','Pesto'];
const ignore=/^(ab |bis |aktion|lidl plus|app preis|angebot|ursprung|klasse|verschiedene sorten|gültig|gultig|je |z b|abbildung|pfand|nur online|im angebot|markenqualität|unser|nl |kw |se alc)/;
const visibleText=value=>normalize(value.replace(/\u00ad/g,''));
const compact=value=>visibleText(value).replace(/ /g,'');
const centre=line=>({x:(line.left+line.right)/2,y:(line.top+line.bottom)/2});

export function readTsv(content,{x=0,y=0,width:areaWidth=100,height:areaHeight=100}={}){
  const rows=content.trimEnd().split(/\r?\n/).slice(1).map(line=>line.split('\t'));
  const document=rows.find(row=>row[0]==='1');
  const width=Number(document?.[8]),height=Number(document?.[9]);
  if(!(width>0&&height>0)) return {lines:[],words:[]};
  const buckets=new Map(), words=[];
  for(const row of rows){
    if(row[0]!=='5'||row.length<12||!row[11].trim()) continue;
    const [left,top,w,h,conf]=row.slice(6,11).map(Number);
    if(![left,top,w,h,conf].every(Number.isFinite)) continue;
    const word={left:x+left/width*areaWidth,right:x+(left+w)/width*areaWidth,
      top:y+top/height*areaHeight,bottom:y+(top+h)/height*areaHeight,
      text:row.slice(11).join(' ').trim(),conf};
    const lineKey=row.slice(1,5).join('.');
    const previous=words.at(-1);
    let key=lineKey;
    if(previous?.lineKey===lineKey){
      key=previous.segment;
      // Sparse text mode can put separate product columns in the same line.
      if(word.left-previous.right>Math.max(1.5,3*(word.bottom-word.top))) key=lineKey+'.'+row[5];
    }
    if(!buckets.has(key)) buckets.set(key,[]);
    buckets.get(key).push(word);
    words.push({...word,lineKey,segment:key});
  }
  const lines=[...buckets.values()].map(words=>({
    left:Math.min(...words.map(w=>w.left)),right:Math.max(...words.map(w=>w.right)),
    top:Math.min(...words.map(w=>w.top)),bottom:Math.max(...words.map(w=>w.bottom)),
    conf:words.reduce((sum,w)=>sum+w.conf,0)/words.length,text:words.map(w=>w.text).join(' ')
  }));
  return {lines,words};
}

function productEntries(offers){
  const ids=new Map();
  for(const o of offers){
    const label=visibleText(o.name).replace(/ \d+(?: \d+)? (?:g|kg|l|ml|stk)(?: |$)/g,' ').trim();
    if(compact(label).length<4) continue;
    // If names collide, don't pick an arbitrary offer price.
    if(ids.has(label)&&ids.get(label).id!==o.id) {
      const last=ids.get(label);
      if(last.preferred!==Boolean(o.marketId)) {
        if(o.marketId) ids.set(label,{name:o.name,id:o.id,price:o.price,size:o.size,preferred:true});
      } else if(last.price!==o.price||last.size!==o.size) ids.set(label,{name:last.name,id:null});
      continue;
    }
    ids.set(label,{name:o.name,id:o.id,price:o.price,size:o.size,preferred:Boolean(o.marketId)});
  }
  for(const name of groceries) {
    const label=visibleText(name);
    if(!ids.has(label)) ids.set(label,{name,id:null});
  }
  return [...ids].map(([label,product])=>({...product,label,key:compact(label)}))
    .sort((a,b)=>b.key.length-a.key.length);
}

function priceLabels(words,lines) {
  const prices=[];
  for(const line of lines){
    const match=line.text.trim().match(/^(?:€\s*)?(\d{1,2})[.,]\s*(\d{2})\s*(?:€|\*|[¹²³])?$/);
    if(match&&line.conf>=60&&line.bottom-line.top>=1.1) prices.push({...line,price:Number(match[1]+'.'+match[2])});
  }
  for(const word of words){
    const euros=word.text.match(/^(\d{1,2})[.,]$/);
    const height=word.bottom-word.top;
    if(!euros||word.conf<60||height<1.5) continue;
    const suffix=words.find(other=>/^\d{2}\*?$/.test(other.text)&&other.conf>=60
      &&other.left>word.left&&other.left<word.right+4&&Math.abs(other.top-word.top)<height*.75);
    if(suffix) prices.push({...word,right:suffix.right,price:Number(euros[1]+'.'+suffix.text.slice(0,2))});
  }
  return prices;
}

function oneLetterApart(a,b){
  if(Math.abs(a.length-b.length)>1) return false;
  if(a.length>b.length) return oneLetterApart(b,a);
  let i=0;
  while(i<a.length&&a[i]===b[i]) i++;
  const edited=b[i];
  return /\p{L}/u.test(edited??'')&&(a.length!==b.length||/\p{L}/u.test(a[i]??''))
    &&a.slice(i+Number(a.length===b.length))===b.slice(i+1);
}

function matchStoreOffer(catalog,label,combined){
  const matches=new Set();
  for(const text of new Set([label,combined])){
    const key=compact(text);
    if(key.length<9) continue;
    const canMatchPrefix=key.length>=12&&text.split(' ').filter(word=>word.length>=3).length>=2;
    for(const item of catalog){
      if(!item.preferred) continue;
      if((canMatchPrefix&&item.label.startsWith(text+' '))||oneLetterApart(key,item.key)) matches.add(item);
    }
  }
  if(matches.size===1) return [...matches][0];
}

export function selectRecognizedItems(tsv,offers=[],area,{matchStoreNames=false}={}){
  const {lines,words}=readTsv(tsv,area);
  const catalog=productEntries(offers);
  const prices=priceLabels(words,lines);
  const labels=[];
  const headings=lines.filter(line=>line.conf>=43&&line.top>3&&line.bottom<96
    &&/[\p{L}]{3}/u.test(line.text)&&line.text.length<75&&!ignore.test(visibleText(line.text)));
  for(const line of headings){
    const tail=headings.filter(other=>other.top>=line.bottom-.3&&other.top<line.bottom+2
      &&Math.abs(other.left-line.left)<3).sort((a,b)=>a.top-b.top)[0];
    const label=visibleText(line.text);
    const combined=tail?visibleText(line.text+' '+tail.text):label;
    const exact=catalog.find(item=>{
      if((' '+label+' ').includes(' '+item.label+' ')||(' '+combined+' ').includes(' '+item.label+' ')) return true;
      return item.key.length>=8 && (compact(label)===item.key||compact(combined)===item.key);
    });
    const candidate=exact??(matchStoreNames&&line.conf>=60?matchStoreOffer(catalog,label,combined):null);
    if(!candidate) continue;
    if(tail&&label!==combined&&compact(label)!==candidate.key&&labels.some(other=>other.name===candidate.name&&Math.abs(other.x-centre(line).x)<12&&Math.abs(other.y-centre(line).y)<9)) continue;
    const location=centre(line);
    labels.push({...location,name:candidate.name,...(candidate.id?{offerId:candidate.id}:{})});
  }
  // Assign each clearly printed price only to its nearest product on the page.
  for(const price of prices){
    const position=centre(price);
    const ranked=labels.map(label=>({label,dx:Math.abs(label.x-position.x),dy:Math.abs(label.y-position.y)}))
      .filter(hit=>hit.dx<14&&hit.dy<11).sort((a,b)=>a.dx+a.dy*1.35-b.dx-b.dy*1.35);
    if(ranked.length===1||(ranked.length>1&&ranked[1].dx+ranked[1].dy*1.35-(ranked[0].dx+ranked[0].dy*1.35)>4)) {
      const [{label}]=ranked;
      if(!label.offerId&&label.price===undefined) label.price=price.price;
    }
  }
  const unique=[];
  for(const label of labels){
    if(!unique.some(item=>(item.name===label.name||compact(item.name).endsWith(compact(label.name)))&&Math.hypot(item.x-label.x,item.y-label.y)<10))
      unique.push({x:Math.round(label.x*10)/10,y:Math.round(label.y*10)/10,name:label.name,...(label.offerId?{offerId:label.offerId}:{}),...(Number.isFinite(label.price)?{price:label.price}:{})});
  }
  return unique.slice(0,45);
}
