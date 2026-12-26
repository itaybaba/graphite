// Vitamins and minerals: foods that cover a whole target, what is eaten together, and targets of your own.
import {beside, count, exact, groupBy, median, micros, percent, typed} from '../tools.js';

const targets = micros.filter(m=>m.key!=='Sodium');
// For places where the whole name does not fit.
const cuts = {Chloride:'Chlor.', Chromium:'Chrom.', Magnesium:'Magn.', Manganese:'Mang.', Molybdenum:'Molyb.', Phosphorus:'Phosp.', Potassium:'Potas.', Selenium:'Selen.'};
const tight = key=>cuts[key] || key.replace('Vitamin','Vit.');
const idOf = item=>(item.name||'').trim().toLowerCase();
const named = item=>!['','quick add'].includes(idOf(item));
const whole = n=>n>=999.5?'>999%':percent(n);

export default ['Vitamins & minerals',[
  ['Foods and meals',[
    {id:'mix-wholeday', name:'Foods covering a whole daily target', kind:'list', words:'100% full vitamins minerals one portion richest rich source supplement tablet',
      get({food,size}) {
        if (!food.days().length) return null;
        const items = food.recent(90).filter(named), rows = [...groupBy(items,idOf).values()].map(items=>{
          const got = targets.map(({key})=>({key,share:exact((median(items.filter(item=>item[key]!=null).map(item=>item[key])) || 0)/food.goal(key)*100)})).filter(n=>n.share>=100).sort((a,b)=>b.share-a.share);
          return {name:items.at(-1).name.trim(),got};
        }).filter(f=>f.got.length).sort((a,b)=>b.got[0].share-a.got[0].share || b.got.length-a.got.length);
        if (!items.length) return {none:'No named foods in 90 days'};
        if (!rows.length) return {none:items.some(item=>targets.some(({key})=>item[key]!=null))?'No food covers a full target':'No vitamin or mineral amounts'};
        // The same way of writing in every row: the longest that fits them all.
        const small = key=>cuts[key] || key.replace('Vitamin ',''), forms = size[0]<4?[[small]]:[[key=>key,' more'],[key=>key,''],[tight,''],[small,'']];
        const written = forms.map(([name,end])=>rows.map(({got})=>name(got[0].key)+' '+whole(got[0].share)+(end!==undefined && got.length>1?' +'+(got.length-1)+end:'')));
        const texts = written.find(list=>list.every(text=>text.length<17)) || written.at(-1);
        return {rows:rows.map((f,i)=>[f.name,texts[i]]), when:texts.some(text=>/\+\d+$/.test(text))?'+ other targets, 90 days':'90 days'};
      }}
  ]],
  ['Reaching your targets',[
    {id:'mix-owntargets', name:'Targets you set yourself', kind:'table', words:'custom changed daily value vitamins minerals own standard average',
      get({food}) {
        const own = micros.map(m=>({...m,goal:food.goal(m.key)})).filter(m=>m.goal!==m.dv).sort((a,b)=>Math.abs(b.goal/b.dv-1)-Math.abs(a.goal/a.dv-1)), days = food.finished(30);
        if (!own.length) return {none:'All at the standard value'};
        return {head:['Nutrient','Yours','Standard','Average'], when:count(own.length,'target')+', 30 days', rows:own.map(({key,unit,goal,dv})=>{
          // Sodium is a limit. The sign takes the place of the unit, and so does a fifth digit.
          const to = n=>key==='Sodium'?'≤'+typed(n):typed(n)+(n<1e4?' '+unit.split(' ')[0]:''), {value,days:known} = food.average(key,days);
          return [tight(key),to(goal),to(dv),known<5?null:beside(value,goal)+(value<1e4?' '+unit.split(' ')[0]:'')];
        })};
      }}
  ]]
]];
