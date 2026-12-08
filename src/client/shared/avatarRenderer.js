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
  {id:'fur_white',label:'Blanco',cost:45,fur:'#F8FAFC',dark:'#94A3B8',muzzle:'#FFFFFF'},
  {id:'fur_black',label:'Negro',cost:45,fur:'#3F3F46',dark:'#18181B',muzzle:'#A1A1AA'},
  {id:'fur_orange',label:'Naranja',cost:45,fur:'#FB923C',dark:'#C2410C',muzzle:'#FFEDD5'},
  {id:'fur_pink',label:'Rosa',cost:45,fur:'#F9A8D4',dark:'#BE185D',muzzle:'#FCE7F3'},
  {id:'fur_blue',label:'Azul',cost:45,fur:'#7DB3F5',dark:'#1D4ED8',muzzle:'#DBEAFE'},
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
  {id:'alien_red',label:'Rojo',cost:45,skin:'#F87171',dark:'#7F1D1D',hex:'#F87171'},
  {id:'alien_silver',label:'Plateado',cost:45,skin:'#CBD5E1',dark:'#475569',hex:'#CBD5E1'},
  {id:'alien_galaxy',label:'Azul galaxia',cost:45,skin:'#818CF8',dark:'#312E81',hex:'#818CF8'},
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
  {id:'hair_bob',        label:'Melena',               free:true},
  {id:'hair_curtain',    label:'Cortina',              free:true},
  {id:'hair_long_bangs', label:'Largo con flequillo',  cost:60},
  {id:'hair_flame',      label:'Llamarada',            cost:75},
  {id:'hair_side_part',  label:'Raya al lado',         free:true},
  {id:'hair_high_pony',  label:'Cola alta',            cost:60},
  {id:'hair_side_braid', label:'Trenza de lado',       cost:75},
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
  {id:'koala',   label:'Koala',     free:true},
  {id:'frog',    label:'Rana',      free:true},
  {id:'penguin', label:'Pingüino',  unlockId:'animal_penguin', cost:60},
  {id:'unicorn', label:'Unicornio', unlockId:'animal_unicorn', cost:75},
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
  {id:'jelly',    label:'Medusa',  free:true},
  {id:'mushroom', label:'Hongo',   free:true},
  {id:'moon',     label:'Luna',    unlockId:'alien_type_moon',  cost:60},
  {id:'heart',    label:'Corazón', unlockId:'alien_type_heart', cost:75},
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
  {id:'tv',     label:'Televisor', free:true},
  {id:'bulb',   label:'Foco',      free:true},
  {id:'rocket', label:'Cohete',    unlockId:'robot_type_rocket', cost:60},
  {id:'catbot', label:'Gatobot',   unlockId:'robot_type_catbot', cost:75},
];
const AV_ANIMAL_NOSE=[
  {id:'natural',label:'Natural',free:true},
  {id:'anose_button',label:'Botón',free:true},
  {id:'anose_heart',label:'Corazón',cost:40},
  {id:'anose_pink',label:'Rosa',cost:45},
  {id:'anose_triangle',label:'Triangular',cost:50},
  {id:'anose_shiny',label:'Brillante',cost:55},
];
const AV_ANIMAL_DETAIL=[
  {id:'none',label:'Ninguno',free:true},
  {id:'adet_whiskers',label:'Bigotes',free:true},
  {id:'adet_blush',label:'Mejillas',cost:40},
  {id:'adet_fangs',label:'Colmillos',cost:45},
  {id:'adet_buckteeth',label:'Dientes de conejo',cost:50},
  {id:'adet_lashes',label:'Pestañas',cost:55},
];
const AV_ANIMAL_COLLAR=[
  {id:'none',label:'Ninguno',free:true},
  {id:'collar_red',label:'Collar rojo',free:true},
  {id:'collar_bell',label:'Cascabel',cost:40},
  {id:'collar_scarf',label:'Pañuelo',cost:45},
  {id:'collar_bow',label:'Moño',cost:50},
  {id:'collar_medal',label:'Medalla',cost:55},
  {id:'collar_flower',label:'Flor',cost:60},
];
const AV_ALIEN_MARK=[
  {id:'none',label:'Ninguna',free:true},
  {id:'amark_dots',label:'Puntos',free:true},
  {id:'amark_stripes',label:'Rayas',cost:40},
  {id:'amark_stars',label:'Estrellas',cost:45},
  {id:'amark_thirdeye',label:'Tercer ojo',cost:50},
  {id:'amark_swirl',label:'Espiral',cost:55},
];
const AV_ALIEN_CREST=[
  {id:'none',label:'Ninguno',free:true},
  {id:'crest_horns',label:'Cuernitos',free:true},
  {id:'crest_fins',label:'Aletas',cost:40},
  {id:'crest_spikes',label:'Picos',cost:45},
  {id:'crest_frill',label:'Volantes',cost:50},
  {id:'crest_ring',label:'Anillo',cost:55},
];
const AV_ROBOT_ANTENNA=[
  {id:'default',label:'Original',free:true},
  {id:'rant_spring',label:'Resorte',free:true},
  {id:'rant_dish',label:'Parabólica',cost:40},
  {id:'rant_propeller',label:'Hélice',cost:45},
  {id:'rant_bolt',label:'Rayo',cost:50},
  {id:'rant_twin',label:'Doble',cost:55},
];
const AV_ROBOT_SIDE=[
  {id:'none',label:'Ninguna',free:true},
  {id:'rside_bolts',label:'Tornillos',free:true},
  {id:'rside_headphones',label:'Audífonos',cost:40},
  {id:'rside_lights',label:'Luces',cost:45},
  {id:'rside_wings',label:'Alas',cost:50},
  {id:'rside_gears',label:'Engranes',cost:55},
  {id:'rside_arms',label:'Pinzas',cost:60},
];
const AV_ROBOT_STICKER=[
  {id:'none',label:'Ninguna',free:true},
  {id:'sticker_star',label:'Estrella',free:true},
  {id:'sticker_bolt',label:'Rayo',cost:40},
  {id:'sticker_heart',label:'Corazón',cost:45},
  {id:'sticker_number',label:'Número 1',cost:50},
  {id:'sticker_gear',label:'Engrane',cost:55},
];
const AV_BROW_COLOR=[
  {id:'hair',label:'Igual al cabello',free:true},
  {id:'black',label:'Negro',hex:'#1a1a2e',free:true},
  {id:'dbrown',label:'Castaño',hex:'#3B1F0A',free:true},
  {id:'brown',label:'Marrón',hex:'#6B3A2A',free:true},
  {id:'blonde',label:'Rubio',hex:'#D4A847',free:true},
  {id:'red',label:'Rojo',hex:'#C0392B',free:true},
  {id:'gray',label:'Gris',hex:'#888888',free:true},
  {id:'white',label:'Blanco',hex:'#E0E0E0',free:true},
  {id:'blue',label:'Azul',hex:'#3B82F6',free:true},
  {id:'pink',label:'Rosa',hex:'#EC4899',free:true},
  {id:'purple',label:'Morado',hex:'#8B5CF6',free:true},
];
const AV_DEFAULT={style:'human',animal:'dog',extraterrestrial:'greeny',robot:'android',skin:'canela',headShape:'oval',brows:'soft',browColor:'hair',hairStyle:'short',hairColor:'black',eyeType:'normal',eyeColor:'brown',mouth:'smile',accessory:'none',ears:'normal',nose:'shadow',furColor:'natural',furPattern:'natural',alienColor:'native',antennaStyle:'dual',antennaColor:'glow',robotShell:'default',robotScreen:'default',animalNose:'natural',animalDetail:'none',collar:'none',alienMark:'none',alienCrest:'none',robotAntenna:'default',robotSide:'none',robotSticker:'none'};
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
  if(!AV_ANIMAL_NOSE.some(item=>item.id===av.animalNose)) av.animalNose='natural';
  if(!AV_ANIMAL_DETAIL.some(item=>item.id===av.animalDetail)) av.animalDetail='none';
  if(!AV_ANIMAL_COLLAR.some(item=>item.id===av.collar)) av.collar='none';
  if(!AV_ALIEN_MARK.some(item=>item.id===av.alienMark)) av.alienMark='none';
  if(!AV_ALIEN_CREST.some(item=>item.id===av.alienCrest)) av.alienCrest='none';
  if(!AV_ROBOT_ANTENNA.some(item=>item.id===av.robotAntenna)) av.robotAntenna='default';
  if(!AV_ROBOT_SIDE.some(item=>item.id===av.robotSide)) av.robotSide='none';
  if(!AV_ROBOT_STICKER.some(item=>item.id===av.robotSticker)) av.robotSticker='none';
  if(!AV_BROW_COLOR.some(item=>item.id===av.browColor)) av.browColor='hair';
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
  if(style==='long') return `<path d="M40,11 Q8,11 8,46 L7,75 Q14,85 27,78 L24,44 L56,44 L53,78 Q66,85 73,75 L72,46 Q72,11 40,11Z" fill="${hc}"/>`;
  if(style==='wavy') return `<path d="M40,11 Q8,11 9,42 Q2,52 9,61 Q2,71 10,80 Q19,85 27,76 L24,44 L56,44 L53,76 Q61,85 70,80 Q78,71 71,61 Q78,52 71,42 Q72,11 40,11Z" fill="${hc}"/>`;
  if(style==='curly') return `<circle cx="13" cy="35" r="11" fill="${hc}"/><circle cx="67" cy="35" r="11" fill="${hc}"/><circle cx="40" cy="13" r="15" fill="${hc}"/>`;
  if(style==='twin') return `<path d="M6,30 Q1,46 3,64 Q5,71 9,65 Q7,48 8,32 Z" fill="${hc}"/><path d="M74,30 Q79,46 77,64 Q75,71 71,65 Q73,48 72,32 Z" fill="${hc}"/>`;
  if(style==='ponytail') return `<path d="M54,17 Q72,11 78,27 Q83,42 74,60 Q70,67 64,61 Q72,47 69,34 Q66,23 54,17 Z" fill="${hc}"/>`;
  if(style==='afro') return `<circle cx="40" cy="27" r="29" fill="${hc}"/>`;
  if(style==='braids') return `<path d="M10,28 L18,38 L11,48 L18,58 L12,68 L18,77 L11,79" stroke="${hc}" fill="none" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M70,28 L62,38 L69,48 L62,58 L68,68 L62,77 L69,79" stroke="${hc}" fill="none" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`;
  if(style==='mullet') return `<path d="M10,22 Q-2,46 6,66 Q1,82 10,90 Q20,82 14,66 Q22,46 17,22 Z" fill="${hc}"/><path d="M70,22 Q82,46 74,66 Q79,82 70,90 Q60,82 66,66 Q58,46 63,22 Z" fill="${hc}"/>`;
  if(style==='emo') return `<path d="M12,24 Q4,42 10,58" stroke="${hc}" stroke-width="8" fill="none" stroke-linecap="round"/>`;
  if(style==='odango') return `<circle cx="12" cy="20" r="9" fill="${hc}"/><circle cx="68" cy="20" r="9" fill="${hc}"/><rect x="6" y="24" width="12" height="8" fill="${hc}"/><rect x="62" y="24" width="12" height="8" fill="${hc}"/>`;
  if(style==='hair_bob') return `<path d="M40,10 Q8,12 9,48 L8,68 Q16,72 24,66 L22,40 L58,40 L56,66 Q64,72 72,68 L71,48 Q72,12 40,10Z" fill="${hc}"/>`;
  if(style==='hair_long_bangs') return `<path d="M40,10 Q8,12 9,48 L5,84 Q16,90 26,82 L22,40 L58,40 L54,82 Q64,90 75,84 L71,48 Q72,12 40,10Z" fill="${hc}"/>`;
  if(style==='hair_high_pony') return `<path d="M44,13 Q60,-6 75,7 Q87,24 77,60 Q70,66 66,58 Q76,34 67,21 Q60,14 52,19Z" fill="${hc}"/>`;
  if(style==='cornrows') return '';
  if(style==='dreadlocks'){
    const locks='M17,22 Q3,34 5,62 M20,24 Q9,44 10,72 M25,28 Q16,52 17,78 M63,22 Q77,34 75,62 M60,24 Q71,44 70,72 M55,28 Q64,52 63,78';
    return `<g fill="none" stroke-linecap="round"><path d="${locks}" stroke="${hc}" stroke-width="7"/><path d="${locks}" stroke="${avShade(hc,35)}" stroke-width="7" stroke-linecap="butt" stroke-dasharray="1.2 5"/></g>`;
  }
  return '';
}
function avHairFront(style,hc){
  if(style==='bald') return '';
  const base=`<path d="M13,48 Q13,14 40,12 Q67,14 67,48 Q55,27 40,21 Q25,27 13,48 Z" fill="${hc}"/>`;
  if(style==='short') return base+`<polygon points="26,18 21,7 31,17" fill="${hc}"/><polygon points="40,16 36,5 44,5 40,16" fill="${hc}"/><polygon points="54,18 49,17 59,7" fill="${hc}"/>`;
  if(style==='long') return `<path d="M12,45 Q9,11 40,11 Q71,11 68,45 Q62,25 50,19 Q38,25 20,24 Q14,30 12,45Z" fill="${hc}"/>`;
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
  if(style==='wavy') return `<path d="M12,45 Q9,11 40,11 Q71,11 68,45 Q64,26 57,22 Q50,26 43,20 Q35,26 28,21 Q22,26 18,26 Q14,36 12,45Z" fill="${hc}"/>`;
  if(style==='afro') return `<circle cx="17" cy="33" r="11" fill="${hc}"/><circle cx="63" cy="33" r="11" fill="${hc}"/><circle cx="26" cy="16" r="11" fill="${hc}"/><circle cx="54" cy="16" r="11" fill="${hc}"/><circle cx="40" cy="9" r="12" fill="${hc}"/>`;
  if(style==='bun') return base+`<circle cx="40" cy="8" r="10" fill="${hc}"/><rect x="35" y="13" width="10" height="8" fill="${hc}"/>`;
  if(style==='braids') return base;
  if(style==='undercut'){
    const side=`<path d="M13,40 Q11,15 40,15 Q69,15 67,40 Q62,27 52,24 Q40,22 28,24 Q18,27 13,40Z" fill="${hc}" opacity="0.45"/>`;
    const top=`<path d="M20,22 Q22,5 48,6 Q68,8 62,23 Q50,15 38,17 Q28,18 20,22Z" fill="${hc}"/>`;
    return side+top;
  }
  if(style==='pixie') return base+`<path d="M50,16 Q66,18 62,34 Q58,28 50,26 Q44,22 50,16Z" fill="${hc}"/><polygon points="26,18 21,7 31,17" fill="${hc}"/>`;
  if(style==='emo') return base+`<path d="M16,18 Q10,40 22,52 Q30,46 27,34 Q34,30 32,18 Q24,14 16,18Z" fill="${hc}"/>`;
  if(style==='quiff'){
    const sides=`<path d="M13,40 Q11,13 40,13 Q69,13 67,40 Q63,27 54,24 Q40,21 26,24 Q17,27 13,40Z" fill="${hc}"/>`;
    const swoop=`<path d="M22,21 Q20,2 44,2 Q64,3 59,19 Q52,10 41,12 Q30,14 27,23Z" fill="${hc}"/><path d="M28,13 Q38,5 52,8" stroke="${avShade(hc,35)}" stroke-width="1.6" stroke-linecap="round" fill="none"/>`;
    return sides+swoop;
  }
  if(style==='mullet') return base+`<polygon points="26,18 21,7 31,17" fill="${hc}"/><polygon points="40,16 36,5 44,5 40,16" fill="${hc}"/><polygon points="54,18 49,17 59,7" fill="${hc}"/>`;
  if(style==='hair_bob') return base+`<path d="M18,32 Q19,15 40,14 Q61,15 62,32 Q51,25 40,26 Q29,25 18,32Z" fill="${hc}"/>`;
  if(style==='hair_curtain') return `<path d="M40,15 Q15,13 12,50 Q20,42 24,33 Q34,29 40,15Z M40,15 Q65,13 68,50 Q60,42 56,33 Q46,29 40,15Z" fill="${hc}"/>`;
  if(style==='hair_long_bangs') return `<path d="M12,45 Q9,11 40,11 Q71,11 68,45 Q64,30 60,26 Q40,22 20,26 Q16,30 12,45Z" fill="${hc}"/>`;
  if(style==='hair_flame') return base+`<path d="M17,28 Q10,12 22,4 Q21,13 28,14 Q27,2 40,-3 Q37,7 46,11 Q49,2 60,2 Q55,10 60,15 Q68,14 69,6 Q74,19 63,29 Q52,18 40,19 Q28,18 17,28Z" fill="${hc}"/>`;
  if(style==='hair_side_part') return `<path d="M12,42 Q9,11 40,11 Q71,11 68,42 Q64,27 56,23 Q42,25 30,18 Q22,23 17,28 Q14,34 12,42Z" fill="${hc}"/><path d="M30,18 Q31,14 36,12" stroke="${avShade(hc,45)}" stroke-width="1.8" stroke-linecap="round" fill="none"/>`;
  if(style==='hair_high_pony') return `<path d="M12,42 Q9,11 40,11 Q71,11 68,42 Q63,26 53,23 Q40,20 27,23 Q17,26 12,42Z" fill="${hc}"/><ellipse cx="55" cy="14" rx="4" ry="6" fill="#EC4899" transform="rotate(35 55 14)"/>`;
  if(style==='hair_side_braid'){
    const knot=(x,y,turn)=>`<ellipse cx="${x}" cy="${y}" rx="5.5" ry="7" fill="${hc}" stroke="${avShade(hc,35)}" stroke-width="1" transform="rotate(${turn} ${x} ${y})"/>`;
    return `<path d="M12,42 Q9,11 40,11 Q71,11 69,44 Q61,25 48,20 Q34,25 19,25 Q14,31 12,42Z" fill="${hc}"/>`+knot(68,43,-25)+knot(70,52,25)+knot(68,61,-25)+knot(69,70,25)+`<circle cx="68" cy="78" r="3.5" fill="#EC4899"/><path d="M66,80 L64,87 L72,86 L70,80Z" fill="${hc}"/>`;
  }
  if(style==='odango') return base;
  if(style==='cornrows') return base+`<path d="M24,20 Q40,11 56,20" stroke="${avShade(hc,-20)}" fill="none" stroke-width="1.4" stroke-linecap="round"/><path d="M20,24 Q40,14 60,24" stroke="${avShade(hc,-20)}" fill="none" stroke-width="1.4" stroke-linecap="round"/><path d="M18,28 Q40,18 62,28" stroke="${avShade(hc,-20)}" fill="none" stroke-width="1.4" stroke-linecap="round"/>`;
  if(style==='dreadlocks') return `<path d="M12,42 Q9,11 40,11 Q71,11 68,42 Q63,27 53,24 Q40,21 27,24 Q17,27 12,42Z" fill="${hc}"/><path d="M24,23 Q27,15 36,12 M34,22 Q36,15 41,12 M46,22 Q44,15 46,12 M56,23 Q53,15 52,13" stroke="${avShade(hc,35)}" stroke-width="1.5" stroke-linecap="round" fill="none"/>`;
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
function avAnimalNose(type){
  return {
    anose_button:`<circle cx="40" cy="52" r="4.5" fill="#27272A"/><circle cx="38.5" cy="50.5" r="1.3" fill="#fff"/>`,
    anose_heart:`<path d="M40,58 Q31,52 34,48 Q38,45 40,50 Q42,45 46,48 Q49,52 40,58Z" fill="#E11D48"/>`,
    anose_pink:`<ellipse cx="40" cy="52" rx="6" ry="4.5" fill="#F472B6" stroke="#BE185D" stroke-width="1"/>`,
    anose_triangle:`<path d="M33,49 H47 L40,57Z" fill="#7C2D12" stroke="#7C2D12" stroke-width="2" stroke-linejoin="round"/>`,
    anose_shiny:`<circle cx="40" cy="52" r="7" fill="#EF4444" opacity=".35"/><circle cx="40" cy="52" r="5" fill="#EF4444"/><circle cx="38" cy="50" r="1.6" fill="#FEE2E2"/>`,
  }[type];
}
function avAnimalDetail(type){
  return {
    adet_whiskers:`<path d="M28,54 L9,50 M28,58 L9,59 M52,54 L71,50 M52,58 L71,59" stroke="#52525B" stroke-width="1.4" stroke-linecap="round" fill="none"/>`,
    adet_blush:`<ellipse cx="22" cy="52" rx="6" ry="3.5" fill="#F43F5E" opacity=".55"/><ellipse cx="58" cy="52" rx="6" ry="3.5" fill="#F43F5E" opacity=".55"/>`,
    adet_fangs:`<path d="M33,60 L36,68 L39,61Z M41,61 L44,68 L47,60Z" fill="#fff" stroke="#52525B" stroke-width=".8"/>`,
    adet_buckteeth:`<path d="M35,61 H45 V69 H35Z M40,61 V69" fill="#fff" stroke="#52525B" stroke-width="1"/>`,
    adet_lashes:`<path d="M21,34 L15,29 M24,31 L21,25 M59,34 L65,29 M56,31 L59,25" stroke="#18181B" stroke-width="1.8" stroke-linecap="round" fill="none"/>`,
  }[type]||'';
}
function avAnimalCollar(type){
  const band=color=>`<path d="M18,66 Q40,82 62,66" stroke="${color}" stroke-width="6" stroke-linecap="round" fill="none"/>`;
  return {
    collar_red:band('#DC2626'),
    collar_bell:band('#2563EB')+`<circle cx="40" cy="78" r="6" fill="#FBBF24" stroke="#B45309" stroke-width="1.2"/><path d="M35,78 H45" stroke="#B45309" stroke-width="1.2"/>`,
    collar_scarf:`<path d="M18,65 Q40,77 62,65 L40,87Z" fill="#16A34A" stroke="#14532D" stroke-width="1.2" stroke-linejoin="round"/>`,
    collar_bow:`<path d="M40,75 L25,68 V83Z M40,75 L55,68 V83Z" fill="#EC4899" stroke="#9D174D" stroke-width="1.2" stroke-linejoin="round"/><circle cx="40" cy="75" r="4" fill="#F9A8D4"/>`,
    collar_medal:band('#7C3AED')+`<circle cx="40" cy="79" r="7" fill="#FBBF24" stroke="#B45309" stroke-width="1.2"/><text x="40" y="83" text-anchor="middle" font-size="10" fill="#78350F">★</text>`,
    collar_flower:band('#15803D')+`<g fill="#F9A8D4"><circle cx="40" cy="70" r="4"/><circle cx="46" cy="75" r="4"/><circle cx="44" cy="81" r="4"/><circle cx="36" cy="81" r="4"/><circle cx="34" cy="75" r="4"/></g><circle cx="40" cy="76" r="4" fill="#FACC15"/>`,
  }[type]||'';
}
function avAlienMark(type,dark,glow){
  return {
    amark_dots:`<g fill="${dark}" opacity=".7"><circle cx="32" cy="26" r="2.2"/><circle cx="40" cy="23" r="2.8"/><circle cx="48" cy="26" r="2.2"/></g>`,
    amark_stripes:`<path d="M30,23 H50 M33,28 H47 M18,51 L25,53 M62,51 L55,53" stroke="${dark}" stroke-width="2.4" stroke-linecap="round" opacity=".75" fill="none"/>`,
    amark_stars:`<g fill="#FDE047" stroke="#A16207" stroke-width=".5" text-anchor="middle"><text x="40" y="30" font-size="12">★</text><text x="22" y="58" font-size="9">★</text><text x="58" y="58" font-size="9">★</text></g>`,
    amark_thirdeye:`<ellipse cx="40" cy="25" rx="6.5" ry="5" fill="#fff" stroke="${dark}" stroke-width="1.2"/><circle cx="40" cy="25" r="3" fill="${dark}"/><circle cx="41" cy="24" r="1" fill="#fff"/>`,
    amark_swirl:`<path d="M40,25 a2,2 0 1,1 2,2 a4,4 0 1,1 -4,-5 a7,6 0 0,1 10,3" stroke="${dark}" stroke-width="1.8" stroke-linecap="round" fill="none"/>`,
  }[type]||'';
}
function avAlienCrest(type,skin,dark){
  return {
    crest_horns:`<path d="M17,32 L6,10 L31,19Z M63,32 L74,10 L49,19Z" fill="${dark}"/>`,
    crest_fins:`<path d="M20,34 L-1,26 L7,40 L0,52 L20,54Z M60,34 L81,26 L73,40 L80,52 L60,54Z" fill="${skin}" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round"/>`,
    crest_spikes:`<path d="M14,34 L9,12 L25,22 L26,1 L40,18 L54,1 L55,22 L71,12 L66,34Z" fill="${dark}"/>`,
    crest_frill:`<g fill="${dark}" opacity=".85"><circle cx="13" cy="30" r="9"/><circle cx="9" cy="46" r="9"/><circle cx="13" cy="62" r="9"/><circle cx="67" cy="30" r="9"/><circle cx="71" cy="46" r="9"/><circle cx="67" cy="62" r="9"/></g>`,
    crest_ring:`<ellipse cx="40" cy="52" rx="41" ry="11" fill="none" stroke="#FBBF24" stroke-width="3.5"/>`,
  }[type]||'';
}
function avRobotAntenna(type,dark,glow){
  const stem=`stroke="${dark}" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  return {
    rant_spring:`<path d="M40,16 L34,13 L46,10 L34,7 L46,4 L40,2" ${stem}/><circle cx="40" cy="-1" r="3.5" fill="${glow}"/>`,
    rant_dish:`<path d="M40,16 V4" ${stem}/><path d="M28,-4 Q40,14 52,-4Z" fill="${glow}" stroke="${dark}" stroke-width="1.8"/>`,
    rant_propeller:`<path d="M40,16 V1" ${stem}/><ellipse cx="29" cy="1" rx="11" ry="3.5" fill="${glow}" stroke="${dark}"/><ellipse cx="51" cy="1" rx="11" ry="3.5" fill="${glow}" stroke="${dark}"/><circle cx="40" cy="1" r="3" fill="${dark}"/>`,
    rant_bolt:`<path d="M43,-7 L33,6 H40 L36,16 L49,2 H42 L48,-7Z" fill="#FACC15" stroke="#A16207" stroke-width="1.2" stroke-linejoin="round"/>`,
    rant_twin:`<path d="M33,17 L25,1 M47,17 L55,1" ${stem}/><circle cx="25" cy="0" r="3.5" fill="${glow}"/><circle cx="55" cy="0" r="3.5" fill="${glow}"/>`,
  }[type]||`<path d="M40,13 L40,5" stroke="${dark}" stroke-width="2"/><circle cx="40" cy="4" r="3" fill="${glow}"/>`;
}
function avRobotSide(type,dark,glow){
  const gear=x=>`<circle cx="${x}" cy="44" r="9" fill="none" stroke="#94A3B8" stroke-width="4" stroke-dasharray="3.5 3.5"/><circle cx="${x}" cy="44" r="6" fill="#CBD5E1" stroke="${dark}"/>`;
  return {
    rside_bolts:`<g fill="#94A3B8" stroke="${dark}" stroke-width="1.5"><rect x="2" y="38" width="14" height="12" rx="2"/><rect x="64" y="38" width="14" height="12" rx="2"/></g>`,
    rside_headphones:`<path d="M7,44 Q5,6 40,7 Q75,6 73,44" stroke="#EF4444" stroke-width="4" fill="none"/><g fill="#EF4444" stroke="#7F1D1D" stroke-width="1.5"><rect x="-1" y="33" width="15" height="24" rx="7"/><rect x="66" y="33" width="15" height="24" rx="7"/></g>`,
    rside_lights:`<g fill="${glow}" stroke="${dark}" stroke-width="1.2"><circle cx="6" cy="32" r="4.5"/><circle cx="4" cy="45" r="4.5"/><circle cx="6" cy="58" r="4.5"/><circle cx="74" cy="32" r="4.5"/><circle cx="76" cy="45" r="4.5"/><circle cx="74" cy="58" r="4.5"/></g>`,
    rside_wings:`<path d="M20,36 L-3,20 L1,36 L-3,40 L3,48 L0,54 L20,56Z M60,36 L83,20 L79,36 L83,40 L77,48 L80,54 L60,56Z" fill="#E0F2FE" stroke="#0369A1" stroke-width="1.5" stroke-linejoin="round"/>`,
    rside_gears:gear(9)+gear(71),
    rside_arms:`<path d="M16,58 L5,66 V74 M64,58 L75,66 V74" stroke="${dark}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M0,82 Q-2,72 5,73 Q12,72 10,82 M70,82 Q68,72 75,73 Q82,72 80,82" stroke="${dark}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  }[type]||'';
}
function avRobotSticker(type){
  const base=(fill,inner)=>`<circle cx="58" cy="64" r="8.5" fill="${fill}" stroke="#fff" stroke-width="1.5"/>${inner}`;
  const text=(value,color)=>`<text x="58" y="68.5" text-anchor="middle" font-size="12" font-weight="bold" font-family="sans-serif" fill="${color}">${value}</text>`;
  return {
    sticker_star:base('#2563EB',text('★','#FDE047')),
    sticker_bolt:base('#FACC15','<path d="M60,57 L53,66 H58 L56,71 L63,62 H58Z" fill="#713F12"/>'),
    sticker_heart:base('#FCE7F3','<path d="M58,69 Q50,64 53,60 Q56,58 58,62 Q60,58 63,60 Q66,64 58,69Z" fill="#E11D48"/>'),
    sticker_number:base('#16A34A',text('1','#fff')),
    sticker_gear:base('#475569','<circle cx="58" cy="64" r="4" fill="none" stroke="#F1F5F9" stroke-width="3" stroke-dasharray="2 1.6"/>'),
  }[type]||'';
}
function buildAnimalSVG(cfg,size=80){
  const av=Object.assign({},AV_DEFAULT,cfg||{});
  const species=AV_ANIMAL_SPECIES.find(x=>x.id===av.animal)?.id||'dog';
  const eyeHex=AV_EYE_COLOR.find(x=>x.id===av.eyeColor)?.hex||'#6B3A2A';
  const palettes={dog:['#C58B5A','#8B5E3C','#F3D0A2'],cat:['#F59E0B','#B45309','#FDE68A'],fox:['#F97316','#C2410C','#FFF7ED'],rabbit:['#E5E7EB','#9CA3AF','#FBCFE8'],bear:['#8B5E3C','#5B3A29','#D6A77A'],panda:['#F3F4F6','#111827','#FFFFFF'],koala:['#A8B0BC','#5B6472','#E5E7EB'],frog:['#6FCF5B','#2F7D32','#C8F0A8'],penguin:['#334155','#0F172A','#F8FAFC'],unicorn:['#F5F0FF','#8B5CF6','#FCE7F3']};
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
    koala:`<circle cx="13" cy="28" r="17" fill="${fur}" stroke="${dark}" stroke-width="1.5"/><circle cx="67" cy="28" r="17" fill="${fur}" stroke="${dark}" stroke-width="1.5"/><circle cx="13" cy="28" r="9" fill="${muzzle}"/><circle cx="67" cy="28" r="9" fill="${muzzle}"/>`,
    frog:`<circle cx="24" cy="19" r="13" fill="${fur}" stroke="${dark}" stroke-width="1.5"/><circle cx="56" cy="19" r="13" fill="${fur}" stroke="${dark}" stroke-width="1.5"/>`,
    penguin:`<path d="M17,44 Q0,56 7,70 Q15,66 22,58Z M63,44 Q80,56 73,70 Q65,66 58,58Z" fill="${dark}"/>`,
    unicorn:`<path d="M17,31 L15,10 L31,21Z M63,31 L65,10 L49,21Z" fill="${fur}" stroke="${dark}" stroke-width="2"/><path d="M34,17 L40,-6 L46,17Z" fill="#FBBF24" stroke="#B45309" stroke-width="1"/><circle cx="68" cy="35" r="9" fill="#F472B6"/><circle cx="71" cy="49" r="8" fill="#A78BFA"/><circle cx="68" cy="61" r="7" fill="#60A5FA"/>`,
  }[species];
  const cheek=species==='panda'?`<ellipse cx="40" cy="55" rx="22" ry="16" fill="${muzzle}"/>`:`<ellipse cx="40" cy="54" rx="22" ry="17" fill="${muzzle}"/>`;
  const noses={
    koala:`<ellipse cx="40" cy="50" rx="7" ry="9" fill="#27272A"/>`,
    frog:`<circle cx="36" cy="50" r="1.6" fill="${dark}"/><circle cx="44" cy="50" r="1.6" fill="${dark}"/>`,
    penguin:`<path d="M33,50 Q40,46 47,50 L40,57Z" fill="#F59E0B" stroke="#B45309" stroke-width="1"/>`,
  };
  const nose=avAnimalNose(av.animalNose)||noses[species]||`<path d="M35,51 Q40,47 45,51 Q44,57 40,58 Q36,57 35,51Z" fill="#27272A"/>`;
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
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -8 88 96" preserveAspectRatio="xMidYMid meet" width="${size}" height="${size}">${backAccessory}${ears}<circle cx="40" cy="43" r="29" fill="${fur}" stroke="${dark}" stroke-width="1.5"/><g data-fur-pattern="${av.furPattern}">${furPattern}</g>${pandaMarks}${eyes}${cheek}${nose}${mouth}${avAnimalDetail(av.animalDetail)}${avAnimalCollar(av.collar)}${frontAccessory}</svg>`;
}
function buildExtraterrestrialSVG(cfg,size=80){
  const av=Object.assign({},AV_DEFAULT,cfg||{});
  const palettes={greeny:['#86EFAC','#166534','#BBF7D0'],bluey:['#67E8F9','#155E75','#CFFAFE'],purply:['#C4B5FD','#5B21B6','#EDE9FE'],crystal:['#BFDBFE','#2563EB','#DBEAFE'],slime:['#BEF264','#3F6212','#ECFCCB'],cosmic:['#F0ABFC','#86198F','#FAE8FF'],sunny:['#FDE047','#A16207','#FEF9C3'],nebula:['#FDA4AF','#9D174D','#FCE7F3'],lava:['#FB7185','#9F1239','#FED7AA'],ice:['#A5F3FC','#0E7490','#ECFEFF'],jelly:['#F9A8D4','#9D174D','#FCE7F3'],mushroom:['#FCA5A5','#991B1B','#FFF1F2'],moon:['#E2E8F0','#475569','#F8FAFC'],heart:['#FB7FA8','#9F1239','#FFE4EC']};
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
  Object.assign(headShapes,{
    jelly:`<path d="M12,46 Q12,13 40,13 Q68,13 68,46 L68,62 Q63,80 58,66 Q53,82 47,68 Q40,84 33,68 Q27,82 22,66 Q17,80 12,62Z" fill="${skin}" stroke="${dark}" stroke-width="1.5"/>`,
    mushroom:`<path d="M19,36 H61 V65 Q61,76 40,76 Q19,76 19,65Z" fill="${skin}" stroke="${dark}" stroke-width="1.5"/><path d="M5,37 Q8,10 40,10 Q72,10 75,37 Q40,28 5,37Z" fill="${dark}"/><circle cx="21" cy="24" r="4" fill="${glow}"/><circle cx="58" cy="23" r="5" fill="${glow}"/>`,
    moon:`<circle cx="40" cy="45" r="29" fill="${skin}" stroke="${dark}" stroke-width="1.5"/><circle cx="23" cy="26" r="5" fill="${dark}" opacity=".25"/><circle cx="60" cy="59" r="4" fill="${dark}" opacity=".25"/><circle cx="20" cy="57" r="3" fill="${dark}" opacity=".25"/>`,
    heart:`<path d="M40,78 Q9,57 9,35 Q9,15 25,15 Q36,15 40,25 Q44,15 55,15 Q71,15 71,35 Q71,57 40,78Z" fill="${skin}" stroke="${dark}" stroke-width="1.5"/>`,
  });
  const head=headShapes[av.extraterrestrial]||headShapes.greeny;
  const eyes=avCreatureEyes(av.eyeType,eyeHex,'extraterrestrial');
  const mouth=avCreatureMouth(av.mouth,'extraterrestrial',dark);
  const accessory=avCreatureAccessory(av.accessory,'extraterrestrial',glow);
  const backAccessory=avatarAccessoryIsBack(av.accessory)?accessory:'';
  const frontAccessory=avatarAccessoryIsBack(av.accessory)?'':accessory;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -8 88 96" preserveAspectRatio="xMidYMid meet" width="${size}" height="${size}">${backAccessory}${avAlienCrest(av.alienCrest,skin,dark)}${antenna}${head}${avAlienMark(av.alienMark,dark,glow)}${eyes}${mouth}${frontAccessory}<circle cx="40" cy="20" r="3" fill="${faceHighlight}" opacity=".7"/></svg>`;
}
function buildRobotSVG(cfg,size=80){
  const av=Object.assign({},AV_DEFAULT,cfg||{});
  const palettes={android:['#CBD5E1','#475569','#22D3EE'],droid:['#D1D5DB','#374151','#FBBF24'],mecha:['#93C5FD','#1D4ED8','#F87171'],retro:['#FDE68A','#92400E','#F97316'],cyber:['#C4B5FD','#6D28D9','#22D3EE'],sentinel:['#A7F3D0','#047857','#FDE047'],stealth:['#64748B','#0F172A','#94A3B8'],quantum:['#DDD6FE','#7C3AED','#F0ABFC'],worker:['#FDBA74','#9A3412','#FACC15'],hologram:['#A5F3FC','#155E75','#FFFFFF'],tv:['#FCA5A5','#7F1D1D','#4ADE80'],bulb:['#FEF08A','#854D0E','#38BDF8'],rocket:['#E2E8F0','#B91C1C','#FB923C'],catbot:['#F9A8D4','#831843','#67E8F9']};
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
  Object.assign(robotHeads,{
    tv:`<path d="M26,18 L16,2 M54,18 L64,2" stroke="${dark}" stroke-width="2.5" stroke-linecap="round"/><rect x="8" y="18" width="64" height="54" rx="9" fill="${metal}" stroke="${dark}" stroke-width="2.5"/><circle cx="66" cy="62" r="2.5" fill="${dark}"/>`,
    bulb:`<path d="M27,64 Q11,50 11,36 Q13,12 40,12 Q67,12 69,36 Q69,50 53,64Z" fill="${metal}" stroke="${dark}" stroke-width="2"/><rect x="27" y="63" width="26" height="14" rx="4" fill="#94A3B8" stroke="${dark}" stroke-width="2"/><path d="M28,70 H52" stroke="${dark}" stroke-width="2"/>`,
    rocket:`<path d="M16,48 L3,76 L22,67Z M64,48 L77,76 L58,67Z" fill="${dark}"/><path d="M40,6 Q66,24 66,50 V70 H14 V50 Q14,24 40,6Z" fill="${metal}" stroke="${dark}" stroke-width="2"/>`,
    catbot:`<path d="M14,34 L12,7 L34,20Z M66,34 L68,7 L46,20Z" fill="${metal}" stroke="${dark}" stroke-width="2"/><rect x="11" y="18" width="58" height="52" rx="20" fill="${metal}" stroke="${dark}" stroke-width="2"/><path d="M3,56 L19,59 M3,66 L19,63 M77,56 L61,59 M77,66 L61,63" stroke="${dark}" stroke-width="1.8" stroke-linecap="round"/>`,
  });
  const eyes=avCreatureEyes(av.eyeType,eyeHex,'robot');
  const screen=`<rect x="20" y="31" width="40" height="27" rx="6" fill="${avShade(glow,-105)}" stroke="${glow}" stroke-width="1.5" opacity=".96"/>`;
  const mouth=avCreatureMouth(av.mouth,'robot',dark);
  const accessory=avCreatureAccessory(av.accessory,'robot',glow);
  const backAccessory=avatarAccessoryIsBack(av.accessory)?accessory:'';
  const frontAccessory=avatarAccessoryIsBack(av.accessory)?'':accessory;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -8 88 96" preserveAspectRatio="xMidYMid meet" width="${size}" height="${size}">${backAccessory}${avRobotAntenna(av.robotAntenna,dark,glow)}${avRobotSide(av.robotSide,dark,glow)}${robotHeads[av.robot]||robotHeads.android}${screen}${details}${eyes}${mouth}${avRobotSticker(av.robotSticker)}${frontAccessory}<circle cx="22" cy="61" r="3" fill="${glow}"/></svg>`;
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
  const headShapes={oval:`<ellipse cx="40" cy="46" rx="27" ry="30" fill="${skinHex}"/>`,head_round:`<ellipse cx="40" cy="46" rx="29" ry="29" fill="${skinHex}"/>`,head_long:`<ellipse cx="40" cy="46" rx="25" ry="33" fill="${skinHex}"/>`};
  p.push(headShapes[av.headShape]||headShapes.oval);
  p.push(avEars(av.ears,skinHex,skinD));
  p.push(avHumanBrows(av.brows,AV_BROW_COLOR.find(x=>x.id===av.browColor)?.hex||hairHex));
  p.push(avEyes(av.eyeType,eyeHex,skinHex));
  p.push(avNose(av.nose,skinD));
  p.push(avMouth(av.mouth,skinHex));
  p.push(avHairFront(av.hairStyle,hairHex));
  if(!avatarAccessoryIsBack(av.accessory)) p.push(avAccessory(av.accessory));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 88 96" preserveAspectRatio="xMidYMid meet" width="${size}" height="${size}">${p.join('')}</svg>`;
}
root.MATH_ATTACK_AVATAR_RENDERER=Object.freeze({buildAvatarSVG,normalizeAvatarConfig,catalogs:Object.freeze({AV_BROW_COLOR,AV_ANIMAL_NOSE,AV_ANIMAL_DETAIL,AV_ANIMAL_COLLAR,AV_ALIEN_MARK,AV_ALIEN_CREST,AV_ROBOT_ANTENNA,AV_ROBOT_SIDE,AV_ROBOT_STICKER})});
})(typeof globalThis!=='undefined'?globalThis:this);
