// What the names of the foods tell: kinds of food and plants, servings compared by calories, foods ahead and foods had only once.
import {count, daysBetween, median, shift, show, weekday} from '../tools.js';

const idOf = item=>(item.name || '').trim().toLowerCase();
const named = item=>idOf(item)!=='' && idOf(item)!=='quick add';
// The words are English, so a name in other letters tells nothing.
const readable = item=>named(item) && /[a-z]/.test(idOf(item));
const cut = (text,n)=>text.length>n?text.slice(0,n-1).replace(/[\s,]+$/,'')+'…':text;
const none = (food,text)=>food.days().length?{none:text}:null;

// ---------- the words ----------
// Words and pairs of words, always in the singular. A name with two dots is what the words after it are called.
const animals = {
  Meat:'beef,pork,lamb,veal,ham,bacon,steak,sausage,salami,pepperoni,prosciutto,pancetta,chorizo,pastrami,meat,meatball,meatloaf,brisket,ribeye,sirloin,entrecote,venison,mutton,goat,jerky,mince',
  Poultry:'chicken,turkey,duck,goose,poultry,hen',
  Fish:'fish,salmon,tuna,cod,tilapia,trout,sardine,mackerel,herring,haddock,halibut,anchovy,sea bass,seabass,seabream,sea bream,snapper,carp,catfish,pollock,swordfish,monkfish,eel,lox,fishcake',
  Seafood:'seafood,shrimp,prawn,crab,lobster,squid,calamari,octopus,mussel,clam,oyster,scallop',
  Eggs:'egg,omelette,omelet,frittata,duck egg,goose egg,hen egg,quail egg',
  // Meat or poultry, the name does not say which.
  Either:'burger,hamburger,cheeseburger,schnitzel,shawarma,kebab,hot dog,hotdog,corn dog,nugget'
};
const plants = {
  Vegetables:'Broccoli:broccoli rice,Cauliflower:cauliflower rice,Cabbage:sauerkraut,Kale,Spinach,Lettuce,Arugula:rocket,Chard,Carrot,Tomato:cherry tomato/plum tomato/grape tomato/beef tomato,Cucumber,Onion:shallot,Spring onion:scallion/green onion,Garlic,Leek,Zucchini:courgette,Eggplant:aubergine/egg plant,Pepper:bell pepper/red pepper/green pepper/yellow pepper/sweet pepper,Celery,Asparagus,Beet:beetroot,Radish,Turnip,Parsnip,Pumpkin,Squash:butternut,Artichoke,Okra,Fennel,Brussels sprout:brussel sprout,Green bean,Pea:green pea/snow pea,Bok choy:pak choi',
  Fruit:'Apple:applesauce,Banana,Orange,Mandarin:clementine/tangerine/satsuma,Grapefruit,Grape:raisin/sultana,Strawberry,Blueberry,Raspberry,Blackberry,Cranberry,Cherry,Peach,Nectarine,Apricot,Plum:prune,Pear,Mango,Pineapple,Papaya,Kiwi:kiwifruit,Melon:cantaloupe/honeydew,Watermelon,Pomegranate,Fig,Date,Lychee,Persimmon,Guava,Passion fruit:passionfruit,Dragon fruit:dragonfruit,Pomelo',
  Beans:'Bean,Lentil,Chickpea:chick pea/garbanzo/hummus,Soybean:soy/soya/edamame',
  Nuts:'Almond,Walnut,Cashew,Pistachio,Hazelnut,Pecan,Peanut,Macadamia,Pine nut,Brazil nut',
  // Plants that are none of the everyday sorts, or not what a person means by them.
  Other:'Potato,Sweet potato,Corn:popcorn/cornflake/sweetcorn,Avocado:guacamole,Olive,Lemon,Lime,Coconut,Rice,Oats:oat/oatmeal,Wheat:bulgur,Buckwheat,Barley,Rye,Quinoa,Millet,Spelt,Chia,Flax:flaxseed/linseed,Sesame:tahini,Sunflower seed,Pumpkin:pumpkin seed,Soybean:tofu/tempeh,Hemp'
};
const general = {Vegetables:'vegetable,veggies,mushroom,green salad,garden salad,side salad,mixed salad', Fruit:'fruit,berry', Beans:'falafel', Nuts:'nut'};
// Pairs that hold one of the words and are something else.
const others = 'jelly bean,coffee bean,cocoa bean,cacao bean,vanilla bean,soy sauce,soya sauce,fish sauce,oyster sauce,duck sauce,steak sauce,oyster mushroom,egg noodle,easter egg,chocolate egg,creme egg,swedish fish,crab apple,cod liver,goat cheese,goat yogurt,lamb lettuce,water chestnut,mince pie,ginger nut,black pepper,white pepper,lemon pepper,cayenne pepper,dr pepper';

const words = new Map();
const many = word=>/[^aeiou]y$/.test(word)?word.slice(0,-1)+'ies':/(o|ch|sh)$/.test(word)?word+'es':word+'s';
const teach = (word,means)=>{ for (const form of [word,word+'s',many(word)]) if (!words.has(form)) words.set(form,means); };
for (const word of others.split(',')) teach(word,{});
for (const sort in animals) for (const word of animals[sort].split(',')) teach(word,{animal:sort,sort});
for (const sort in plants) for (const one of plants[sort].split(',')) { const [plant,more=''] = one.split(':'); for (const word of [plant.toLowerCase(),...more.split('/')]) if (word) teach(word,{plant,sort}); }
for (const sort in general) for (const word of general[sort].split(',')) teach(word,{sort});

// Banana milk, olive oil, egg free and chicken flavour name something, but it is not what is eaten.
const notIt = /^(oil|milk|water|vinegar|syrup|extract|free|style|seasoning|soda|cola|coke|candy|candies|gums?|cider|flavou?r(ed|ing|s)?)$/;
const without = /^(no|non|without|mock|veggie|imitation|beyond|impossible)$/;
const meatless = /^(vegan|vegetarian|meatless|meatfree|plantbased)$/;
// Turkey bacon and a tuna steak are no meat, a mushroom burger neither.
const shaped = /^(steak|sausage|bacon|ham|salami|pepperoni|pastrami|meatball|meatloaf|burger|jerky|mince|schnitzel|nugget|shawarma|kebab)s?$/, base = /^(cauliflower|cabbage|mushroom|bean|soy|soya|lentil|chickpea|tofu|tempeh|seitan|quinoa)$/;
const read = new Map();
function kindsIn(name) {
  if (read.has(name)) return read.get(name);
  const text = name.normalize('NFD').replace(/\p{M}/gu,'').replace(/['’]s\b/g,'').replace(/\bsalt (and|&) pepper\b/g,'').replace(/\b(plant|meat)[\s-]+(based|free)\b/g,'$1$2');
  // A comma stays a word of its own: turkey, ham is not turkey ham.
  const list = text.match(/\p{L}+|[,;/&+]/gu) || [], got = {sorts:new Set(), animals:new Set(), plants:new Set()}, no = list.some(word=>meatless.test(word));
  for (let i=0,was;i<list.length;i++) {
    const at = i, pair = words.get(list[i]+' '+list[i+1]), means = pair || words.get(list[i]);
    if (pair) i++;
    const before = was;
    was = means;
    if (!means || notIt.test(list[i+1]) || without.test(list[at-1])) continue;
    if (means.animal && (no || (shaped.test(list[at]) && (['Poultry','Fish','Seafood'].includes(before?.animal) || base.test(list[at-1]))))) continue;
    if (means.sort) got.sorts.add(means.sort);
    if (means.animal) got.animals.add(means.animal);
    if (means.plant) got.plants.add(means.plant);
  }
  read.set(name,got);
  return got;
}
const everyday = ['Meat','Poultry','Fish','Eggs','Beans','Vegetables','Fruit','Nuts'];
const has = (kinds,...some)=>some.some(one=>kinds.has(one));
const animalsOn = items=>new Set(items.flatMap(item=>[...kindsIn(idOf(item)).animals]));

// ---------- servings ----------
const perServing = item=>item.servings>0?item.perServing?.Calories ?? (item.Calories==null?null:item.Calories/item.servings):null;
const tenth = n=>n>=1?+n.toFixed(1):+n.toFixed(2) || n;

export default ['Foods',[
  ['Kinds of food',[
    {id:'eat-lastkind', name:'Last time you had fish, fruit and more', kind:'list', words:'meat poultry eggs beans vegetables nuts days since ago sorts',
      get({food,size}) {
        const from = shift(food.today,-29), by = new Map();
        for (const day of food.days()) {
          const sorts = new Set(food.itemsOn(day).flatMap(item=>[...kindsIn(idOf(item)).sorts]));
          for (const sort of sorts) { const one = by.get(sort) || {n:0}; one.last = day; if (day>=from) one.n++; by.set(sort,one); }
        }
        const rows = everyday.filter(sort=>by.has(sort)).map(sort=>({sort, n:by.get(sort).n, ago:daysBetween(by.get(sort).last,food.today)})).sort((a,b)=>b.ago-a.ago || a.n-b.n);
        const wide = size[0]>2;
        return rows.length?{rows:rows.map(({sort,ago,n})=>[sort,(ago?ago+' d ago':'today')+(wide?', '+n+'/30':'')]), when:wide?'days of 30, by food name':'by food name'}:none(food,'No known words in food names');
      }},
    {id:'eat-plants', name:'Different plants eaten, 7 days', kind:'list', words:'fruit vegetables grains nuts seeds beans variety week',
      get({food,size}) {
        const by = new Map(), items = food.recent(7);
        for (const item of items) for (const plant of kindsIn(idOf(item)).plants) { if (!by.has(plant)) by.set(plant,new Set()); by.get(plant).add(item.date); }
        const rows = [...by].map(([plant,days])=>[plant,days.size]).sort((a,b)=>b[1]-a[1] || (a[0]<b[0]?-1:1));
        return rows.length?{rows:rows.slice(0,60).map(([plant,n])=>[plant,count(n,'day')]), total:rows.length, when:count(rows.length,'plant')+(size[0]>2?' by food name':', by name')}:none(food,items.length?'No known plant names in 7 days':'No food logged in 7 days');
      }},
    {id:'eat-meatless', name:'Meat or fish in food names, {days}', kind:'stack', asks:{days:[30,90]}, words:'days with neither meatless vegetarian free poultry chicken seafood streak',
      get({food,of,size}) {
        const n = [0,0,0,0];
        let run = 0, longest = 0, logged = 0;
        for (const day of food.finished(of.days)) {
          const items = food.itemsOn(day), kinds = animalsOn(items);
          const part = !items.length?-1:has(kinds,'Meat','Poultry','Either')?0:has(kinds,'Fish','Seafood')?1:items.every(readable)?2:3;
          if (part>=0) { n[part]++; logged++; }
          run = part===2?run+1:0;
          longest = Math.max(longest,run);
        }
        if (logged<7) return none(food,'Needs 7 days of food in '+of.days);
        const all = ['Meat','Fish','Neither','Not clear'].map((name,i)=>({key:name+' '+n[i]+' d',value:n[i]})), some = all.filter(part=>part.value);
        return {...(size[1]===1?{name:'By food name, '+of.days+' days'}:{}), parts:some.length>1?some:all.filter((part,i)=>part.value || i===(n[2]?0:2)), ...(longest?{note:'longest neither: '+longest+' d'}:{})};
      }}
  ]],
  ['Portions and combinations',[
    {id:'eat-exchange', name:'Same calories as your last food', kind:'list', words:'equal swap instead servings exchange worth kcal',
      get({food,size}) {
        const day = food.days().at(-1), last = day && food.itemsOn(day).at(-1), by = new Map();
        if (!last) return null;
        if (!(last.Calories>0)) return {none:'Your last food has no calories'};
        for (const item of food.recent(60)) if (named(item) && idOf(item)!==idOf(last)) {
          const one = by.get(idOf(item)) || {days:new Set(),all:[]}, each = perServing(item);
          one.name = item.name.trim();
          one.days.add(item.date);
          if (each!=null) one.all.push(each);
          by.set(idOf(item),one);
        }
        const foods = [...by.values()].map(one=>({...one,each:median(one.all)})).filter(one=>one.each>=20).sort((a,b)=>b.days.size-a.days.size).slice(0,5);
        if (!foods.length) return {none:by.size?'No servings to compare, 60 days':'No other food in 60 days'};
        const wide = size[0]>2, kcal = show(last.Calories)+' kcal';
        return {rows:foods.map(one=>{ const n = tenth(last.Calories/one.each); return [one.name,wide?count(n,'serving'):show(n)+' ×']; }), when:kcal+', '+cut((last.name || '').trim() || 'No name',(wide?24:18)-kcal.length)};
      }},
    {id:'eat-savedoff', name:'My foods that differ from your log', kind:'list', words:'saved calories changed outdated check serving kcal',
      get({food,size}) {
        const saved = new Map();
        // Two saved foods can have one name. The one saved last comes first and stands for it.
        for (const item of food.saved) if (named(item) && !saved.has(idOf(item))) saved.set(idOf(item),item);
        if (!saved.size) return {none:'No saved foods'};
        const newest = new Map();
        for (const item of food.recent(90)) { const id = idOf(item), each = perServing(item); if (saved.has(id) && each!=null) newest.set(id,each); }
        if (!newest.size) return {none:'No saved food to compare, 90 days'};
        const rows = [...newest].map(([id,now])=>{ const item = saved.get(id), was = item.perServing?.Calories ?? item.Calories; return {name:item.name.trim(),was,now,off:Math.abs(now-was)}; })
          .filter(one=>one.off>5 && one.off>one.was*.05).sort((a,b)=>b.off-a.off);
        return rows.length?{rows:rows.slice(0,60).map(one=>[one.name,show(Math.round(one.was))+' / '+show(Math.round(one.now))]), total:rows.length, when:'kcal '+(size[0]>2?'each, ':'')+'saved / logged'}:{none:'All saved foods match'};
      }}
  ]],
  ['Changes over time',[
    {id:'eat-ahead', name:'Foods logged for the days ahead', kind:'list', words:'planned meal prep tomorrow future next week shopping',
      get({food,size}) {
        const by = new Map();
        for (let i=1;i<8;i++) for (const item of food.itemsOn(shift(food.today,i))) if (named(item)) {
          const one = by.get(idOf(item)) || {name:item.name.trim(),day:item.date,n:0};
          one.n += item.servings ?? 1;
          by.set(idOf(item),one);
        }
        const foods = [...by.values()].slice(0,60), long = foods.map(({n,day})=>count(tenth(n),'serving')+', '+weekday(day)), fits = size[0]>2 && long.every(text=>text.length<=16);
        return by.size?{rows:foods.map(({name,n,day},i)=>[name,fits?long[i]:show(tenth(n))+' ×, '+weekday(day)]), total:by.size, when:fits?'next 7 days':'servings, 7 days'}:food.log.length?{none:'No foods logged, next 7 days'}:null;
      }}
  ]]
]];
