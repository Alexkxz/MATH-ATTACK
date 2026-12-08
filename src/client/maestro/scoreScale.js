// Escala única de colores para porcentajes de aciertos (panel clásico).
function scoreLevel(pct){return pct>=100?'blue':pct>=85?'green':pct>=70?'yellow':pct>=50?'orange':'red';}
const SCORE_HEX={blue:'#60a5fa',green:'#34d399',yellow:'#facc15',orange:'#fb923c',red:'#fb7185'};
function scoreHex(pct){return SCORE_HEX[scoreLevel(Number(pct)||0)];}
