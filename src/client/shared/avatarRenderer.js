(function(root){
'use strict';
const AV_SKIN=[
  {id:'light',   label:'Claro',    hex:'#FDDBB4'},
  {id:'canela',  label:'Canela',   hex:'#F1C27D'},
  {id:'miel',    label:'Miel',     hex:'#E0AC69'},
  {id:'caramel', label:'Caramelo', hex:'#C68642'},
  {id:'dark',    label:'Oscuro',   hex:'#8D5524'},
  {id:'ebony',   label:'Ébano',    hex:'#4A2912'},
];
const AV_HEAD_SHAPE=[
  {id:'oval',label:'Oval',free:true},
  {id:'head_round',label:'Redonda',cost:30},
  {id:'head_soft_square',label:'Cuadrada suave',cost:30},
  {id:'head_long',label:'Alargada',cost:30},
];
const AV_BROWS=[
  {id:'soft',label:'Suaves',free:true},
  {id:'brow_straight',label:'Rectas',cost:25},
  {id:'brow_arched',label:'Arqueadas',cost:25},
  {id:'brow_thick',label:'Gruesas',cost:25},
  {id:'brow_worried',label:'Preocupadas',cost:25},
];
const AV_FUR_COLOR=[
  {id:'natural',label:'Natural',free:true,fur:null,dark:null,muzzle:null},
  {id:'fur_cream',label:'Crema',cost:45,fur:'#F4D9A6',dark:'#A97945',muzzle:'#FFF0D4'},
  {id:'fur_chocolate',label:'Chocolate',cost:45,fur:'#80502F',dark:'#422719',muzzle:'#D5A477'},
  {id:'fur_gray',label:'Gris',cost:45,fur:'#AEB7C2',dark:'#596574',muzzle:'#E8EDF2'},
  {id:'fur_golden',label:'Dorado',cost:45,fur:'#E9AE45',dark:'#9C5A1B',muzzle:'#FFE0A3'},
];
const AV_FUR_PATTERN=[
  {id:'natural',label:'Natural',free:true},
  {id:'furpattern_blaze',label:'Lista central',cost:55},
  {id:'furpattern_spots',label:'Manchas grandes',cost:55},
  {id:'furpattern_stripes',label:'Rayas de frente',cost:55},
  {id:'furpattern_freckles',label:'Pecas',cost:55},
  {id:'furpattern_mask',label:'Antifaz',cost:55},
];
const AV_ALIEN_COLOR=[
  {id:'native',label:'Original',free:true,skin:null,dark:null,hex:null},
  {id:'alien_aqua',label:'Aqua',cost:45,skin:'#5DE4D6',dark:'#0F766E',hex:'#5DE4D6'},
  {id:'alien_blue',label:'Azul lunar',cost:45,skin:'#67E8F9',dark:'#155E75',hex:'#67E8F9'},
  {id:'alien_violet',label:'Violeta',cost:45,skin:'#C4B5FD',dark:'#5B21B6',hex:'#C4B5FD'},
  {id:'alien_coral',label:'Coral',cost:45,skin:'#FDA4AF',dark:'#9D174D',hex:'#FDA4AF'},
  {id:'alien_amber',label:'Ambar',cost:45,skin:'#FDE047',dark:'#A16207',hex:'#FDE047'},
  {id:'alien_lime',label:'Lima',cost:45,skin:'#BEF264',dark:'#3F6212',hex:'#BEF264'},
];
const AV_ANTENNA_STYLE=[
  {id:'dual',label:'Doble',free:true},
  {id:'antenna_straight',label:'Recta',cost:50},
  {id:'antenna_central',label:'Central',cost:50},
  {id:'antenna_triple',label:'Triple',cost:50},
];
const AV_ANTENNA_COLOR=[
  {id:'glow',label:'Brillo propio',free:true,hex:null},
  {id:'antenna_cyan',label:'Cian',cost:40,hex:'#22D3EE'},
  {id:'antenna_pink',label:'Rosa',cost:40,hex:'#F472B6'},
  {id:'antenna_gold',label:'Dorado',cost:40,hex:'#FBBF24'},
  {id:'antenna_violet',label:'Violeta',cost:40,hex:'#A78BFA'},
];
const AV_ROBOT_SHELL=[
  {id:'default',label:'Original',free:true,hex:null},
  {id:'shell_silver',label:'Plateada',cost:50,hex:'#CBD5E1'},
  {id:'shell_blue',label:'Azul',cost:50,hex:'#60A5FA'},
  {id:'shell_red',label:'Roja',cost:50,hex:'#F87171'},
  {id:'shell_gold',label:'Dorada',cost:50,hex:'#FBBF24'},
  {id:'shell_violet',label:'Violeta',cost:50,hex:'#A78BFA'},
];
const AV_ROBOT_SCREEN=[
  {id:'default',label:'Original',free:true,hex:null},
  {id:'screen_cyan',label:'Cian',cost:40,hex:'#22D3EE'},
  {id:'screen_green',label:'Verde',cost:40,hex:'#4ADE80'},
  {id:'screen_pink',label:'Rosa',cost:40,hex:'#F472B6'},
  {id:'screen_amber',label:'Ámbar',cost:40,hex:'#FBBF24'},
  {id:'screen_violet',label:'Violeta',cost:40,hex:'#A78BFA'},
];
const AV_HAIR_STYLE=[
  {id:'bald',     label:'Sin cabello', free:true},
  {id:'short',    label:'Corto',     free:true},
  {id:'long',     label:'Largo',     free:true},
  {id:'curly',    label:'Rizado',    free:true},
  {id:'ponytail', label:'Cola',      free:true},
  {id:'buzz',     label:'Rapado',    free:true},
  {id:'mohawk',   label:'Mohawk',    free:true},
  {id:'bang',     label:'Flequillo', free:true},
  {id:'twin',     label:'Colitas',   free:true},
  {id:'spiky',    label:'Puntas',    free:true},
  {id:'wavy',     label:'Ondulado',  free:true},
  {id:'bun',        label:'Chongo',           cost:60},
  {id:'afro',       label:'Afro',             cost:70},
  {id:'undercut',   label:'Undercut',         cost:80},
  {id:'braids',     label:'Trenzas',          cost:90},
  {id:'pixie',      label:'Pixie Asimétrico', cost:60},
  {id:'emo',        label:'Flequillo Lateral',cost:65},
  {id:'quiff',      label:'Tupé',             cost:70},
  {id:'mullet',     label:'Mullet',           cost:75},
  {id:'odango',     label:'Chonguitos',       cost:80},
  {id:'cornrows',   label:'Trenzas Pegadas',  cost:85},
  {id:'dreadlocks', label:'Rastas',           cost:95},
  {id:'liberty',    label:'Mohawk Largo',     cost:100},
];
const AV_HAIR_COLOR=[
  {id:'black',  label:'Negro',   hex:'#1a1a2e', free:true},
  {id:'dbrown', label:'Castaño', hex:'#3B1F0A', free:true},
  {id:'brown',  label:'Marrón',  hex:'#6B3A2A', free:true},
  {id:'blonde', label:'Rubio',   hex:'#D4A847', free:true},
  {id:'red',    label:'Rojo',    hex:'#C0392B', free:true},
  {id:'gray',   label:'Gris',    hex:'#888888', free:true},
  {id:'white',  label:'Blanco',  hex:'#E0E0E0', free:true},
  {id:'blue',   label:'Azul',    hex:'#3B82F6', free:true},
  {id:'pink',   label:'Rosa',    hex:'#EC4899', free:true},
  {id:'purple', label:'Morado',  hex:'#8B5CF6', free:true},
  {id:'green',  label:'Verde',     hex:'#22C55E', cost:50},
  {id:'orange', label:'Naranja',   hex:'#F97316', cost:50},
  {id:'cyan',   label:'Turquesa',  hex:'#06B6D4', cost:60},
  {id:'silver', label:'Plateado',  hex:'#C0C5CE', cost:70},
];
const AV_EYE_TYPE=[
  {id:'normal',   label:'Normal',      free:true},
  {id:'almond',   label:'Almendra',    free:true},
  {id:'happy',    label:'Feliz',       free:true},
  {id:'sleepy',   label:'Dormido',     free:true},
  {id:'stars',    label:'Estrellas',   cost:40},
  {id:'wink',     label:'Guiño',       cost:30},
  {id:'unamused', label:'Indiferente', cost:35},
  {id:'angry',    label:'Enojado',     cost:45},
  {id:'hearts',   label:'Corazones',   cost:60},
  {id:'spiral',   label:'Espiral',     cost:80},
  {id:'crying',        label:'Llorando',     cost:40},
  {id:'sparkle',        label:'Brillante',    cost:55},
  {id:'robot',          label:'Robot',        cost:75},
  {id:'heterochromia',  label:'Heterocromía', cost:110},
];
const AV_EYE_COLOR=[
  {id:'brown',    label:'Café',     hex:'#6B3A2A'},
  {id:'blue',     label:'Azul',     hex:'#3B82F6'},
  {id:'green',    label:'Verde',    hex:'#10B981'},
  {id:'gray',     label:'Gris',     hex:'#6B7280'},
  {id:'amber',    label:'Ámbar',    hex:'#F59E0B'},
  {id:'violet',   label:'Violeta',  hex:'#8B5CF6'},
  {id:'hazel',    label:'Avellana', hex:'#9C7A3C'},
  {id:'black',    label:'Negro',    hex:'#1a1a1a'},
  {id:'turquoise',label:'Turquesa', hex:'#06B6D4'},
  {id:'pink',     label:'Rosa',     hex:'#EC4899'},
  {id:'red',      label:'Rojo',     hex:'#DC2626'},
  {id:'golden',   label:'Dorado',   hex:'#D4AF37'},
];
const AV_MOUTH=[
  {id:'smile',     label:'Sonrisa',   free:true},
  {id:'bigsmile',  label:'Alegre',    free:true},
  {id:'serious',   label:'Serio',     free:true},
  {id:'smirk',     label:'Pícaro',    free:true},
  {id:'tongue',    label:'Lengua',    free:true},
  {id:'sad',       label:'Triste',    free:true},
  {id:'surprised', label:'Sorpresa',  cost:25},
  {id:'cat',       label:'Gatito',    cost:30},
  {id:'grin',      label:'Carcajada', cost:35},
  {id:'whistle',   label:'Silbido',   cost:25},
  {id:'grumpy',    label:'Gruñón',    cost:30},
  {id:'laugh',     label:'Risotada',  cost:40},
  {id:'drool',     label:'Baboso',    cost:55},
  {id:'cool',      label:'Cool',      cost:45},
];
// Cosméticos: free=gratis, cost=precio en Áureos
const AV_COSMETICS=[
  {id:'none',       label:'Ninguno',       free:true},
  {id:'glasses',    label:'Lentes',        free:true},
  {id:'sunglasses', label:'Shades',        free:true},
  {id:'headband',   label:'Diadema',       cost:60},
  {id:'catears',    label:'Orejas Gato',   cost:80},
  {id:'monocle',    label:'Monóculo',      cost:90},
  {id:'horns',      label:'Cuernos',       cost:120},
  {id:'halo',       label:'Halo',          cost:180},
  {id:'crown',      label:'Corona',        cost:250},
];
const AV_EARS=[
  {id:'normal',   label:'Normal',    free:true},
  {id:'small',    label:'Pequeñas',  free:true},
  {id:'round',    label:'Redondas',  free:true},
  {id:'pointed',  label:'Elfo',      cost:55},
  {id:'earrings', label:'Aretes',    cost:45},
  {id:'hoop',     label:'Argollas',  cost:50},
  {id:'bear',     label:'Oso',       cost:60},
  {id:'fox',      label:'Zorro',     cost:65},
  {id:'dragon',   label:'Dragón',    cost:85},
];
const AV_NOSE=[
  {id:'shadow',   label:'Sutil',     free:true},
  {id:'button',   label:'Botón',     free:true},
  {id:'wide',     label:'Ancha',     free:true},
  {id:'pinky',    label:'Tierna',    cost:35},
  {id:'freckles', label:'Pecas',     cost:35},
  {id:'clown',    label:'Payaso',    cost:40},
  {id:'piggy',    label:'Cerdito',   cost:45},
  {id:'witch',    label:'Bruja',     cost:50},
];
const AV_STYLE=[
  {id:'human',          label:'Humano',          free:true},
  {id:'animal',         label:'Animal',          free:true},
  {id:'extraterrestrial',label:'Extraterrestre', free:true},
  {id:'robot',          label:'Robot',           free:true},
];
const AV_ANIMAL_SPECIES=[
  {id:'dog',    label:'Perro',  free:true},
  {id:'cat',    label:'Gato',   unlockId:'animal_cat',    cost:45},
  {id:'fox',    label:'Zorro',  unlockId:'animal_fox',    cost:55},
  {id:'rabbit', label:'Conejo', unlockId:'animal_rabbit', cost:45},
  {id:'bear',   label:'Oso',    unlockId:'animal_bear',   cost:65},
  {id:'panda',  label:'Panda',  unlockId:'animal_panda',  cost:75},
];
const AV_EXTRATERRESTRIAL_SPECIES=[
  {id:'greeny',  label:'Verde clásico', free:true},
  {id:'bluey',   label:'Azul lunar',    free:true},
  {id:'purply',  label:'Púrpura',       free:true},
  {id:'crystal', label:'Cristal',       free:true},
  {id:'slime',   label:'Slime',         free:true},
  {id:'cosmic',  label:'Cósmico',       free:true},
  {id:'sunny',   label:'Solar',         free:true},
  {id:'nebula',  label:'Nebulosa',      free:true},
  {id:'lava',    label:'Lava',          free:true},
  {id:'ice',     label:'Hielo',         free:true},
];
const AV_ROBOT_TYPES=[
  {id:'android', label:'Androide', free:true},
  {id:'droid',   label:'Dron',     free:true},
  {id:'mecha',   label:'Mecha',    free:true},
  {id:'retro',   label:'Retro',    free:true},
  {id:'cyber',   label:'Cibernético', free:true},
  {id:'sentinel',label:'Centinela', free:true},
  {id:'stealth', label:'Sigilo',   free:true},
  {id:'quantum', label:'Cuántico', free:true},
  {id:'worker',  label:'Obrero',   free:true},
  {id:'hologram',label:'Holograma',free:true},
];
const AV_DEFAULT={style:'human',animal:'dog',extraterrestrial:'greeny',robot:'android',skin:'canela',headShape:'oval',brows:'soft',hairStyle:'short',hairColor:'black',eyeType:'normal',eyeColor:'brown',mouth:'smile',accessory:'none',ears:'normal',nose:'shadow',furColor:'natural',furPattern:'natural',alienColor:'native',antennaStyle:'dual',antennaColor:'glow',robotShell:'default',robotScreen:'default'};
function normalizeAvatarConfig(cfg){
  const av=Object.assign({},AV_DEFAULT,cfg||{});
  if(!AV_STYLE.some(item=>item.id===av.style)) av.style='human';
  if(!AV_ANIMAL_SPECIES.some(item=>item.id===av.animal)) av.animal='dog';
  if(!AV_EXTRATERRESTRIAL_SPECIES.some(item=>item.id===av.extraterrestrial)) av.extraterrestrial='greeny';
  if(!AV_ROBOT_TYPES.some(item=>item.id===av.robot)) av.robot='android';
  if(!AV_EYE_COLOR.some(item=>item.id===av.eyeColor)) av.eyeColor='brown';
  if(!AV_HEAD_SHAPE.some(item=>item.id===av.headShape)) av.headShape='oval';
  if(!AV_BROWS.some(item=>item.id===av.brows)) av.brows='soft';
  if(!AV_FUR_COLOR.some(item=>item.id===av.furColor)) av.furColor='natural';
  if(!AV_FUR_PATTERN.some(item=>item.id===av.furPattern)) av.furPattern='natural';
  if(!AV_ALIEN_COLOR.some(item=>item.id===av.alienColor)) av.alienColor='native';
  if(!AV_ANTENNA_STYLE.some(item=>item.id===av.antennaStyle)) av.antennaStyle='dual';
  if(!AV_ANTENNA_COLOR.some(item=>item.id===av.antennaColor)) av.antennaColor='glow';
  if(!AV_ROBOT_SHELL.some(item=>item.id===av.robotShell)) av.robotShell='default';
  if(!AV_ROBOT_SCREEN.some(item=>item.id===av.robotScreen)) av.robotScreen='default';
  if(!AV_EYE_TYPE.some(item=>item.id===av.eyeType)) av.eyeType='normal';
  if(!AV_MOUTH.some(item=>item.id===av.mouth)) av.mouth='smile';
  if(!AV_COSMETICS.some(item=>item.id===av.accessory)) av.accessory='none';
  return av;
}

function avShade(hex,amt){
  const n=parseInt(hex.replace('#',''),16);
  const r=Math.min(255,Math.max(0,(n>>16)+amt));
  const g=Math.min(255,Math.max(0,((n>>8)&0xFF)+amt));
  const b=Math.min(255,Math.max(0,(n&0xFF)+amt));
  return '#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('');
}
function avHumanBrows(style,hairHex){
  const shapes={
    soft:`<path d="M21,29 Q29,25 37,29 M43,29 Q51,25 59,29"/>`,
    brow_straight:`<path d="M21,28 H37 M43,28 H59"/>`,
    brow_arched:`<path d="M21,30 Q29,22 37,29 M43,29 Q51,22 59,30"/>`,
    brow_thick:`<path d="M21,28 Q29,23 37,28 M43,28 Q51,23 59,28" stroke-width="4"/>`,
    brow_worried:`<path d="M21,25 Q29,27 37,32 M43,32 Q51,27 59,25"/>`,
  };
  const d=shapes[style]||shapes.soft;
  return `<g fill="none" stroke="${hairHex}" stroke-width="2.5" stroke-linecap="round">${d}</g>`;
}
function avHairBack(style,hc){
  if(style==='long') return `<path d="M11,20 Q1,40 7,58 Q3,72 10,79 Q18,72 13,58 Q19,40 16,20 Z" fill="${hc}"/><path d="M69,20 Q79,40 73,58 Q77,72 70,79 Q62,72 67,58 Q61,40 64,20 Z" fill="${hc}"/>`;
  if(style==='wavy') return `<path d="M12,20 Q2,32 10,42 Q1,52 10,62 Q3,72 11,79 Q19,72 13,62 Q20,52 12,42 Q19,32 16,20 Z" fill="${hc}"/><path d="M68,20 Q78,32 70,42 Q79,52 70,62 Q77,72 69,79 Q61,72 67,62 Q60,52 68,42 Q61,32 64,20 Z" fill="${hc}"/>`;
  if(style==='curly') return `<circle cx="13" cy="35" r="11" fill="${hc}"/><circle cx="67" cy="35" r="11" fill="${hc}"/><circle cx="40" cy="13" r="15" fill="${hc}"/>`;
  if(style==='twin') return `<path d="M6,30 Q1,46 3,64 Q5,71 9,65 Q7,48 8,32 Z" fill="${hc}"/><path d="M74,30 Q79,46 77,64 Q75,71 71,65 Q73,48 72,32 Z" fill="${hc}"/>`;
  if(style==='ponytail') return `<path d="M54,17 Q72,11 78,27 Q83,42 74,60 Q70,67 64,61 Q72,47 69,34 Q66,23 54,17 Z" fill="${hc}"/>`;
  if(style==='afro') return `<circle cx="40" cy="27" r="29" fill="${hc}"/>`;
  if(style==='braids') return `<path d="M10,28 L18,38 L11,48 L18,58 L12,68 L18,77 L11,79" stroke="${hc}" fill="none" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M70,28 L62,38 L69,48 L62,58 L68,68 L62,77 L69,79" stroke="${hc}" fill="none" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`;
  if(style==='mullet') return `<path d="M10,22 Q-2,46 6,66 Q1,82 10,90 Q20,82 14,66 Q22,46 17,22 Z" fill="${hc}"/><path d="M70,22 Q82,46 74,66 Q79,82 70,90 Q60,82 66,66 Q58,46 63,22 Z" fill="${hc}"/>`;
  if(style==='emo') return `<path d="M12,24 Q4,42 10,58" stroke="${hc}" stroke-width="8" fill="none" stroke-linecap="round"/>`;
  if(style==='odango') return `<circle cx="12" cy="20" r="9" fill="${hc}"/><circle cx="68" cy="20" r="9" fill="${hc}"/><rect x="6" y="24" width="12" height="8" fill="${hc}"/><rect x="62" y="24" width="12" height="8" fill="${hc}"/>`;
  if(style==='cornrows') return '';
  if(style==='dreadlocks') return `<path d="M18,24 Q10,36 15,46 Q19,56 11,65 Q8,73 14,80" stroke="${hc}" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M27,23 Q20,34 23,45 Q27,56 19,66 Q16,73 21,78" stroke="${hc}" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M62,23 Q69,34 57,45 Q53,56 61,66 Q64,73 59,78" stroke="${hc}" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M70,24 Q77,36 65,46 Q61,56 69,65 Q72,73 66,80" stroke="${hc}" stroke-width="7" stroke-linecap="round" fill="none"/>`;
  return '';
}
function avHairFront(style,hc){
  if(style==='bald') return '';
  const base=`<path d="M13,48 Q13,14 40,12 Q67,14 67,48 Q55,27 40,21 Q25,27 13,48 Z" fill="${hc}"/>`;
  if(style==='short') return base+`<polygon points="26,18 21,7 31,17" fill="${hc}"/><polygon points="40,16 36,5 44,5 40,16" fill="${hc}"/><polygon points="54,18 49,17 59,7" fill="${hc}"/>`;
  if(style==='long') return base;
  if(style==='curly') return base+`<circle cx="18" cy="30" r="9" fill="${hc}"/><circle cx="62" cy="30" r="9" fill="${hc}"/><circle cx="28" cy="17" r="9" fill="${hc}"/><circle cx="52" cy="17" r="9" fill="${hc}"/><circle cx="40" cy="13" r="8" fill="${hc}"/>`;
  if(style==='ponytail') return base+`<ellipse cx="57" cy="17" rx="5" ry="4.5" fill="${avShade(hc,-18)}"/>`;
  if(style==='buzz') return `<path d="M15,48 Q15,20 40,17 Q65,20 65,48 Q56,32 40,26 Q24,32 15,48 Z" fill="${hc}" opacity="0.55"/>`;
  if(style==='mohawk'){
    const sides=`<path d="M15,50 Q15,22 40,20 Q65,22 65,50 Q56,36 40,30 Q24,36 15,50 Z" fill="${hc}" opacity="0.5"/>`;
    const spike=`<path d="M33,24 Q31,13 35,5 Q40,0 45,5 Q49,13 47,24 Q43,21 40,21 Q37,21 33,24Z" fill="${hc}"/>`;
    const sbase=`<ellipse cx="40" cy="24" rx="8" ry="4" fill="${hc}"/>`;
    return sides+spike+sbase;
  }
  if(style==='bang') return base+`<path d="M20,30 Q22,22 40,22 Q58,22 60,28 Q50,25 40,27 Q28,25 20,30" fill="${hc}"/>`;
  if(style==='twin') return base+`<ellipse cx="9" cy="28" rx="7" ry="6" fill="${hc}"/><ellipse cx="71" cy="28" rx="7" ry="6" fill="${hc}"/>`;
  if(style==='spiky') return base+`<polygon points="22,18 15,2 30,13" fill="${hc}"/><polygon points="35,14 30,0 44,2 40,14" fill="${hc}"/><polygon points="56,16 48,1 62,5 60,16" fill="${hc}"/><polygon points="18,24 11,12 22,20" fill="${hc}"/><polygon points="62,24 58,20 69,12" fill="${hc}"/>`;
  if(style==='wavy') return base;
  if(style==='afro') return `<circle cx="17" cy="33" r="11" fill="${hc}"/><circle cx="63" cy="33" r="11" fill="${hc}"/><circle cx="26" cy="16" r="11" fill="${hc}"/><circle cx="54" cy="16" r="11" fill="${hc}"/><circle cx="40" cy="9" r="12" fill="${hc}"/>`;
  if(style==='bun') return base+`<circle cx="40" cy="8" r="10" fill="${hc}"/><rect x="35" y="13" width="10" height="8" fill="${hc}"/>`;
  if(style==='braids') return base;
  if(style==='undercut'){
    const side=`<path d="M15,48 Q15,20 40,17 Q65,20 65,48 Q56,32 40,26 Q24,32 15,48 Z" fill="${hc}" opacity="0.45"/>`;
    const top=`<path d="M22,22 Q30,8 50,9 Q64,11 60,22 Q48,16 36,18 Q28,19 22,22Z" fill="${hc}"/>`;
    return side+top;
  }
  if(style==='pixie') return base+`<path d="M50,16 Q66,18 62,34 Q58,28 50,26 Q44,22 50,16Z" fill="${hc}"/><polygon points="26,18 21,7 31,17" fill="${hc}"/>`;
  if(style==='emo') return base+`<path d="M16,18 Q10,40 22,52 Q30,46 27,34 Q34,30 32,18 Q24,14 16,18Z" fill="${hc}"/>`;
  if(style==='quiff'){
    const sides=`<path d="M15,46 Q15,22 40,20 Q65,22 65,46 Q56,30 40,26 Q24,30 15,46 Z" fill="${hc}" opacity="0.5"/>`;
    const swoop=`<path d="M28,24 Q34,4 48,8 Q58,11 52,20 Q44,14 36,18 Q31,21 28,24Z" fill="${hc}"/>`;
    return sides+swoop;
  }
  if(style==='mullet') return base+`<polygon points="26,18 21,7 31,17" fill="${hc}"/><polygon points="40,16 36,5 44,5 40,16" fill="${hc}"/><polygon points="54,18 49,17 59,7" fill="${hc}"/>`;
  if(style==='odango') return base;
  if(style==='cornrows') return base+`<path d="M24,20 Q40,11 56,20" stroke="${avShade(hc,-20)}" fill="none" stroke-width="1.4" stroke-linecap="round"/><path d="M20,24 Q40,14 60,24" stroke="${avShade(hc,-20)}" fill="none" stroke-width="1.4" stroke-linecap="round"/><path d="M18,28 Q40,18 62,28" stroke="${avShade(hc,-20)}" fill="none" stroke-width="1.4" stroke-linecap="round"/>`;
  if(style==='dreadlocks') return `<path d="M15,46 Q15,20 40,18 Q65,20 65,46 Q56,30 40,25 Q24,30 15,46 Z" fill="${hc}"/>`;
  if(style==='liberty'){
    const sides=`<path d="M15,50 Q15,22 40,20 Q65,22 65,50 Q56,36 40,30 Q24,36 15,50 Z" fill="${hc}" opacity="0.4"/>`;
    const spike=cx=>`<path d="M${cx-4},26 Q${cx-6},10 ${cx-2},2 Q${cx},0 ${cx+2},2 Q${cx+6},10 ${cx+4},26Z" fill="${hc}"/>`;
    return sides+spike(30)+spike(40)+spike(50);
  }
  return base;
}
function avEyes(type,ec,skinHex){
  const eye=(cx,cy)=>`<ellipse cx="${cx}" cy="${cy}" rx="8" ry="8" fill="white"/><circle cx="${cx}" cy="${cy}" r="5.5" fill="${ec}"/><circle cx="${cx}" cy="${cy}" r="3" fill="#111"/><circle cx="${cx+2}" cy="${cy-2}" r="1.2" fill="white"/>`;
  if(type==='normal') return eye(29,38)+eye(51,38);
  if(type==='almond'){
    const al=(cx,cy)=>`<path d="M${cx-8},${cy} Q${cx},${cy-7} ${cx+8},${cy} Q${cx},${cy+7} ${cx-8},${cy}" fill="white"/><path d="M${cx-6},${cy} Q${cx},${cy-5} ${cx+6},${cy} Q${cx},${cy+5} ${cx-6},${cy}" fill="${ec}"/><ellipse cx="${cx}" cy="${cy}" rx="3" ry="4" fill="#111"/><circle cx="${cx+1}" cy="${cy-2}" r="1.2" fill="white"/>`;
    return al(29,38)+al(51,38);
  }
  if(type==='happy') return `<path d="M21,40 Q29,31 37,40" stroke="#333" fill="${skinHex}" stroke-width="2.5" stroke-linecap="round"/><path d="M43,40 Q51,31 59,40" stroke="#333" fill="${skinHex}" stroke-width="2.5" stroke-linecap="round"/>`;
  if(type==='stars') return `<text x="29" y="44" text-anchor="middle" font-size="14" fill="${ec}" font-family="serif">&#9733;</text><text x="51" y="44" text-anchor="middle" font-size="14" fill="${ec}" font-family="serif">&#9733;</text>`;
  if(type==='sleepy'){
    const sl=(cx,cy)=>`<ellipse cx="${cx}" cy="${cy+1}" rx="8" ry="7" fill="white"/><circle cx="${cx}" cy="${cy+1}" r="5" fill="${ec}"/><circle cx="${cx}" cy="${cy+1}" r="3" fill="#111"/><path d="M${cx-8},${cy} Q${cx},${cy-9} ${cx+8},${cy}" fill="${skinHex}"/><path d="M${cx-8},${cy} Q${cx},${cy-3} ${cx+8},${cy}" stroke="#666" fill="none" stroke-width="1.2"/>`;
    return sl(29,38)+sl(51,38);
  }
  // Guiño: ojo izquierdo normal, ojo derecho cerrado (línea oscura como pestaña)
  if(type==='wink'){
    const wl=(cx,cy)=>`<path d="M${cx-7},${cy} Q${cx},${cy+7} ${cx+7},${cy}" stroke="#333" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
    return eye(29,38)+wl(51,38);
  }
  // Indiferente: pupilas mirando a la derecha
  if(type==='unamused'){
    const un=(cx,cy)=>`<ellipse cx="${cx}" cy="${cy}" rx="8" ry="7" fill="white"/><circle cx="${cx+2}" cy="${cy}" r="5" fill="${ec}"/><circle cx="${cx+2}" cy="${cy}" r="3" fill="#111"/><circle cx="${cx+3}" cy="${cy-1}" r="1" fill="white"/>`;
    return un(29,38)+un(51,38);
  }
  // Enojado: cejas anguladas hacia adentro y en V
  if(type==='angry'){
    const ae=(cx,cy)=>`<ellipse cx="${cx}" cy="${cy}" rx="8" ry="7.5" fill="white"/><circle cx="${cx}" cy="${cy}" r="5" fill="${ec}"/><circle cx="${cx}" cy="${cy}" r="3" fill="#111"/><circle cx="${cx+2}" cy="${cy-2}" r="1.2" fill="white"/>`;
    return `<path d="M20,30 L34,35" stroke="#333" stroke-width="2.5" stroke-linecap="round"/><path d="M46,35 L60,30" stroke="#333" stroke-width="2.5" stroke-linecap="round"/>`+ae(29,38)+ae(51,38);
  }
  // Corazones: ojos con forma de corazón rosa
  if(type==='hearts'){
    const heart=(cx,cy)=>`<path d="M${cx},${cy+5} C${cx-8},${cy-1} ${cx-10},${cy-7} ${cx},${cy-3} C${cx+10},${cy-7} ${cx+8},${cy-1} ${cx},${cy+5}Z" fill="#f43f5e"/>`;
    return heart(29,38)+heart(51,38);
  }
  // Espiral: ojos hipnotizados
  if(type==='spiral'){
    const sp=(cx,cy)=>`<ellipse cx="${cx}" cy="${cy}" rx="8" ry="8" fill="white"/><path d="M${cx},${cy} m4,0 a4,4 0 1,1 -4,-4 a5.5,5.5 0 1,0 5.5,5.5 a7,7 0 1,1 -7,-7" stroke="#111" stroke-width="1.5" fill="none"/><circle cx="${cx}" cy="${cy}" r="1.5" fill="#111"/>`;
    return sp(29,38)+sp(51,38);
  }
  // Llorando: ojo normal con lágrima cayendo
  if(type==='crying'){
    const cr=(cx,cy)=>eye(cx,cy)+`<path d="M${cx-2},${cy+8} Q${cx-4},${cy+13} ${cx-2},${cy+16} Q${cx},${cy+13} ${cx-2},${cy+8}Z" fill="#60A5FA"/>`;
    return cr(29,38)+cr(51,38);
  }
  // Brillante: ojo normal con destellos de estrella
  if(type==='sparkle'){
    const star=(x,y,s)=>`<path d="M${x},${y-s} L${x+s*0.3},${y-s*0.3} L${x+s},${y} L${x+s*0.3},${y+s*0.3} L${x},${y+s} L${x-s*0.3},${y+s*0.3} L${x-s},${y} L${x-s*0.3},${y-s*0.3} Z" fill="#FDE68A"/>`;
    const sp=(cx,cy)=>eye(cx,cy)+star(cx+6,cy-6,4)+star(cx-7,cy+3,2.2);
    return sp(29,38)+sp(51,38);
  }
  // Robot: ojos cuadrados con visor
  if(type==='robot'){
    const rb=(cx,cy)=>`<rect x="${cx-8}" y="${cy-6}" width="16" height="12" rx="2" fill="#0F172A" stroke="#475569" stroke-width="1.5"/><rect x="${cx-6}" y="${cy-1}" width="12" height="2.5" fill="#22D3EE"/>`;
    return rb(29,38)+rb(51,38);
  }
  // Heterocromía: un ojo del color elegido, el otro dorado
  if(type==='heterochromia'){
    const e2=(cx,cy,col)=>`<ellipse cx="${cx}" cy="${cy}" rx="8" ry="8" fill="white"/><circle cx="${cx}" cy="${cy}" r="5.5" fill="${col}"/><circle cx="${cx}" cy="${cy}" r="3" fill="#111"/><circle cx="${cx+2}" cy="${cy-2}" r="1.2" fill="white"/>`;
    return e2(29,38,ec)+e2(51,38,'#FBBF24');
  }
  return eye(29,38)+eye(51,38);
}
function avMouth(type,skinHex){
  const mc=avShade(skinHex,-40);
  if(type==='smile') return `<path d="M30,57 Q40,64 50,57" stroke="${mc}" fill="none" stroke-width="2.5" stroke-linecap="round"/>`;
  if(type==='bigsmile') return `<path d="M28,55 Q40,69 52,55" fill="#CC6644"/><rect x="29" y="55" width="22" height="5" fill="white" rx="1"/><path d="M28,55 Q40,69 52,55" stroke="#AA4422" fill="none" stroke-width="1.5"/>`;
  if(type==='serious') return `<line x1="30" y1="59" x2="50" y2="59" stroke="${mc}" stroke-width="2.5" stroke-linecap="round"/>`;
  if(type==='smirk') return `<path d="M30,59 Q40,63 48,57" stroke="${mc}" fill="none" stroke-width="2.5" stroke-linecap="round"/>`;
  if(type==='tongue') return `<path d="M30,57 Q40,64 50,57" stroke="${mc}" fill="none" stroke-width="2" stroke-linecap="round"/><ellipse cx="40" cy="64" rx="5" ry="4" fill="#E87070"/>`;
  if(type==='sad') return `<path d="M30,62 Q40,55 50,62" stroke="${mc}" fill="none" stroke-width="2.5" stroke-linecap="round"/>`;
  if(type==='surprised') return `<ellipse cx="40" cy="59" rx="5" ry="7" fill="#CC6644"/><ellipse cx="40" cy="60" rx="3" ry="5" fill="#111"/>`;
  if(type==='cat') return `<path d="M30,58 Q34,63 38,58 Q40,61 42,58 Q46,63 50,58" stroke="${mc}" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  if(type==='grin') return `<path d="M27,56 Q40,70 53,56" fill="#CC6644"/><rect x="28" y="56" width="24" height="5" fill="white" rx="1"/><path d="M27,56 Q40,70 53,56" stroke="#AA4422" fill="none" stroke-width="1.5"/>`;
  // Silbido: boca en O pequeña
  if(type==='whistle') return `<ellipse cx="40" cy="60" rx="4" ry="5" fill="#CC6644"/><ellipse cx="40" cy="60" rx="2.5" ry="3.5" fill="#111"/>`;
  // Gruñón: W simétrica con valles más profundos
  if(type==='grumpy') return `<path d="M28,60 Q33,67 40,62 Q47,67 52,60" stroke="${mc}" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  // Risotada: boca muy ancha con dientes separados
  if(type==='laugh') return `<path d="M25,55 Q40,71 55,55" fill="#CC6644"/><rect x="27" y="55" width="26" height="6" fill="white" rx="2"/><line x1="36" y1="55" x2="36" y2="61" stroke="#e8c09a" stroke-width="1"/><line x1="44" y1="55" x2="44" y2="61" stroke="#e8c09a" stroke-width="1"/><path d="M25,55 Q40,71 55,55" stroke="#AA4422" fill="none" stroke-width="1.5"/>`;
  // Baboso: sonrisa con gota de baba corta
  if(type==='drool') return `<path d="M30,57 Q40,64 50,57" stroke="${mc}" fill="none" stroke-width="2.5" stroke-linecap="round"/><path d="M38,62 Q37,66 38,68" stroke="#93c5fd" stroke-width="2.5" stroke-linecap="round" fill="none"/><ellipse cx="38" cy="69" rx="2.5" ry="1.8" fill="#93c5fd" opacity="0.9"/>`;
  // Cool: línea plana izquierda + esquina subida a la derecha
  if(type==='cool') return `<line x1="30" y1="60" x2="42" y2="60" stroke="${mc}" stroke-width="2.5" stroke-linecap="round"/><path d="M42,60 Q47,63 51,56" stroke="${mc}" fill="none" stroke-width="2.5" stroke-linecap="round"/>`;
  return '';
}
function avAccessory(acc){
  if(acc==='glasses') return `<circle cx="29" cy="38" r="9" fill="rgba(180,210,255,0.12)" stroke="#555" stroke-width="2"/><circle cx="51" cy="38" r="9" fill="rgba(180,210,255,0.12)" stroke="#555" stroke-width="2"/><line x1="38" y1="38" x2="42" y2="38" stroke="#555" stroke-width="2"/><line x1="11" y1="37" x2="20" y2="37" stroke="#555" stroke-width="1.5"/><line x1="60" y1="37" x2="69" y2="37" stroke="#555" stroke-width="1.5"/>`;
  if(acc==='sunglasses') return `<rect x="20" y="33" width="18" height="10" rx="4" fill="#111" opacity="0.9"/><rect x="42" y="33" width="18" height="10" rx="4" fill="#111" opacity="0.9"/><line x1="38" y1="38" x2="42" y2="38" stroke="#333" stroke-width="2"/><line x1="11" y1="37" x2="20" y2="37" stroke="#333" stroke-width="1.5"/><line x1="60" y1="37" x2="69" y2="37" stroke="#333" stroke-width="1.5"/>`;
  if(acc==='cap') return `<ellipse cx="40" cy="21" rx="28" ry="12" fill="#4B5563"/><rect x="9" y="24" width="62" height="7" rx="3" fill="#374151"/><rect x="8" y="24" width="22" height="5" rx="2" fill="#4B5563"/><circle cx="40" cy="10" r="3" fill="#374151"/>`;
  if(acc==='crown') return `<rect x="18" y="20" width="44" height="8" rx="1" fill="#F59E0B"/><polygon points="18,20 22,8 29,20" fill="#F59E0B"/><polygon points="34,20 40,4 46,20" fill="#F59E0B"/><polygon points="51,20 58,8 62,20" fill="#F59E0B"/><circle cx="24" cy="24" r="2" fill="#EF4444"/><circle cx="40" cy="24" r="2" fill="#10B981"/><circle cx="56" cy="24" r="2" fill="#3B82F6"/>`;
  if(acc==='headband') return `<path d="M13,26 Q40,16 67,26" stroke="#EC4899" fill="none" stroke-width="5.5" stroke-linecap="round"/>`;
  if(acc==='mask') return `<rect x="23" y="52" width="34" height="16" rx="7" fill="#E5E7EB"/><path d="M23,60 Q40,64 57,60" stroke="#9CA3AF" fill="none" stroke-width="1"/><line x1="23" y1="58" x2="12" y2="54" stroke="#9CA3AF" stroke-width="1.5"/><line x1="57" y1="58" x2="68" y2="54" stroke="#9CA3AF" stroke-width="1.5"/>`;
  if(acc==='catears') return `<path d="M14,28 L7,8 L24,18 Z" fill="#6B3A2A"/><path d="M14,27 L10,14 L21,21 Z" fill="#EC4899" opacity="0.75"/><path d="M66,28 L73,8 L56,18 Z" fill="#6B3A2A"/><path d="M66,27 L70,14 L59,21 Z" fill="#EC4899" opacity="0.75"/>`;
  if(acc==='monocle') return `<circle cx="51" cy="38" r="9" fill="rgba(180,210,255,0.12)" stroke="#888" stroke-width="2"/><line x1="60" y1="37" x2="69" y2="35" stroke="#888" stroke-width="1.5"/>`;
  if(acc==='horns') return `<path d="M16,26 Q12,12 20,8 Q18,18 20,24" fill="#DC2626"/><path d="M64,26 Q68,12 60,8 Q62,18 60,24" fill="#DC2626"/>`;
  if(acc==='wizard') return `<path d="M40,0 L22,26 L58,26 Z" fill="#7C3AED"/><ellipse cx="40" cy="26" rx="22" ry="6" fill="#6D28D9"/><circle cx="35" cy="17" r="2.5" fill="#FCD34D"/>`;
  if(acc==='halo') return `<ellipse cx="40" cy="8" rx="18" ry="5" fill="none" stroke="#FCD34D" stroke-width="3.5"/><ellipse cx="40" cy="8" rx="18" ry="5" fill="rgba(252,211,77,0.1)"/>`;
  return '';
}
function avEars(type,skinHex,skinD){
  if(type==='small') return `<ellipse cx="13" cy="46" rx="5" ry="7" fill="${skinHex}"/><ellipse cx="13" cy="46" rx="3" ry="4" fill="${skinD}"/><ellipse cx="67" cy="46" rx="5" ry="7" fill="${skinHex}"/><ellipse cx="67" cy="46" rx="3" ry="4" fill="${skinD}"/>`;
  if(type==='round') return `<ellipse cx="12" cy="46" rx="9" ry="10" fill="${skinHex}"/><ellipse cx="12" cy="46" rx="5" ry="6" fill="${skinD}"/><ellipse cx="68" cy="46" rx="9" ry="10" fill="${skinHex}"/><ellipse cx="68" cy="46" rx="5" ry="6" fill="${skinD}"/>`;
  if(type==='pointed') return `<path d="M16,39 Q17,47 15,55 Q7,54 3,47 Q0,38 4,30 Q11,31 16,39Z" fill="${skinHex}"/><path d="M14,42 Q15,47 14,51 Q9,50 7,46 Q6,41 9,37 Q12,38 14,42Z" fill="${skinD}"/><path d="M64,39 Q63,47 65,55 Q73,54 77,47 Q80,38 76,30 Q69,31 64,39Z" fill="${skinHex}"/><path d="M66,42 Q65,47 66,51 Q71,50 73,46 Q74,41 71,37 Q68,38 66,42Z" fill="${skinD}"/>`;
  if(type==='earrings') return `<ellipse cx="13" cy="46" rx="7" ry="9" fill="${skinHex}"/><ellipse cx="13" cy="46" rx="4" ry="5.5" fill="${skinD}"/><circle cx="13" cy="55" r="2.2" fill="#FBBF24" stroke="#B45309" stroke-width="0.6"/><ellipse cx="67" cy="46" rx="7" ry="9" fill="${skinHex}"/><ellipse cx="67" cy="46" rx="4" ry="5.5" fill="${skinD}"/><circle cx="67" cy="55" r="2.2" fill="#FBBF24" stroke="#B45309" stroke-width="0.6"/>`;
  if(type==='fox') return `<path d="M16,30 L24,8 L29,32 Q22,38 16,36Z" fill="#F97316"/><path d="M18,28 L23,14 L26,29 Q22,32 18,30Z" fill="#FFF7ED"/><path d="M64,30 L56,8 L51,32 Q58,38 64,36Z" fill="#F97316"/><path d="M62,28 L57,14 L54,29 Q58,32 62,30Z" fill="#FFF7ED"/>`;
  if(type==='bear') return `<circle cx="11" cy="32" r="11" fill="#92654A"/><circle cx="11" cy="32" r="6" fill="#C99172"/><circle cx="69" cy="32" r="11" fill="#92654A"/><circle cx="69" cy="32" r="6" fill="#C99172"/>`;
  if(type==='dragon') return `<path d="M16,39 Q17,47 15,55 Q7,54 3,47 Q0,38 4,30 Q11,31 16,39Z" fill="#22C55E"/><path d="M14,42 Q15,47 14,51 Q9,50 7,46 Q6,41 9,37 Q12,38 14,42Z" fill="#15803D"/><polygon points="6,33 2,26 9,30" fill="#15803D"/><polygon points="3,40 0,35 5,38" fill="#15803D"/><path d="M64,39 Q63,47 65,55 Q73,54 77,47 Q80,38 76,30 Q69,31 64,39Z" fill="#22C55E"/><path d="M66,42 Q65,47 66,51 Q71,50 73,46 Q74,41 71,37 Q68,38 66,42Z" fill="#15803D"/><polygon points="74,33 78,26 71,30" fill="#15803D"/><polygon points="77,40 80,35 75,38" fill="#15803D"/>`;
  if(type==='hoop') return `<ellipse cx="13" cy="46" rx="7" ry="9" fill="${skinHex}"/><ellipse cx="13" cy="46" rx="4" ry="5.5" fill="${skinD}"/><circle cx="13" cy="58" r="5" fill="none" stroke="#FBBF24" stroke-width="1.8"/><ellipse cx="67" cy="46" rx="7" ry="9" fill="${skinHex}"/><ellipse cx="67" cy="46" rx="4" ry="5.5" fill="${skinD}"/><circle cx="67" cy="58" r="5" fill="none" stroke="#FBBF24" stroke-width="1.8"/>`;
  return `<ellipse cx="13" cy="46" rx="7" ry="9" fill="${skinHex}"/><ellipse cx="13" cy="46" rx="4" ry="5.5" fill="${skinD}"/><ellipse cx="67" cy="46" rx="7" ry="9" fill="${skinHex}"/><ellipse cx="67" cy="46" rx="4" ry="5.5" fill="${skinD}"/>`;
}
function avNose(type,skinD){
  if(type==='button') return `<ellipse cx="40" cy="51" rx="3" ry="2.5" fill="${skinD}" opacity="0.55"/>`;
  if(type==='wide') return `<path d="M35,48 Q40,56 45,48" stroke="${skinD}" fill="none" stroke-width="2" stroke-linecap="round"/>`;
  if(type==='pinky') return `<ellipse cx="40" cy="50" rx="3.5" ry="3" fill="#F472B6"/><ellipse cx="38.7" cy="48.8" rx="1" ry="0.8" fill="#FBCFE8"/>`;
  if(type==='piggy') return `<ellipse cx="40" cy="50" rx="5" ry="3.5" fill="#F4A7A7"/><ellipse cx="38" cy="50" rx="1.1" ry="1.5" fill="#B45757"/><ellipse cx="42" cy="50" rx="1.1" ry="1.5" fill="#B45757"/>`;
  if(type==='witch') return `<path d="M39,40 Q35,48 33,54 Q36,58 40,55 Q38,48 41,42Z" fill="${skinD}" opacity="0.85"/><circle cx="34" cy="53" r="1.4" fill="${skinD}"/>`;
  if(type==='clown') return `<circle cx="40" cy="52" r="5.5" fill="#EF4444"/><circle cx="38" cy="50" r="1.5" fill="#FCA5A5"/>`;
  if(type==='freckles') return `<path d="M37,50 Q40,54 43,50" stroke="${skinD}" fill="none" stroke-width="1.5" stroke-linecap="round"/><circle cx="32" cy="48" r="0.8" fill="${skinD}" opacity="0.6"/><circle cx="35" cy="51" r="0.8" fill="${skinD}" opacity="0.6"/><circle cx="29" cy="51" r="0.8" fill="${skinD}" opacity="0.6"/><circle cx="48" cy="48" r="0.8" fill="${skinD}" opacity="0.6"/><circle cx="45" cy="51" r="0.8" fill="${skinD}" opacity="0.6"/><circle cx="51" cy="51" r="0.8" fill="${skinD}" opacity="0.6"/>`;
  return `<path d="M37,50 Q40,54 43,50" stroke="${skinD}" fill="none" stroke-width="1.5" stroke-linecap="round"/>`;
}
function avCreatureEyes(type,ec,style='animal'){
  const eye=(cx)=>`<ellipse cx="${cx}" cy="40" rx="9" ry="10" fill="${style==='robot'?'#111827':'#fff'}"/><circle cx="${cx}" cy="40" r="5" fill="${ec}"/><circle cx="${cx}" cy="40" r="2.8" fill="#111"/><circle cx="${cx+2}" cy="38" r="1.2" fill="#fff"/>`;
  if(type==='happy') return `<path d="M21,41 Q29,33 37,41 M43,41 Q51,33 59,41" stroke="${style==='robot'?'#0F172A':'#374151'}" fill="none" stroke-width="2.5" stroke-linecap="round"/>`;
  if(type==='sleepy') return `<path d="M20,40 Q29,47 38,40 M42,40 Q51,47 60,40" stroke="${style==='robot'?'#0F172A':'#374151'}" fill="none" stroke-width="2.5" stroke-linecap="round"/>`;
  if(type==='stars') return `<text x="29" y="45" text-anchor="middle" font-size="16" fill="${ec}">★</text><text x="51" y="45" text-anchor="middle" font-size="16" fill="${ec}">★</text>`;
  if(type==='hearts') return `<path d="M29,47 C18,38 25,31 29,37 C33,31 40,38 29,47Z" fill="#F43F5E"/><path d="M51,47 C40,38 47,31 51,37 C55,31 62,38 51,47Z" fill="#F43F5E"/>`;
  if(type==='robot'||style==='robot'&&type==='normal') return `<rect x="19" y="32" width="20" height="16" rx="5" fill="#111827" stroke="${ec}" stroke-width="2"/><rect x="41" y="32" width="20" height="16" rx="5" fill="#111827" stroke="${ec}" stroke-width="2"/><circle cx="29" cy="40" r="4" fill="${ec}"/><circle cx="51" cy="40" r="4" fill="${ec}"/>`;
  if(type==='sparkle') return eye(29)+eye(51)+`<path d="M18,28 L20,32 L24,34 L20,36 L18,41 L16,36 L12,34 L16,32Z M62,28 L64,32 L68,34 L64,36 L62,41 L60,36 L56,34 L60,32Z" fill="#FDE68A"/>`;
  return eye(29)+eye(51);
}
function avCreatureMouth(type,style='animal',color='#374151'){
  const stroke=style==='robot'?'#0F172A':color;
  if(type==='bigsmile'||type==='grin'||type==='laugh') return `<path d="M27,56 Q40,70 53,56 Q40,63 27,56Z" fill="#F8FAFC" stroke="${stroke}" stroke-width="2"/>`;
  if(type==='serious') return `<path d="M31,59 L49,59" stroke="${stroke}" fill="none" stroke-width="3" stroke-linecap="round"/>`;
  if(type==='sad') return `<path d="M31,63 Q40,55 49,63" stroke="${stroke}" fill="none" stroke-width="2.5" stroke-linecap="round"/>`;
  if(type==='surprised'||type==='whistle') return `<ellipse cx="40" cy="60" rx="5" ry="7" fill="#111827" stroke="${stroke}" stroke-width="1.5"/>`;
  if(type==='tongue'||type==='drool') return `<path d="M31,57 Q40,64 49,57" stroke="${stroke}" fill="none" stroke-width="2.5" stroke-linecap="round"/><ellipse cx="40" cy="64" rx="5" ry="3.5" fill="#F472B6"/>`;
  if(type==='cat') return `<path d="M30,58 Q35,64 40,58 Q45,64 50,58" stroke="${stroke}" fill="none" stroke-width="2.5" stroke-linecap="round"/>`;
  return `<path d="M32,58 Q40,64 48,58" stroke="${stroke}" fill="none" stroke-width="2.5" stroke-linecap="round"/>`;
}
function avCreatureAccessory(acc,style='animal',color='#6B7280'){
  if(acc==='glasses') return `<circle cx="29" cy="40" r="10" fill="rgba(180,210,255,.12)" stroke="${color}" stroke-width="2"/><circle cx="51" cy="40" r="10" fill="rgba(180,210,255,.12)" stroke="${color}" stroke-width="2"/><path d="M39,40 L41,40" stroke="${color}" stroke-width="2"/>`;
  if(acc==='sunglasses') return `<rect x="18" y="33" width="21" height="13" rx="5" fill="#111827" opacity=".92"/><rect x="41" y="33" width="21" height="13" rx="5" fill="#111827" opacity=".92"/><path d="M39,39 L41,39" stroke="#111827" stroke-width="2"/>`;
  if(acc==='mask') return `<path d="M22,55 Q40,65 58,55 L56,68 Q40,75 24,68Z" fill="#E5E7EB" stroke="${color}" stroke-width="1.2"/>`;
  if(acc==='headband') return `<path d="M14,27 Q40,17 66,27" stroke="#EC4899" fill="none" stroke-width="5" stroke-linecap="round"/>`;
  if(acc==='catears') return `<path d="M19,28 L12,8 L31,20Z M61,28 L68,8 L49,20Z" fill="#6B3A2A" stroke="#EC4899" stroke-width="2"/>`;
  if(acc==='monocle') return `<circle cx="51" cy="40" r="10" fill="rgba(180,210,255,.12)" stroke="#FBBF24" stroke-width="2"/><path d="M61,39 L70,34" stroke="#FBBF24" stroke-width="1.5"/>`;
  if(acc==='cap') return `<path d="M15,28 Q40,8 65,28Z" fill="#4B5563"/><path d="M10,28 Q40,24 70,29" stroke="#374151" stroke-width="6" stroke-linecap="round"/>`;
  if(acc==='horns') return `<path d="M20,29 Q12,13 24,10 Q25,21 30,28Z M60,29 Q68,13 56,10 Q55,21 50,28Z" fill="#DC2626"/>`;
  if(acc==='wizard') return `<path d="M40,2 L21,29 L59,29Z" fill="#7C3AED" stroke="#C4B5FD" stroke-width="1.5"/><circle cx="35" cy="17" r="2.5" fill="#FCD34D"/>`;
  if(acc==='halo') return `<ellipse cx="40" cy="9" rx="21" ry="6" fill="none" stroke="#FCD34D" stroke-width="3.5"/>`;
  if(acc==='crown') return `<path d="M19,27 L22,8 L40,20 L58,8 L61,27Z" fill="#F59E0B" stroke="#FDE68A" stroke-width="1.5"/>`;
  return '';
}
function avatarAccessoryIsBack(acc){
  return new Set(['cap','horns','wizard','halo','catears']).has(acc);
}
function buildAnimalSVG(cfg,size=80){
  const av=Object.assign({},AV_DEFAULT,cfg||{});
  const species=AV_ANIMAL_SPECIES.find(x=>x.id===av.animal)?.id||'dog';
  const eyeHex=AV_EYE_COLOR.find(x=>x.id===av.eyeColor)?.hex||'#6B3A2A';
  const palettes={dog:['#C58B5A','#8B5E3C','#F3D0A2'],cat:['#F59E0B','#B45309','#FDE68A'],fox:['#F97316','#C2410C','#FFF7ED'],rabbit:['#E5E7EB','#9CA3AF','#FBCFE8'],bear:['#8B5E3C','#5B3A29','#D6A77A'],panda:['#F3F4F6','#111827','#FFFFFF']};
  let [fur,dark,muzzle]=palettes[species];
  const furChoice=AV_FUR_COLOR.find(x=>x.id===av.furColor);
  if(furChoice&&!furChoice.free){fur=furChoice.fur;dark=furChoice.dark;muzzle=furChoice.muzzle;}
  const ears={
    dog:`<path d="M19,28 Q4,19 8,48 Q12,58 25,48Z" fill="${dark}"/><path d="M61,28 Q76,19 72,48 Q68,58 55,48Z" fill="${dark}"/>`,
    cat:`<path d="M17,31 L13,7 L32,22Z" fill="${fur}" stroke="${dark}" stroke-width="2"/><path d="M63,31 L67,7 L48,22Z" fill="${fur}" stroke="${dark}" stroke-width="2"/>`,
    fox:`<path d="M16,34 L10,4 L34,22Z" fill="${fur}"/><path d="M64,34 L70,4 L46,22Z" fill="${fur}"/><path d="M17,27 L14,13 L27,23Z" fill="#FED7AA"/><path d="M63,27 L66,13 L53,23Z" fill="#FED7AA"/>`,
    rabbit:`<ellipse cx="25" cy="17" rx="10" ry="23" fill="${fur}" stroke="${dark}" stroke-width="2"/><ellipse cx="55" cy="17" rx="10" ry="23" fill="${fur}" stroke="${dark}" stroke-width="2"/>`,
    bear:`<circle cx="18" cy="24" r="13" fill="${dark}"/><circle cx="62" cy="24" r="13" fill="${dark}"/><circle cx="18" cy="24" r="7" fill="${muzzle}"/><circle cx="62" cy="24" r="7" fill="${muzzle}"/>`,
    panda:`<circle cx="18" cy="24" r="13" fill="${dark}"/><circle cx="62" cy="24" r="13" fill="${dark}"/>`,
  }[species];
  const cheek=species==='panda'?`<ellipse cx="40" cy="55" rx="22" ry="16" fill="${muzzle}"/>`:`<ellipse cx="40" cy="54" rx="22" ry="17" fill="${muzzle}"/>`;
  const nose=`<path d="M35,51 Q40,47 45,51 Q44,57 40,58 Q36,57 35,51Z" fill="#27272A"/>`;
  const pandaMarks=species==='panda'&&av.furPattern!=='furpattern_mask'?`<ellipse cx="28" cy="39" rx="11" ry="14" fill="#111827" transform="rotate(-25 28 39)"/><ellipse cx="52" cy="39" rx="11" ry="14" fill="#111827" transform="rotate(25 52 39)"/>`:'';
  const blazeColor=species==='panda'?'#C7CCD3':muzzle;
  const patternShapes={
    furpattern_blaze:`<path d="M40,14 Q38,21 38,31 Q40,34 42,31 Q42,21 40,14Z" fill="${blazeColor}"/>`,
    furpattern_spots:`<ellipse cx="22" cy="27" rx="5" ry="4" fill="${dark}"/><ellipse cx="58" cy="30" rx="4" ry="6" fill="${dark}"/><circle cx="31" cy="22" r="2" fill="${dark}"/><circle cx="49" cy="22" r="2" fill="${dark}"/>`,
    furpattern_stripes:`<path d="M29,17 L36,21 L34,24 L28,21Z M26,24 L32,27 L30,30 L24,27Z M51,17 L44,21 L46,24 L52,21Z M54,24 L48,27 L50,30 L56,27Z" fill="${dark}"/>`,
    furpattern_freckles:`<g fill="${dark}"><circle cx="23" cy="23" r="1.3"/><circle cx="28" cy="21" r="1.5"/><circle cx="34" cy="24" r="1.2"/><circle cx="46" cy="24" r="1.2"/><circle cx="52" cy="21" r="1.5"/><circle cx="57" cy="23" r="1.3"/></g>`,
    furpattern_mask:`<ellipse cx="28" cy="40" rx="11" ry="14" fill="${dark}"/><ellipse cx="52" cy="40" rx="11" ry="14" fill="${dark}"/>`,
  };
  const furPattern=patternShapes[av.furPattern]||'';
  const eyes=avCreatureEyes(av.eyeType,eyeHex,'animal');
  const mouth=avCreatureMouth(av.mouth,'animal',dark);
  const accessory=avCreatureAccessory(av.accessory,'animal',dark);
  const backAccessory=avatarAccessoryIsBack(av.accessory)?accessory:'';
  const frontAccessory=avatarAccessoryIsBack(av.accessory)?'':accessory;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -8 88 96" preserveAspectRatio="xMidYMid meet" width="${size}" height="${size}">${backAccessory}${ears}<circle cx="40" cy="43" r="29" fill="${fur}" stroke="${dark}" stroke-width="1.5"/><g data-fur-pattern="${av.furPattern}">${furPattern}</g>${pandaMarks}${eyes}${cheek}${nose}${mouth}${frontAccessory}</svg>`;
}
function buildExtraterrestrialSVG(cfg,size=80){
  const av=Object.assign({},AV_DEFAULT,cfg||{});
  const palettes={greeny:['#86EFAC','#166534','#BBF7D0'],bluey:['#67E8F9','#155E75','#CFFAFE'],purply:['#C4B5FD','#5B21B6','#EDE9FE'],crystal:['#BFDBFE','#2563EB','#DBEAFE'],slime:['#BEF264','#3F6212','#ECFCCB'],cosmic:['#F0ABFC','#86198F','#FAE8FF'],sunny:['#FDE047','#A16207','#FEF9C3'],nebula:['#FDA4AF','#9D174D','#FCE7F3'],lava:['#FB7185','#9F1239','#FED7AA'],ice:['#A5F3FC','#0E7490','#ECFEFF']};
  let [skin,dark,glow]=palettes[av.extraterrestrial]||palettes.greeny;
  const alienChoice=AV_ALIEN_COLOR.find(x=>x.id===av.alienColor);
  if(alienChoice&&!alienChoice.free){skin=alienChoice.skin;dark=alienChoice.dark;}
  const faceHighlight=alienChoice&&!alienChoice.free?avShade(skin,24):glow;
  const eyeHex=AV_EYE_COLOR.find(x=>x.id===av.eyeColor)?.hex||'#6B3A2A';
  const antennaColors={glow,antenna_cyan:'#22D3EE',antenna_pink:'#F472B6',antenna_gold:'#FBBF24',antenna_violet:'#A78BFA'};
  const antennaGlow=antennaColors[av.antennaColor]||glow;
  const antennaShapes={
    dual:`<path d="M32,17 Q28,7 22,6 M48,17 Q52,7 58,6"/><circle cx="22" cy="6" r="3"/><circle cx="58" cy="6" r="3"/>`,
    antenna_straight:`<path d="M30,18 L24,5 M50,18 L56,5"/><circle cx="24" cy="5" r="3"/><circle cx="56" cy="5" r="3"/>`,
    antenna_central:`<path d="M40,16 L40,3"/><circle cx="40" cy="3" r="4"/>`,
    antenna_triple:`<path d="M31,18 L22,7 M40,16 L40,3 M49,18 L58,7"/><circle cx="22" cy="7" r="3"/><circle cx="40" cy="3" r="3"/><circle cx="58" cy="7" r="3"/>`,
  };
  const antenna=`<g stroke="${dark}" fill="${antennaGlow}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${antennaShapes[av.antennaStyle]||antennaShapes.dual}</g>`;
  const headShapes={
    greeny:`<ellipse cx="40" cy="45" rx="27" ry="31" fill="${skin}" stroke="${dark}" stroke-width="1.5"/>`,
    bluey:`<circle cx="40" cy="45" r="29" fill="${skin}" stroke="${dark}" stroke-width="1.5"/>`,
    purply:`<path d="M40,11 Q66,16 68,44 Q68,70 40,76 Q12,70 12,44 Q14,16 40,11Z" fill="${skin}" stroke="${dark}" stroke-width="1.5"/>`,
    crystal:`<polygon points="40,9 64,23 69,52 40,77 11,52 16,23" fill="${skin}" stroke="${dark}" stroke-width="1.5"/>`,
    slime:`<path d="M14,48 Q13,20 31,16 Q40,6 49,16 Q67,20 66,48 Q64,72 53,67 Q45,78 37,68 Q25,76 22,64 Q14,65 14,48Z" fill="${skin}" stroke="${dark}" stroke-width="1.5"/>`,
    cosmic:`<path d="M40,10 L47,20 L60,15 L58,29 L70,36 L58,43 L62,57 L48,55 L40,70 L32,55 L18,57 L22,43 L10,36 L22,29 L20,15 L33,20Z" fill="${skin}" stroke="${dark}" stroke-width="1.5"/>`,
    sunny:`<circle cx="40" cy="45" r="27" fill="${skin}" stroke="${dark}" stroke-width="1.5"/><path d="M40,9 L40,14 M40,76 L40,81 M4,45 L10,45 M70,45 L76,45" stroke="${glow}" stroke-width="3" stroke-linecap="round"/>`,
    nebula:`<path d="M16,52 Q7,33 24,25 Q25,8 42,16 Q59,8 61,27 Q77,35 64,51 Q68,68 50,67 Q38,80 28,66 Q12,70 16,52Z" fill="${skin}" stroke="${dark}" stroke-width="1.5"/>`,
    lava:`<polygon points="40,12 62,18 70,42 60,67 40,75 20,67 10,42 18,18" fill="${skin}" stroke="${dark}" stroke-width="1.5"/>`,
    ice:`<polygon points="40,10 59,19 69,40 59,63 40,76 21,63 11,40 21,19" fill="${skin}" stroke="${dark}" stroke-width="1.5"/>`,
  };
  const head=headShapes[av.extraterrestrial]||headShapes.greeny;
  const eyes=avCreatureEyes(av.eyeType,eyeHex,'extraterrestrial');
  const mouth=avCreatureMouth(av.mouth,'extraterrestrial',dark);
  const accessory=avCreatureAccessory(av.accessory,'extraterrestrial',glow);
  const backAccessory=avatarAccessoryIsBack(av.accessory)?accessory:'';
  const frontAccessory=avatarAccessoryIsBack(av.accessory)?'':accessory;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -8 88 96" preserveAspectRatio="xMidYMid meet" width="${size}" height="${size}">${backAccessory}${antenna}${head}${eyes}${mouth}${frontAccessory}<circle cx="40" cy="20" r="3" fill="${faceHighlight}" opacity=".7"/></svg>`;
}
function buildRobotSVG(cfg,size=80){
  const av=Object.assign({},AV_DEFAULT,cfg||{});
  const palettes={android:['#CBD5E1','#475569','#22D3EE'],droid:['#D1D5DB','#374151','#FBBF24'],mecha:['#93C5FD','#1D4ED8','#F87171'],retro:['#FDE68A','#92400E','#F97316'],cyber:['#C4B5FD','#6D28D9','#22D3EE'],sentinel:['#A7F3D0','#047857','#FDE047'],stealth:['#64748B','#0F172A','#94A3B8'],quantum:['#DDD6FE','#7C3AED','#F0ABFC'],worker:['#FDBA74','#9A3412','#FACC15'],hologram:['#A5F3FC','#155E75','#FFFFFF']};
  let [metal,dark,glow]=palettes[av.robot]||palettes.android;
  const shellChoice=AV_ROBOT_SHELL.find(x=>x.id===av.robotShell),screenChoice=AV_ROBOT_SCREEN.find(x=>x.id===av.robotScreen);
  if(shellChoice&&!shellChoice.free){metal=shellChoice.hex;dark=avShade(metal,-75);}
  if(screenChoice&&!screenChoice.free)glow=screenChoice.hex;
  const eyeHex=AV_EYE_COLOR.find(x=>x.id===av.eyeColor)?.hex||'#22D3EE';
  const details=av.robot==='mecha'?`<path d="M15,29 L23,22 M65,29 L57,22" stroke="${glow}" stroke-width="4" stroke-linecap="round"/>`:`<rect x="28" y="20" width="24" height="5" rx="2" fill="${glow}" opacity=".8"/>`;
  const robotHeads={
    android:`<rect x="12" y="17" width="56" height="52" rx="17" fill="${metal}" stroke="${dark}" stroke-width="2"/>`,
    droid:`<circle cx="40" cy="44" r="29" fill="${metal}" stroke="${dark}" stroke-width="2"/>`,
    mecha:`<path d="M25,14 L55,14 L69,30 L63,65 L40,74 L17,65 L11,30Z" fill="${metal}" stroke="${dark}" stroke-width="2.5"/>`,
    retro:`<rect x="9" y="21" width="62" height="46" rx="8" fill="${metal}" stroke="${dark}" stroke-width="2"/><path d="M15,27 H65" stroke="${glow}" stroke-width="3"/>`,
    cyber:`<polygon points="25,13 55,13 69,29 63,62 40,74 17,62 11,29" fill="${metal}" stroke="${dark}" stroke-width="2"/>`,
    sentinel:`<path d="M40,10 L67,25 L62,64 L40,76 L18,64 L13,25Z" fill="${metal}" stroke="${dark}" stroke-width="2.5"/>`,
    stealth:`<path d="M40,11 Q62,15 68,34 L60,67 Q40,76 20,67 L12,34 Q18,15 40,11Z" fill="${metal}" stroke="${dark}" stroke-width="2"/>`,
    quantum:`<circle cx="40" cy="44" r="25" fill="${metal}" stroke="${dark}" stroke-width="2"/><ellipse cx="40" cy="44" rx="33" ry="12" fill="none" stroke="${glow}" stroke-width="2" transform="rotate(-18 40 44)"/>`,
    worker:`<path d="M22,16 H58 Q65,16 65,24 V62 Q65,70 58,70 H22 Q15,70 15,62 V24 Q15,16 22,16Z" fill="${metal}" stroke="${dark}" stroke-width="2"/><ellipse cx="40" cy="18" rx="18" ry="5" fill="${glow}" opacity=".5"/>`,
    hologram:`<path d="M40,8 L69,39 L40,78 L11,39Z" fill="${metal}" fill-opacity=".65" stroke="${glow}" stroke-width="2"/>`,
  };
  const eyes=avCreatureEyes(av.eyeType,eyeHex,'robot');
  const screen=`<rect x="20" y="31" width="40" height="27" rx="6" fill="${avShade(glow,-105)}" stroke="${glow}" stroke-width="1.5" opacity=".96"/>`;
  const mouth=avCreatureMouth(av.mouth,'robot',dark);
  const accessory=avCreatureAccessory(av.accessory,'robot',glow);
  const backAccessory=avatarAccessoryIsBack(av.accessory)?accessory:'';
  const frontAccessory=avatarAccessoryIsBack(av.accessory)?'':accessory;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -8 88 96" preserveAspectRatio="xMidYMid meet" width="${size}" height="${size}">${backAccessory}<path d="M40,13 L40,5" stroke="${dark}" stroke-width="2"/><circle cx="40" cy="4" r="3" fill="${glow}"/>${robotHeads[av.robot]||robotHeads.android}${screen}${details}${eyes}${mouth}${frontAccessory}<circle cx="22" cy="61" r="3" fill="${glow}"/></svg>`;
}
function buildAvatarSVG(cfg,size=80){
  const av=normalizeAvatarConfig(cfg);
  if(av.style==='animal') return buildAnimalSVG(av,size);
  if(av.style==='extraterrestrial') return buildExtraterrestrialSVG(av,size);
  if(av.style==='robot') return buildRobotSVG(av,size);
  const skinHex=AV_SKIN.find(x=>x.id===av.skin)?.hex||'#F1C27D';
  const hairHex=AV_HAIR_COLOR.find(x=>x.id===av.hairColor)?.hex||'#1a1a2e';
  const eyeHex=AV_EYE_COLOR.find(x=>x.id===av.eyeColor)?.hex||'#6B3A2A';
  const skinD=avShade(skinHex,-25);
  const p=[];
  p.push(avHairBack(av.hairStyle,hairHex));
  if(avatarAccessoryIsBack(av.accessory)) p.push(avAccessory(av.accessory));
  const headShapes={oval:`<ellipse cx="40" cy="46" rx="27" ry="30" fill="${skinHex}"/>`,head_round:`<ellipse cx="40" cy="46" rx="29" ry="29" fill="${skinHex}"/>`,head_soft_square:`<path d="M17,24 Q17,16 25,16 H55 Q63,16 63,24 V58 Q63,75 40,76 Q17,75 17,58Z" fill="${skinHex}"/>`,head_long:`<ellipse cx="40" cy="46" rx="25" ry="33" fill="${skinHex}"/>`};
  p.push(headShapes[av.headShape]||headShapes.oval);
  p.push(avEars(av.ears,skinHex,skinD));
  p.push(avHumanBrows(av.brows,hairHex));
  p.push(avEyes(av.eyeType,eyeHex,skinHex));
  p.push(avNose(av.nose,skinD));
  p.push(avMouth(av.mouth,skinHex));
  p.push(avHairFront(av.hairStyle,hairHex));
  if(!avatarAccessoryIsBack(av.accessory)) p.push(avAccessory(av.accessory));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 88 96" preserveAspectRatio="xMidYMid meet" width="${size}" height="${size}">${p.join('')}</svg>`;
}
root.MATH_ATTACK_AVATAR_RENDERER=Object.freeze({buildAvatarSVG,normalizeAvatarConfig});
})(typeof globalThis!=='undefined'?globalThis:this);
