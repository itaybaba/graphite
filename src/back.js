// The phone's Back button asks here first (see MainActivity.java). Whoever has something to go back from does it and says true.
const asks = new Set();
export function onBack(f) { asks.add(f); return ()=>asks.delete(f); }
if (typeof window!=='undefined') window.graphiteBack = ()=>[...asks].some(f=>f());
