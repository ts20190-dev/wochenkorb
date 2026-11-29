const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',shy:''};

function plain(value){
  return typeof value==='string'?value.replace(/<br\s*\/?\s*>/gi,'\n').replace(/<[^>]*>/g,'')
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(original,key)=>{
      if(key[0]!=='#') return entities[key.toLowerCase()]??original;
      const code=key[1]?.toLowerCase()==='x'?Number.parseInt(key.slice(2),16):Number(key.slice(1));
      return code>0&&code<=0x10ffff?String.fromCodePoint(code):original;
    }).replace(/[\t ]+/g,' ').trim():'';
}

export function chefkochRecipeURL(value){
  if(typeof value!=='string'||value.length>1600) return null;
  try {
    const url=new URL(value);
    if(url.protocol!=='https:'||url.port||url.username||url.password||
       !['chefkoch.de','www.chefkoch.de','m.chefkoch.de'].includes(url.hostname)||
       !/^\/rezepte\/\d{8,24}\/[\w.%~-]+\.html$/iu.test(url.pathname)) return null;
    return new URL(url.pathname,'https://www.chefkoch.de').href;
  } catch {return null;}
}

const typeIs=(node,type)=>[].concat(node?.['@type']??[]).includes(type);
const nodesOf=data=>Array.isArray(data)?data.flatMap(nodesOf):
  data&&typeof data==='object'?[data,...nodesOf(data['@graph'])]:[];

function recipeImage(value,byId){
  const images=[].concat(value??[]);
  for(const item of images){
    const node=byId.get(item?.['@id'])??item;
    const link=typeof node==='string'?node:node?.contentUrl??node?.url;
    try{
      const url=new URL(link);
      if(url.protocol==='https:'&&url.hostname==='img.chefkoch-cdn.de'&&!url.port&&!url.username&&!url.password&&
         url.pathname.startsWith('/rezepte/')) return url.href;
    }catch { /* Try the next image. */ }
  }
  return '';
}

function stepsOf(value){
  if(Array.isArray(value)) return value.flatMap(stepsOf);
  if(value?.itemListElement) return stepsOf(value.itemListElement);
  if(value?.item) return stepsOf(value.item);
  const text=plain(typeof value==='string'?value:value?.text);
  return text?[text]:[];
}

function duration(value){
  const match=typeof value==='string'&&value.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  return match?Number(match[1]??0)*1440+Number(match[2]??0)*60+Number(match[3]??0)+Math.ceil(Number(match[4]??0)/60):0;
}

export function parseChefkochRecipe(html,source){
  const scripts=html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi);
  const nodes=Array.from(scripts,match=>{
    try {return nodesOf(JSON.parse(match[1]));} catch {return [];}
  }).flat();
  const recipe=nodes.find(node=>typeIs(node,'Recipe'));
  if(!recipe) return null;
  const byId=new Map(nodes.filter(node=>node['@id']).map(node=>[node['@id'],node]));
  const webpage=byId.get(recipe.mainEntityOfPage?.['@id'])??nodes.find(node=>typeIs(node,'WebPage'));
  const canonical=chefkochRecipeURL(webpage?.url)??source;
  if(canonical.split('/')[4]!==source.split('/')[4]) return null;
  const author=plain((byId.get(recipe.author?.['@id'])??recipe.author)?.name);
  const title=plain(recipe.name);
  const suffix=' von '+author;
  const name=author&&title.endsWith(suffix)?title.slice(0,-suffix.length):title;
  const ingredients=(Array.isArray(recipe.recipeIngredient)?recipe.recipeIngredient:[]).map(plain).filter(Boolean).join('\n');
  const instructions=stepsOf(recipe.recipeInstructions).join('\n\n');
  if(!name||!ingredients||!instructions) return null;
  const portions=[].concat(recipe.recipeYield??[]).map(value=>String(value).match(/^\s*(\d{1,2}(?:[.,]\d+)?)/)?.[1])
    .find(Boolean);
  const servings=Number(portions?.replace(',','.'));
  const minutes=duration(recipe.totalTime)||duration(recipe.prepTime)+duration(recipe.cookTime);
  return {
    name:name.slice(0,100),author:author.slice(0,100),source:canonical,image:recipeImage(recipe.image??webpage?.primaryImageOfPage,byId),
    servings:servings>=1&&servings<=24?servings:null,minutes:minutes>=1&&minutes<=1440?minutes:null,
    ingredients:ingredients.slice(0,12000),instructions:instructions.slice(0,20000)
  };
}
