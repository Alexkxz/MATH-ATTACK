const THEMES=require('../client/shared/themeCatalog');
const THEME_BY_ID=new Map(THEMES.map(theme=>[theme.id,theme]));
const LEGACY_THEME_MAP={yellow:'orange',red:'pink'};

function getThemeState(player){
  const legacy=THEME_BY_ID.has(player?.themeColor)?player.themeColor:LEGACY_THEME_MAP[player?.themeColor]||null;
  const active=THEME_BY_ID.has(player?.themeId)?player.themeId:(legacy||'purple');
  const owned=new Set(Array.isArray(player?.ownedThemes)?player.ownedThemes.filter(id=>THEME_BY_ID.has(id)):[]);
  owned.add('purple');
  // Colores elegidos antes de que existieran temas de pago se conservan sin cobro.
  if(legacy)owned.add(legacy);
  if(player?.themeId&&THEME_BY_ID.has(player.themeId))owned.add(player.themeId);
  return {active,owned:[...owned]};
}

function persistThemeState(player,state){
  player.themeId=state.active;
  player.themeColor=state.active;
  player.ownedThemes=state.owned;
  return state;
}

function selectTheme(player,themeId){
  const theme=THEME_BY_ID.get(themeId);
  if(!theme)return {ok:false,error:'Tema no válido'};
  const state=getThemeState(player);
  if(!state.owned.includes(themeId))return {ok:false,error:'Debes comprar este tema antes de activarlo'};
  persistThemeState(player,{...state,active:themeId});
  return {ok:true,themeId,ownedThemes:state.owned};
}

function purchaseTheme(player,themeId){
  const theme=THEME_BY_ID.get(themeId);
  if(!theme||theme.price<=0)return {ok:false,error:'Tema no válido'};
  const state=getThemeState(player);
  if(state.owned.includes(themeId))return {ok:false,error:'Ya tienes este tema'};
  const balance=Math.max(0,Number(player.aureos)||0);
  if(balance<theme.price)return {ok:false,error:'Áureos insuficientes',needed:theme.price-balance};
  player.aureos=balance-theme.price;
  state.owned.push(themeId);
  persistThemeState(player,{...state,active:themeId});
  return {ok:true,themeId,price:theme.price,aureos:player.aureos,ownedThemes:state.owned};
}

module.exports={THEMES,getThemeState,selectTheme,purchaseTheme};
