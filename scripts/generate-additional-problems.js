'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const bankPath = path.join(root, 'data', 'problemas.json');
const read = (op, level, entries) => entries.map(([a, b, problem, keywords, distractors]) => ({ op, level, a, b, problem, keywords, distractors }));

const additions = [
  ...read('+', 2, [
    [18, 23, 'Marina tenía {a} estampas y consiguió {b} más para su álbum. ¿Cuántas estampas tiene ahora?', ['consiguió', 'más'], ['álbum', 'Marina']],
    [26, 31, 'En la biblioteca acomodaron {a} novelas y {b} cuentos nuevos. ¿Cuántos libros acomodaron en total?', ['acomodaron', 'en total'], ['biblioteca', 'cuentos']],
    [34, 25, 'Un equipo anotó {a} puntos en la primera ronda y {b} en la segunda. ¿Cuántos puntos anotó en total?', ['anotó', 'en total'], ['equipo', 'ronda']],
    [42, 16, 'La granja recogió {a} huevos por la mañana y {b} por la tarde. ¿Cuántos huevos recogió durante el día?', ['recogió', 'durante el día'], ['granja', 'mañana']],
    [27, 38, 'En una caja guardaron {a} crayones rojos y {b} azules. ¿Cuántos crayones guardaron entre todos?', ['guardaron', 'entre todos'], ['caja', 'rojos']],
    [15, 47, 'Sofía leyó {a} páginas el lunes y {b} el martes. ¿Cuántas páginas leyó en esos dos días?', ['leyó', 'esos dos días'], ['Sofía', 'lunes']],
    [36, 28, 'El autobús llevaba {a} pasajeros y subieron {b} en la siguiente parada. ¿Cuántos pasajeros lleva ahora?', ['subieron', 'ahora'], ['autobús', 'parada']],
    [24, 59, 'Para una colecta, un grupo reunió {a} latas y otro reunió {b}. ¿Cuántas latas reunieron juntos?', ['reunió', 'juntos'], ['colecta', 'grupo']],
    [43, 29, 'La tienda vendió {a} panes por la mañana y {b} por la tarde. ¿Cuántos panes vendió en total?', ['vendió', 'en total'], ['tienda', 'mañana']],
    [32, 56, 'Un jardín tiene {a} flores amarillas y {b} moradas. ¿Cuántas flores hay entre todas?', ['tiene', 'entre todas'], ['jardín', 'moradas']],
  ]).map(item => ({ ...item, a: item.a, b: item.b })),
  ...read('+', 3, [
    [245, 318, 'El museo recibió {a} visitantes el sábado y {b} el domingo. ¿Cuántas personas lo visitaron durante el fin de semana?', ['recibió', 'durante el fin de semana'], ['museo', 'sábado']],
    [426, 257, 'Una imprenta produjo {a} cuadernos por la mañana y {b} por la tarde. ¿Cuántos cuadernos produjo ese día?', ['produjo', 'ese día'], ['imprenta', 'mañana']],
    [183, 609, 'En una campaña juntaron {a} tapitas en una escuela y {b} en otra. ¿Cuántas tapitas reunieron en total?', ['juntaron', 'en total'], ['campaña', 'escuela']],
    [372, 416, 'Un tren recorrió {a} kilómetros en una etapa y {b} en la siguiente. ¿Cuántos kilómetros recorrió en ambas etapas?', ['recorrió', 'en ambas etapas'], ['tren', 'etapa']],
    [528, 341, 'La cooperativa empacó {a} naranjas y después empacó {b} más. ¿Cuántas naranjas empacó en total?', ['empacó', 'más'], ['cooperativa', 'naranjas']],
    [267, 524, 'Un estadio vendió {a} boletos en la tarde y {b} en la noche. ¿Cuántos boletos vendió en esas funciones?', ['vendió', 'en esas funciones'], ['estadio', 'noche']],
    [615, 273, 'La escuela tenía {a} libros en un edificio y {b} en otro. ¿Cuántos libros tenía entre los dos edificios?', ['tenía', 'entre los dos'], ['escuela', 'edificio']],
    [439, 356, 'Un vivero plantó {a} árboles en primavera y {b} en verano. ¿Cuántos árboles plantó durante esas estaciones?', ['plantó', 'durante esas estaciones'], ['vivero', 'verano']],
    [194, 738, 'El equipo azul obtuvo {a} puntos y el equipo verde obtuvo {b}. ¿Cuántos puntos sumaron entre ambos?', ['obtuvo', 'entre ambos'], ['azul', 'verde']],
    [583, 296, 'Una fábrica armó {a} juguetes el lunes y {b} el martes. ¿Cuántos juguetes armó en esos dos días?', ['armó', 'esos dos días'], ['fábrica', 'lunes']],
  ]),
  ...read('+', 4, [
    [1248, 2356, 'Una editorial imprimió {a} libros de cuentos y {b} de ciencias. ¿Cuántos libros imprimió en total?', ['imprimió', 'en total'], ['editorial', 'cuentos']],
    [3187, 2465, 'La ciudad plantó {a} árboles en el norte y {b} en el sur. ¿Cuántos árboles plantó en ambas zonas?', ['plantó', 'en ambas zonas'], ['ciudad', 'norte']],
    [4526, 3172, 'Un centro de acopio reunió {a} kilos de papel y {b} kilos de cartón. ¿Cuántos kilos reunió entre los dos materiales?', ['reunió', 'entre los dos materiales'], ['acopio', 'papel']],
    [2639, 4258, 'En dos funciones asistieron {a} personas a la primera y {b} a la segunda. ¿Cuántas personas asistieron en total?', ['asistieron', 'en total'], ['funciones', 'primera']],
    [3754, 2138, 'Una fábrica armó {a} bicicletas en junio y {b} en julio. ¿Cuántas bicicletas armó durante esos meses?', ['armó', 'durante esos meses'], ['fábrica', 'junio']],
    [1467, 5821, 'El almacén recibió {a} cajas por la mañana y {b} por la tarde. ¿Cuántas cajas recibió ese día?', ['recibió', 'ese día'], ['almacén', 'mañana']],
    [5342, 2647, 'Una biblioteca tiene {a} libros infantiles y {b} juveniles. ¿Cuántos libros tiene entre esas dos secciones?', ['tiene', 'entre esas dos secciones'], ['biblioteca', 'infantiles']],
    [2916, 4385, 'Durante una colecta, un barrio juntó {a} envases y otro {b}. ¿Cuántos envases reunieron juntos?', ['juntó', 'juntos'], ['barrio', 'colecta']],
    [4173, 3524, 'Un taller reparó {a} aparatos en una semana y {b} en la siguiente. ¿Cuántos aparatos reparó en total?', ['reparó', 'en total'], ['taller', 'semana']],
    [3286, 4692, 'La granja cosechó {a} manzanas rojas y {b} verdes. ¿Cuántas manzanas cosechó entre todas?', ['cosechó', 'entre todas'], ['granja', 'rojas']],
  ]),
  ...read('+', 5, [
    [3847, 5276, 'Un distribuidor entregó {a} paquetes el lunes y {b} el martes. ¿Cuántos paquetes entregó en esos dos días?', ['entregó', 'esos dos días'], ['distribuidor', 'lunes']],
    [2678, 5943, 'Un refugio recibió {a} latas de alimento para perros y {b} para gatos. ¿Cuántas latas recibió en total?', ['recibió', 'en total'], ['refugio', 'perros']],
    [4386, 3567, 'Una imprenta produjo {a} volantes por la mañana y {b} por la tarde. ¿Cuántos volantes produjo durante el día?', ['produjo', 'durante el día'], ['imprenta', 'mañana']],
    [5194, 2789, 'En una feria se vendieron {a} boletos el viernes y {b} el sábado. ¿Cuántos boletos se vendieron en total?', ['se vendieron', 'en total'], ['feria', 'viernes']],
    [3468, 4875, 'La escuela reunió {a} pesos en una actividad y {b} en otra. ¿Cuánto dinero reunió entre ambas?', ['reunió', 'entre ambas'], ['escuela', 'actividad']],
    [6257, 2386, 'Un vivero envió {a} plantas a una comunidad y {b} a otra. ¿Cuántas plantas envió en total?', ['envió', 'en total'], ['vivero', 'comunidad']],
    [4759, 3864, 'El museo recibió {a} visitantes durante el día y {b} durante la noche especial. ¿Cuántos visitantes recibió en total?', ['recibió', 'en total'], ['museo', 'noche']],
    [2987, 6435, 'Una granja empacó {a} huevos en cajas pequeñas y {b} en cajas grandes. ¿Cuántos huevos empacó entre todas las cajas?', ['empacó', 'entre todas las cajas'], ['granja', 'pequeñas']],
    [5576, 3298, 'Dos equipos juntaron {a} puntos y {b} puntos en el torneo. ¿Cuántos puntos obtuvieron entre los dos?', ['juntaron', 'entre los dos'], ['equipos', 'torneo']],
    [1869, 7248, 'Una campaña recolectó {a} botellas en una colonia y {b} en otra. ¿Cuántas botellas recolectó en total?', ['recolectó', 'en total'], ['campaña', 'colonia']],
  ]),

  ...read('−', 2, [
    [84, 27, 'Rosa tenía {a} cuentas para hacer pulseras y usó {b}. ¿Cuántas cuentas le quedaron?', ['usó', 'quedaron'], ['Rosa', 'pulseras']],
    [73, 36, 'Una tienda tenía {a} cuadernos y vendió {b}. ¿Cuántos cuadernos quedan?', ['vendió', 'quedan'], ['tienda', 'cuadernos']],
    [92, 48, 'En el salón había {a} hojas y se repartieron {b}. ¿Cuántas hojas quedaron?', ['repartieron', 'quedaron'], ['salón', 'hojas']],
    [65, 29, 'Mateo ahorró {a} pesos y gastó {b} en una libreta. ¿Cuánto dinero le sobró?', ['gastó', 'sobró'], ['Mateo', 'libreta']],
    [87, 35, 'Una caja guardaba {a} canicas; sacaron {b} para jugar. ¿Cuántas canicas siguen en la caja?', ['sacaron', 'siguen'], ['caja', 'jugar']],
    [76, 42, 'El autobús llevaba {a} pasajeros y bajaron {b} en una parada. ¿Cuántos pasajeros continúan en el autobús?', ['bajaron', 'continúan'], ['autobús', 'parada']],
    [59, 23, 'Nora tenía {a} estampas repetidas y regaló {b}. ¿Cuántas estampas conserva?', ['regaló', 'conserva'], ['Nora', 'repetidas']],
    [98, 54, 'En una canasta había {a} naranjas y se vendieron {b}. ¿Cuántas naranjas quedaron?', ['se vendieron', 'quedaron'], ['canasta', 'naranjas']],
    [71, 28, 'El equipo consiguió {a} puntos y perdió {b} por una penalización. ¿Con cuántos puntos terminó?', ['perdió', 'terminó'], ['equipo', 'penalización']],
    [64, 17, 'Había {a} globos en la fiesta y {b} se reventaron. ¿Cuántos globos siguen inflados?', ['se reventaron', 'siguen inflados'], ['fiesta', 'globos']],
  ]),
  ...read('−', 3, [
    [824, 367, 'La biblioteca tenía {a} revistas y prestó {b}. ¿Cuántas revistas permanecen en la biblioteca?', ['prestó', 'permanecen'], ['biblioteca', 'revistas']],
    [956, 428, 'Una fábrica produjo {a} piezas y {b} salieron defectuosas. ¿Cuántas piezas quedaron en buen estado?', ['salieron defectuosas', 'quedaron'], ['fábrica', 'piezas']],
    [713, 286, 'El tren llevaba {a} pasajeros; {b} bajaron en la estación. ¿Cuántos pasajeros siguieron el viaje?', ['bajaron', 'siguieron'], ['tren', 'estación']],
    [642, 359, 'En una colecta reunieron {a} juguetes y entregaron {b} a un albergue. ¿Cuántos juguetes faltan por entregar?', ['entregaron', 'faltan'], ['colecta', 'albergue']],
    [875, 496, 'Una tienda recibió {a} botellas y vendió {b}. ¿Cuántas botellas conserva?', ['vendió', 'conserva'], ['tienda', 'botellas']],
    [931, 574, 'El equipo tenía {a} puntos y perdió {b} por una sanción. ¿Cuántos puntos le quedaron?', ['perdió', 'quedaron'], ['equipo', 'sanción']],
    [768, 325, 'El museo guardaba {a} fotografías y trasladó {b} a otra sala. ¿Cuántas fotografías siguen en esa sala?', ['trasladó', 'siguen'], ['museo', 'fotografías']],
    [589, 247, 'Una granja cosechó {a} calabazas y vendió {b}. ¿Cuántas calabazas le sobraron?', ['vendió', 'sobraron'], ['granja', 'cosechó']],
    [694, 378, 'La escuela imprimió {a} credenciales y ya repartió {b}. ¿Cuántas credenciales quedan por repartir?', ['repartió', 'quedan'], ['escuela', 'credenciales']],
    [817, 459, 'Un camión transportaba {a} cajas y descargó {b} en la primera parada. ¿Cuántas cajas lleva todavía?', ['descargó', 'todavía'], ['camión', 'parada']],
  ]),
  ...read('−', 4, [
    [4826, 1739, 'El almacén tenía {a} paquetes y envió {b} a las sucursales. ¿Cuántos paquetes conserva?', ['envió', 'conserva'], ['almacén', 'sucursales']],
    [7354, 2867, 'Una editorial imprimió {a} libros y distribuyó {b}. ¿Cuántos libros quedan por distribuir?', ['distribuyó', 'quedan'], ['editorial', 'libros']],
    [6912, 3485, 'La ciudad tenía {a} árboles registrados y retiró {b} enfermos. ¿Cuántos árboles permanecen?', ['retiró', 'permanecen'], ['ciudad', 'enfermos']],
    [8563, 4278, 'Un centro reunió {a} kilos de alimento y entregó {b}. ¿Cuántos kilos le quedan?', ['entregó', 'quedan'], ['centro', 'alimento']],
    [5241, 1968, 'La fábrica armó {a} aparatos y vendió {b}. ¿Cuántos aparatos siguen disponibles?', ['vendió', 'siguen disponibles'], ['fábrica', 'aparatos']],
    [9735, 5869, 'Una biblioteca registró {a} libros y dio de baja {b} por estar dañados. ¿Cuántos libros conserva?', ['dio de baja', 'conserva'], ['biblioteca', 'dañados']],
    [6428, 2754, 'En un torneo se anotaron {a} puntos y el árbitro anuló {b}. ¿Cuántos puntos quedaron válidos?', ['anuló', 'quedaron válidos'], ['torneo', 'árbitro']],
    [8156, 3978, 'Un vivero cultivó {a} plantas y entregó {b} a una comunidad. ¿Cuántas plantas le restan?', ['entregó', 'restan'], ['vivero', 'comunidad']],
    [7604, 2859, 'El museo recibió {a} boletos y ya verificó {b}. ¿Cuántos boletos faltan por verificar?', ['verificó', 'faltan'], ['museo', 'boletos']],
    [9042, 4687, 'Una campaña reunió {a} envases y recicló {b}. ¿Cuántos envases están pendientes de reciclar?', ['recicló', 'pendientes'], ['campaña', 'envases']],
  ]),
  ...read('−', 5, [
    [8004, 3768, 'El depósito guardaba {a} litros de agua y se usaron {b}. ¿Cuántos litros quedaron?', ['se usaron', 'quedaron'], ['depósito', 'agua']],
    [7000, 2846, 'Una imprenta tenía {a} hojas y utilizó {b} para un pedido. ¿Cuántas hojas le sobraron?', ['utilizó', 'sobraron'], ['imprenta', 'pedido']],
    [6403, 2789, 'El almacén registró {a} piezas y envió {b} a una tienda. ¿Cuántas piezas permanecen en el almacén?', ['envió', 'permanecen'], ['almacén', 'tienda']],
    [9021, 4857, 'Un estadio tenía {a} asientos disponibles y ocupó {b}. ¿Cuántos asientos siguen libres?', ['ocupó', 'siguen libres'], ['estadio', 'asientos']],
    [5006, 1789, 'Una granja almacenó {a} kilos de maíz y vendió {b}. ¿Cuántos kilos conserva?', ['vendió', 'conserva'], ['granja', 'maíz']],
    [7310, 2968, 'La escuela recibió {a} libros y distribuyó {b} entre sus grupos. ¿Cuántos libros le quedan?', ['distribuyó', 'quedan'], ['escuela', 'grupos']],
    [8602, 3975, 'Un taller tenía {a} tornillos y usó {b} en una reparación. ¿Cuántos tornillos restan?', ['usó', 'restan'], ['taller', 'reparación']],
    [6105, 2847, 'La ciudad apartó {a} pesos para una obra y ya gastó {b}. ¿Cuánto dinero queda?', ['gastó', 'queda'], ['ciudad', 'obra']],
    [9500, 4768, 'Una cooperativa reunió {a} envases y entregó {b} al reciclaje. ¿Cuántos envases conserva todavía?', ['entregó', 'todavía'], ['cooperativa', 'reciclaje']],
    [8040, 3657, 'El museo tenía {a} visitantes registrados y {b} ya salieron. ¿Cuántos visitantes continúan dentro?', ['salieron', 'continúan'], ['museo', 'registrados']],
  ]),

  ...read('×', 2, [
    [12, 4, 'Cada caja contiene {b} marcadores. Si hay {a} cajas, ¿cuántos marcadores hay en total?', ['cada'], ['caja', 'marcadores', 'total']],
    [15, 3, 'Cada mesa necesita {b} sillas. Para {a} mesas, ¿cuántas sillas se necesitan?', ['cada'], ['mesa', 'sillas', 'necesitan']],
    [18, 5, 'Cada paquete trae {b} tarjetas. Una tienda recibió {a} paquetes. ¿Cuántas tarjetas recibió?', ['cada'], ['paquete', 'tienda', 'tarjetas']],
    [21, 2, 'Cada estudiante recibió {b} hojas y hay {a} estudiantes. ¿Cuántas hojas se repartieron?', ['cada'], ['estudiante', 'hojas', 'repartieron']],
    [14, 6, 'Cada charola lleva {b} vasos. Si prepararon {a} charolas, ¿cuántos vasos usaron?', ['cada'], ['charola', 'vasos', 'usaron']],
    [23, 4, 'Cada equipo tiene {b} jugadores. Si se formaron {a} equipos, ¿cuántos jugadores hay?', ['cada'], ['equipo', 'jugadores', 'formaron']],
    [16, 7, 'Cada bolsa contiene {b} limones. Para {a} bolsas, ¿cuántos limones se necesitan?', ['cada'], ['bolsa', 'limones', 'necesitan']],
    [25, 3, 'Cada salón tiene {b} ventanas y hay {a} salones iguales. ¿Cuántas ventanas hay?', ['cada'], ['salón', 'ventanas', 'iguales']],
    [32, 2, 'Cada bicicleta tiene {b} ruedas. En {a} bicicletas, ¿cuántas ruedas hay?', ['cada'], ['bicicleta', 'ruedas', 'hay']],
    [27, 3, 'Cada estuche guarda {b} lápices. Si llenaron {a} estuches, ¿cuántos lápices guardaron?', ['cada'], ['estuche', 'lápices', 'llenaron']],
  ]),
  ...read('×', 3, [
    [124, 6, 'Cada lote contiene {b} piezas. La fábrica preparó {a} lotes. ¿Cuántas piezas preparó?', ['cada'], ['lote', 'fábrica', 'preparó']],
    [213, 4, 'Cada biblioteca recibió {b} libros por caja y llegaron {a} cajas. ¿Cuántos libros llegaron?', ['cada'], ['biblioteca', 'caja', 'llegaron']],
    [305, 3, 'Cada autobús tiene {b} asientos. Si hay {a} autobuses iguales, ¿cuántos asientos hay?', ['cada'], ['autobús', 'asientos', 'iguales']],
    [142, 5, 'Cada escuela plantará {b} árboles y participan {a} escuelas. ¿Cuántos árboles plantarán?', ['cada'], ['escuela', 'árboles', 'participan']],
    [236, 4, 'Cada paquete pesa {b} gramos. ¿Cuántos gramos pesan {a} paquetes iguales?', ['cada'], ['paquete', 'gramos', 'pesan']],
    [418, 2, 'Cada tren transporta {b} pasajeros por vagón y se cuentan {a} vagones. ¿Cuántos pasajeros caben?', ['cada'], ['tren', 'vagón', 'cuentan']],
    [157, 6, 'Cada caja guarda {b} focos. Un almacén tiene {a} cajas. ¿Cuántos focos guarda?', ['cada'], ['caja', 'almacén', 'guarda']],
    [321, 3, 'Cada estudiante juntó {b} puntos y participaron {a} estudiantes. ¿Cuántos puntos reunieron?', ['cada'], ['estudiante', 'puntos', 'participaron']],
    [204, 4, 'Cada fila tiene {b} sillas y el auditorio cuenta con {a} filas. ¿Cuántas sillas hay?', ['cada'], ['fila', 'auditorio', 'cuenta']],
    [512, 2, 'Cada día se imprimen {b} boletos durante {a} días. ¿Cuántos boletos se imprimen?', ['cada'], ['día', 'boletos', 'imprimen']],
  ]),
  ...read('×', 4, [
    [1234, 2, 'Cada biblioteca recibe {b} ejemplares de una colección. Si participan {a} bibliotecas, ¿cuántos ejemplares se entregan?', ['cada'], ['biblioteca', 'colección', 'participan']],
    [2105, 3, 'Cada caja guarda {b} piezas. El almacén tiene {a} cajas. ¿Cuántas piezas guarda?', ['cada'], ['caja', 'almacén', 'tiene']],
    [1342, 4, 'Cada recorrido mide {b} kilómetros y un ciclista completa {a} recorridos. ¿Cuántos kilómetros recorre?', ['cada'], ['recorrido', 'ciclista', 'completa']],
    [2406, 3, 'Cada escuela recibe {b} paquetes de hojas y hay {a} escuelas. ¿Cuántos paquetes se entregan?', ['cada'], ['escuela', 'hojas', 'entregan']],
    [3124, 2, 'Cada camión lleva {b} contenedores y salen {a} camiones. ¿Cuántos contenedores transportan?', ['cada'], ['camión', 'contenedores', 'salen']],
    [1523, 5, 'Cada taller arma {b} piezas y trabajan {a} talleres iguales. ¿Cuántas piezas arman?', ['cada'], ['taller', 'piezas', 'trabajan']],
    [2208, 4, 'Cada semana se recolectan {b} kilos de papel durante {a} semanas. ¿Cuántos kilos se recolectan?', ['cada'], ['semana', 'papel', 'durante']],
    [1407, 6, 'Cada paquete contiene {b} semillas y se preparan {a} paquetes. ¿Cuántas semillas se empacan?', ['cada'], ['paquete', 'semillas', 'preparan']],
    [3215, 2, 'Cada función puede recibir {b} personas y se realizan {a} funciones. ¿Cuántas personas caben en total?', ['cada'], ['función', 'personas', 'realizan']],
    [1118, 7, 'Cada grupo reúne {b} libros y participan {a} grupos. ¿Cuántos libros reúnen entre todos?', ['cada'], ['grupo', 'libros', 'participan']],
  ]),
  ...read('×', 5, [
    [24, 36, 'Cada paquete contiene {b} tarjetas y se preparan {a} paquetes iguales. ¿Cuántas tarjetas se necesitan?', ['cada'], ['paquete', 'tarjetas', 'preparan']],
    [32, 28, 'Cada salón tiene {b} lugares y se acondicionan {a} salones. ¿Cuántos lugares quedan disponibles?', ['cada'], ['salón', 'lugares', 'acondicionan']],
    [47, 19, 'Cada grupo reúne {b} puntos por ronda y juega {a} rondas. ¿Cuántos puntos acumula?', ['cada'], ['grupo', 'puntos', 'ronda']],
    [56, 24, 'Cada caja guarda {b} piezas y se entregan {a} cajas a una tienda. ¿Cuántas piezas recibe?', ['cada'], ['caja', 'piezas', 'tienda']],
    [38, 42, 'Cada fila tiene {b} asientos y el teatro cuenta con {a} filas. ¿Cuántos asientos tiene?', ['cada'], ['fila', 'teatro', 'cuenta']],
    [63, 15, 'Cada equipo aporta {b} pesos y participan {a} equipos. ¿Cuánto dinero reúnen?', ['cada'], ['equipo', 'pesos', 'participan']],
    [29, 34, 'Cada día se empacan {b} cajas durante {a} días. ¿Cuántas cajas se empacan?', ['cada'], ['día', 'cajas', 'empacan']],
    [72, 13, 'Cada camión transporta {b} sacos y salen {a} camiones. ¿Cuántos sacos transportan?', ['cada'], ['camión', 'sacos', 'salen']],
    [45, 22, 'Cada biblioteca recibe {b} revistas por mes durante {a} meses. ¿Cuántas revistas recibe?', ['cada'], ['biblioteca', 'revistas', 'mes']],
    [81, 12, 'Cada caja contiene {b} focos y se revisan {a} cajas. ¿Cuántos focos se revisan?', ['cada'], ['caja', 'focos', 'revisan']],
  ]),

  ...read('÷', 2, [
    [84, 4, 'Se reparten {a} lápices por igual entre {b} estudiantes. ¿Cuántos recibe cada estudiante?', ['por igual', 'cada estudiante'], ['lápices', 'estudiantes']],
    [96, 6, 'Hay {a} galletas para acomodar {b} en cada bolsa. ¿Cuántas bolsas se llenan?', ['cada bolsa', 'se llenan'], ['galletas', 'acomodar']],
    [72, 8, 'Se distribuyen {a} cuadernos por igual en {b} salones. ¿Cuántos recibe cada salón?', ['por igual', 'cada salón'], ['cuadernos', 'salones']],
    [63, 7, 'Una maestra divide {a} hojas en partes iguales entre {b} equipos. ¿Cuántas hojas recibe cada equipo?', ['partes iguales', 'cada equipo'], ['maestra', 'hojas']],
    [88, 8, 'Se guardan {a} naranjas con {b} en cada caja. ¿Cuántas cajas se necesitan?', ['cada caja', 'se necesitan'], ['naranjas', 'guardan']],
    [54, 6, 'Se comparten {a} pesos por igual entre {b} amigos. ¿Cuánto recibe cada amigo?', ['por igual', 'cada amigo'], ['pesos', 'amigos']],
    [75, 5, 'Un paquete trae {a} estampas que se reparten por igual entre {b} niños. ¿Cuántas recibe cada uno?', ['por igual', 'cada uno'], ['paquete', 'estampas']],
    [91, 7, 'Hay {a} flores y se colocan {b} en cada ramo. ¿Cuántos ramos completos se forman?', ['cada ramo', 'completos'], ['flores', 'colocan']],
    [68, 4, 'Se reparten {a} marcadores en partes iguales entre {b} mesas. ¿Cuántos van en cada mesa?', ['partes iguales', 'cada mesa'], ['marcadores', 'mesas']],
    [78, 6, 'Un grupo ordena {a} libros poniendo {b} en cada estante. ¿Cuántos estantes ocupa?', ['cada estante', 'ocupa'], ['grupo', 'libros']],
  ]),
  ...read('÷', 3, [
    [864, 8, 'Una imprenta reparte {a} volantes por igual entre {b} escuelas. ¿Cuántos recibe cada escuela?', ['por igual', 'cada escuela'], ['imprenta', 'volantes']],
    [735, 5, 'Se acomodan {a} botellas con {b} en cada caja. ¿Cuántas cajas completas se llenan?', ['cada caja', 'completas'], ['botellas', 'acomodan']],
    [936, 9, 'Un almacén distribuye {a} cuadernos por igual entre {b} salones. ¿Cuántos llegan a cada salón?', ['por igual', 'cada salón'], ['almacén', 'cuadernos']],
    [672, 6, 'Una cooperativa divide {a} kilos de arroz en partes iguales para {b} tiendas. ¿Cuántos kilos recibe cada tienda?', ['partes iguales', 'cada tienda'], ['cooperativa', 'arroz']],
    [825, 5, 'Hay {a} boletos y se preparan paquetes con {b} boletos cada uno. ¿Cuántos paquetes se forman?', ['cada uno', 'paquetes'], ['boletos', 'preparan']],
    [756, 7, 'Se reparten {a} piezas por igual entre {b} equipos. ¿Cuántas piezas recibe cada equipo?', ['por igual', 'cada equipo'], ['piezas', 'equipos']],
    [984, 8, 'Una granja guarda {a} huevos colocando {b} en cada cartón. ¿Cuántos cartones llena?', ['cada cartón', 'llena'], ['granja', 'huevos']],
    [693, 7, 'Una maestra reparte {a} fichas por igual entre {b} estudiantes. ¿Cuántas fichas recibe cada estudiante?', ['por igual', 'cada estudiante'], ['maestra', 'fichas']],
    [912, 6, 'Se organizan {a} sillas en filas de {b}. ¿Cuántas filas completas se forman?', ['filas de', 'completas'], ['sillas', 'organizan']],
    [945, 9, 'Un vivero coloca {a} plantas en grupos de {b}. ¿Cuántos grupos iguales puede preparar?', ['grupos de', 'grupos iguales'], ['vivero', 'plantas']],
  ]),
  ...read('÷', 4, [
    [1248, 4, 'Se reparten {a} libros por igual entre {b} bibliotecas. ¿Cuántos libros recibe cada biblioteca?', ['por igual', 'cada biblioteca'], ['libros', 'bibliotecas']],
    [2368, 8, 'Un almacén coloca {a} piezas con {b} en cada caja. ¿Cuántas cajas completas prepara?', ['cada caja', 'completas'], ['almacén', 'piezas']],
    [3696, 6, 'Una fábrica distribuye {a} tornillos por igual entre {b} talleres. ¿Cuántos recibe cada taller?', ['por igual', 'cada taller'], ['fábrica', 'tornillos']],
    [4824, 4, 'Se acomodan {a} asistentes en {b} salas con la misma cantidad. ¿Cuántos van a cada sala?', ['misma cantidad', 'cada sala'], ['asistentes', 'salas']],
    [5670, 9, 'Hay {a} naranjas y se guardan {b} en cada caja. ¿Cuántas cajas se llenan?', ['cada caja', 'se llenan'], ['naranjas', 'guardan']],
    [7392, 8, 'Una escuela reparte {a} hojas por igual entre {b} grupos. ¿Cuántas hojas recibe cada grupo?', ['por igual', 'cada grupo'], ['escuela', 'hojas']],
    [8424, 6, 'Se preparan paquetes con {b} tarjetas usando {a} tarjetas. ¿Cuántos paquetes completos se forman?', ['paquetes con', 'completos'], ['tarjetas', 'preparan']],
    [9152, 8, 'Una campaña divide {a} folletos por igual entre {b} colonias. ¿Cuántos folletos recibe cada colonia?', ['por igual', 'cada colonia'], ['campaña', 'folletos']],
    [6240, 5, 'Se acomodan {a} botellas en filas de {b}. ¿Cuántas filas iguales se forman?', ['filas de', 'filas iguales'], ['botellas', 'acomodan']],
    [7560, 7, 'Un centro reparte {a} kilos de alimento por igual entre {b} refugios. ¿Cuántos kilos recibe cada refugio?', ['por igual', 'cada refugio'], ['centro', 'alimento']],
  ]),
  ...read('÷', 5, [
    [8640, 12, 'Una fábrica empaqueta {a} focos con {b} en cada caja. ¿Cuántas cajas completas necesita?', ['cada caja', 'completas'], ['fábrica', 'focos']],
    [7392, 16, 'Se distribuyen {a} libros por igual entre {b} salones. ¿Cuántos libros recibe cada salón?', ['por igual', 'cada salón'], ['libros', 'salones']],
    [9576, 24, 'Un almacén organiza {a} piezas en paquetes de {b}. ¿Cuántos paquetes iguales forma?', ['paquetes de', 'paquetes iguales'], ['almacén', 'piezas']],
    [6720, 14, 'Se reparten {a} boletos por igual entre {b} grupos. ¿Cuántos boletos recibe cada grupo?', ['por igual', 'cada grupo'], ['boletos', 'grupos']],
    [8064, 32, 'Una imprenta ordena {a} hojas en bloques de {b}. ¿Cuántos bloques completos obtiene?', ['bloques de', 'completos'], ['imprenta', 'hojas']],
    [9120, 15, 'Una cooperativa divide {a} kilos de fruta por igual entre {b} tiendas. ¿Cuántos kilos recibe cada tienda?', ['por igual', 'cada tienda'], ['cooperativa', 'fruta']],
    [7488, 18, 'Se acomodan {a} sillas en filas de {b}. ¿Cuántas filas completas se pueden hacer?', ['filas de', 'filas completas'], ['sillas', 'acomodan']],
    [9900, 25, 'Un centro reparte {a} cuadernos por igual entre {b} escuelas. ¿Cuántos cuadernos recibe cada escuela?', ['por igual', 'cada escuela'], ['centro', 'cuadernos']],
    [8832, 23, 'Se colocan {a} piezas con {b} en cada contenedor. ¿Cuántos contenedores se llenan?', ['cada contenedor', 'se llenan'], ['piezas', 'colocan']],
    [8190, 30, 'Una biblioteca reparte {a} revistas por igual en {b} estantes. ¿Cuántas revistas coloca en cada estante?', ['por igual', 'cada estante'], ['biblioteca', 'revistas']],
  ]),
];

function materialize(item, index) {
  const prompt = item.problem.replaceAll('{a}', String(item.a)).replaceAll('{b}', String(item.b));
  const choices = [...item.keywords, ...item.distractors].slice(0, 4);
  if (choices.length !== 4 || new Set(choices).size !== 4) throw new Error(`Opciones inválidas en ${item.op}-${index}: ${prompt}`);
  return {
    id: `${item.op === '+' ? 's' : item.op === '−' ? 'r' : item.op === '×' ? 'm' : 'd'}${10 + index}`,
    op: item.op,
    a: item.a,
    b: item.b,
    difficulty: item.level,
    problem: prompt,
    keywords: item.keywords,
    choices,
  };
}

const bank = JSON.parse(fs.readFileSync(bankPath, 'utf8'));
if (bank.length === 200) {
  const labels = { '+': 'Suma', '−': 'Resta', '×': 'Multiplicación', '÷': 'División' };
  const additional = bank.filter(problem => Number(problem.id.slice(1)) > 10);
  const markdown = ['# Banco de problemas adicionales', '', 'Cada operación incluye 40 problemas nuevos en cuatro niveles de dificultad. Los números y resultados se mantienen en un máximo de cuatro cifras.', ''];
  for (const op of Object.keys(labels)) {
    markdown.push(`## ${labels[op]}`, '');
    for (const problem of additional.filter(item => item.op === op)) {
      const expression = op === '÷' ? `${problem.a} ÷ ${problem.b} = ${problem.a / problem.b}` : op === '×' ? `${problem.a} × ${problem.b} = ${problem.a * problem.b}` : op === '+' ? `${problem.a} + ${problem.b} = ${problem.a + problem.b}` : `${problem.a} − ${problem.b} = ${problem.a - problem.b}`;
      markdown.push(`### ${problem.id} · Nivel ${problem.difficulty}`, '', problem.problem, '', `- Palabra(s) clave: ${problem.keywords.join(', ')}`, `- Operación: ${labels[op]}`, `- Resolución: ${expression}`, '');
    }
  }
  fs.writeFileSync(path.join(root, 'data', 'problemas-adicionales.md'), markdown.join('\n'), 'utf8');
  console.log('El banco ya tiene 200 problemas; se actualizó el listado legible sin duplicar entradas.');
  process.exit(0);
}
if (bank.length !== 40 || additions.length !== 160) throw new Error(`Estado inicial inesperado: banco=${bank.length}, adicionales=${additions.length}.`);
for (const problem of bank) problem.difficulty = 1;
const ids = new Set(bank.map(problem => problem.id));
const operationSerials = { '+': 0, '−': 0, '×': 0, '÷': 0 };
const generated = additions.map(item => {
  operationSerials[item.op]++;
  return materialize(item, operationSerials[item.op]);
});
for (const problem of generated) {
  if (ids.has(problem.id)) throw new Error(`ID repetido: ${problem.id}`);
  ids.add(problem.id);
}
for (const op of ['+', '−', '×', '÷']) {
  const own = generated.filter(problem => problem.op === op);
  if (own.length !== 40 || new Set(own.map(problem => problem.difficulty)).size !== 4) throw new Error(`Cantidad o niveles inválidos para ${op}.`);
  for (const problem of own) {
    if (problem.a > 9999 || problem.b > 9999 || (op === '÷' && problem.a % problem.b !== 0) || (op === '×' && problem.a * problem.b > 9999) || (op === '+' && problem.a + problem.b > 9999) || (op === '−' && problem.a < problem.b)) {
      throw new Error(`Rango numérico inválido: ${problem.id}`);
    }
    const prompt = problem.problem.toLocaleLowerCase('es-MX');
    if (problem.keywords.some(keyword => !prompt.includes(keyword.toLocaleLowerCase('es-MX')))) {
      throw new Error(`La palabra clave no aparece en el enunciado: ${problem.id}`);
    }
  }
}
const fullBank = [...bank, ...generated];
fs.writeFileSync(bankPath, JSON.stringify(fullBank, null, 2) + '\n', 'utf8');
const labels = { '+': 'Suma', '−': 'Resta', '×': 'Multiplicación', '÷': 'División' };
const markdown = ['# Banco de problemas adicionales', '', 'Cada operación incluye 40 problemas nuevos en cuatro niveles de dificultad. Los números y resultados se mantienen en un máximo de cuatro cifras.', ''];
for (const op of ['+', '−', '×', '÷']) {
  markdown.push(`## ${labels[op]}`, '');
  for (const problem of generated.filter(item => item.op === op)) {
    const expression = op === '÷' ? `${problem.a} ÷ ${problem.b} = ${problem.a / problem.b}` : op === '×' ? `${problem.a} × ${problem.b} = ${problem.a * problem.b}` : op === '+' ? `${problem.a} + ${problem.b} = ${problem.a + problem.b}` : `${problem.a} − ${problem.b} = ${problem.a - problem.b}`;
    markdown.push(`### ${problem.id} · Nivel ${problem.difficulty}`, '', problem.problem, '', `- Palabra(s) clave: ${problem.keywords.join(', ')}`, `- Operación: ${labels[op]}`, `- Resolución: ${expression}`, '');
  }
}
fs.writeFileSync(path.join(root, 'data', 'problemas-adicionales.md'), markdown.join('\n'), 'utf8');
console.log('Se agregaron 160 problemas: 40 por operación, organizados en dificultad creciente.');
