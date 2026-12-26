// Storage keys match older logs. DV translates a US package label and is the target until the user sets one.
// https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels
// https://medlineplus.gov/ency/article/002399.htm
const entry = (key, unit, dv, name = '', aliases = '') => ({
  key, unit, dv, name, search: (key+' '+name+' '+aliases).toLowerCase()
});

export const vitamins = [
  entry('Vitamin A',  'µg RAE', 900, '', 'retinol beta carotene'),
  entry('Vitamin B1', 'mg', 1.2, 'Thiamin', 'thiamine'),
  entry('Vitamin B2', 'mg', 1.3, 'Riboflavin'),
  entry('Vitamin B3', 'mg NE', 16, 'Niacin', 'nicotinamide niacinamide'),
  entry('Vitamin B5', 'mg', 5, 'Pantothenic acid', 'pantothenate'),
  entry('Vitamin B6', 'mg', 1.7, 'Pyridoxine'),
  entry('Vitamin B7', 'µg', 30, 'Biotin'),
  entry('Vitamin B9', 'µg DFE', 400, 'Folate', 'folic acid'),
  entry('Vitamin B12','µg', 2.4, 'Cobalamin', 'cyanocobalamin methylcobalamin'),
  entry('Vitamin C', 'mg', 90, 'Ascorbic acid'),
  entry('Vitamin D', 'µg', 20, 'Calciferol', 'D2 D3 cholecalciferol ergocalciferol'),
  entry('Vitamin E', 'mg', 15, 'Alpha-tocopherol', 'tocopherol'),
  entry('Vitamin K', 'µg', 120, '', 'K1 K2 phylloquinone menaquinone')
];

export const minerals = [
  entry('Calcium', 'mg', 1300, '', 'ca'),
  entry('Chloride', 'mg', 2300, '', 'cl'),
  entry('Chromium', 'µg', 35, '', 'cr'),
  entry('Copper', 'mg', .9, '', 'cu'),
  entry('Iodine', 'µg', 150),
  entry('Iron', 'mg', 18, '', 'fe'),
  entry('Magnesium', 'mg', 420, '', 'mg'),
  entry('Manganese', 'mg', 2.3, '', 'mn'),
  entry('Molybdenum', 'µg', 45, '', 'mo'),
  entry('Phosphorus', 'mg', 1250, '', 'phosphate'),
  entry('Potassium', 'mg', 4700),
  entry('Selenium', 'µg', 55, '', 'se'),
  entry('Sodium', 'mg', 2300, '', 'na'),
  entry('Zinc', 'mg', 11, '', 'zn')
];

export const micros = [...vitamins, ...minerals];
export const microKeys = micros.map(n=>n.key);
export const microSet = new Set(microKeys);
// Only targets that differ from the Daily Value are stored.
export const microGoal = (goals,n) => goals?.[n.key] ?? n.dv;
export const validMicroGoal = value => Number.isFinite(value) && value>0 && value<1e8;
export const changedMicroGoals = values => Object.fromEntries(micros
  .filter(n=>validMicroGoal(values?.[n.key]) && values[n.key]!==n.dv).map(n=>[n.key,values[n.key]]));
export const hasAmount = value => value != null && value !== '' && Number.isFinite(Number(value));
export const enteredCount = data => microKeys.filter(key => hasAmount(data[key])).length;
// 1,200 is twelve hundred, as the app writes it itself, and 12,5 is twelve and a half.
export const isGrouped = text => /^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(String(text).trim());
export const readNumber = text => Number(isGrouped(text)?String(text).replaceAll(',',''):String(text).replace(',','.'));
export const microRound = n => Number(n.toFixed(10));
const display = new Intl.NumberFormat('en-US',{maximumFractionDigits:6});
export const formatMicro = n => n>0 && n<.000001 ? '<0.000001' : display.format(n);
export const convertDV = (n, nutrient) => microRound(n * nutrient.dv / 100);

export function matches(item, search) {
  const query = search.toLowerCase().trim();
  if (!query) return true;
  if (['vit','vitamins','vitamin','vit.'].includes(query)) return vitamins.includes(item);
  if (['minerals','mineral'].includes(query)) return minerals.includes(item);
  const term = query.replace(/^vit(?:amin)?\.?\s*/,'').replace(/b[-\s](\d)/g,'b$1').trim();
  if (/^[abcdek]$|^b\d+$/i.test(term)) {
    const exact = item.key.toLowerCase() === 'vitamin '+term;
    if (term==='b') return item.key.startsWith('Vitamin B');
    return exact;
  }
  return item.search.includes(term);
}
