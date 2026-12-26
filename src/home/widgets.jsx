// From a widget in the catalog to what it draws.
import {memo} from 'react';
import {ArrowUpRight, Plus} from 'lucide-react';
import {called, widgetOf} from './catalog.js';
import {Drawn} from './draw.jsx';
import {Name} from './pieces.jsx';
import {foodViews} from './food-views.jsx';
import {trainingViews} from './training-views.jsx';
export {Shapes} from './pieces.jsx';

// ---------- buttons ----------
// The smallest one has room for one word. label is what the button does, for a screen reader.
const Push = ({icon:Icon,name,label,size})=><span className={'push push-'+size[0]}><span className="push-icon"><Icon size={size[0]===1?18:20} strokeWidth={2.3} aria-hidden="true"/></span><span className="push-name" {...(name===label?undefined:{role:'img','aria-label':label})}><Name one={size[0]===1}>{name}</Name></span></span>;
const buttons = {
  addButton:({of,size,name})=><Push size={size} icon={Plus} label={name} name={size[0]===1?of.meal||'Add':name}/>,
  startButton:({size,name})=><Push size={size} icon={ArrowUpRight} label={name} name={size[0]===1?'Workout':name}/>
};

export const isTraining = widget=>!!(widget.train || trainingViews[widget.view]);
// The workouts start a moment after the page. Until then a widget that needs them shows its name and nothing else.
export const Widget = memo(function Widget({widget,size,food,train}) {
  const name = called(widget,train);
  if (!train && isTraining(widget)) return <Name>{name}</Name>;
  if (widget.get) return <Drawn widget={widget} name={name} size={size} food={food} train={train}/>;
  const View = foodViews[widget.view] || buttons[widget.view] || trainingViews[widget.view];
  return View({food,train,of:widget.of,size,name});
});
export const known = view=>!!(foodViews[view] || buttons[view] || trainingViews[view]);
// One widget at one size. It is only drawn again when what it shows can have changed.
export const Face = memo(function Face({id,w,h,food,train}) { return <Widget widget={widgetOf(id)} size={[w,h]} food={food} train={train}/>; });
export const calm = ()=>document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion:reduce)').matches;
