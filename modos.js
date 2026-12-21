/* =========================================================
   ECO — los 50 modos de juego
   Cada modo usa un motor (base) y opciones que lo cambian:
   world (isla o ciudad), night (de noche), grav (gravedad), size (tamaño
   de todos), bots (cuántos Ecos), storm (velocidad de la tormenta),
   start (objetos al empezar), loot (cofres más ricos o míticos), hide/dur/
   seekers/disguised (escondite), jet (carrera volando), granEvery/coinX
   (tesoro), lavaSpeed, zones/move/R/fixed (corona), iceT (congelados),
   per/round (papa), win (bandera), big (estrellas), ballR (fútbol).
   ========================================================= */
const M = (k, base, n, sub, d, o = {}, art = null, tags = '') => ({ k, base, n, sub, d, o, art, tags });
export const VARIANTS = [
  M('doble', 'doble', 'Modo Eco', 'Misiones con tu copia', 'Grabá un recorrido y cooperá con tu Eco.', {}, null, 'misiones copia eco cooperativo'),
  M('br', 'br', 'Battle Royale', 'Último en brillar', 'Saltá del dirigible con 99 Ecos. Tu luz se gasta de a poco: juntá orbes, abrí cofres y robale luz a los demás con un toque. Si te quedás sin luz, quedás afuera. Afuera de la zona, la tormenta te apaga más rápido.', {}, null, 'battle royale luz tormenta dirigible'),
  M('br-ciudad', 'br', 'Battle Royale en la Ciudad', 'Último en brillar entre edificios', 'El Battle Royale de siempre, pero en la ciudad: saltás sobre las calles, te metés en casas, locales y depósitos y la tormenta te encierra entre las manzanas.', { world: 'ciudad' }, 'assets/modes/ciudad-real.webp', 'battle royale ciudad'),
  M('br-relampago', 'br', 'Battle Royale Relámpago', '50 jugadores · tormenta rápida', 'La mitad de jugadores y la tormenta se cierra el doble de rápido. Partidas cortas y a full.', { bots: 49, storm: 2.2 }, null, 'rapido corto battle royale'),
  M('br-lunar', 'br', 'Battle Royale Lunar', 'Gravedad de la Luna', 'La gravedad baja a menos de la mitad: los saltos son enormes y caés despacito. Ideal para el Tridente y el Ventilador.', { grav: 0.4 }, null, 'luna gravedad saltos'),
  M('br-arsenal', 'br', 'Battle Royale Arsenal', 'Empezás con 3 objetos', 'Todos arrancan con tres objetos al azar y los cofres dan cosas más raras.', { start: 3, loot: 'rich' }, null, 'objetos arsenal cofres'),
  M('br-noche', 'br', 'Battle Royale Nocturno', 'De noche, con faroles', 'La isla de noche: las luces de las casas, los faroles y el brillo de los demás te ayudan a ver.', { night: true }, null, 'noche oscuro'),
  M('br-gigante', 'br', 'Battle Royale de Gigantes', 'Todos son enormes', 'Todos los jugadores son gigantes: se ven desde lejos y pisan fuerte.', { size: 1.6 }, null, 'gigantes grandes'),
  M('br-mini', 'br', 'Battle Royale Mini', 'Todos son chiquitos', 'Todos son chiquitos: el pasto parece una selva y un arbusto es un escondite perfecto.', { size: 0.6 }, null, 'mini chiquitos'),
  M('br-mitico', 'br', 'Battle Royale Mítico', 'Los cofres dan SECRETO y ???', 'Los cofres sueltan objetos SECRETO y ???: Cartas de Truco, Alterarealidades, Bolas de Fuego, Lanzas Cósmicas…', { loot: 'mitico' }, null, 'secreto mitico cartas alterarealidades'),
  M('esc', 'esc', 'Escondite', '100 jugadores · la ciudad', 'Uno busca y 99 se esconden en una ciudad llena de casas, garages, locales, depósitos y parques. Tocá cualquier objeto con la mano y te convertís en él. Cada uno que encuentran se suma a buscar.', {}, null, 'escondite esconderse objetos'),
  M('esc-isla', 'esc', 'Escondite en la Isla', 'Casas, bosques y la mansión', 'El escondite en la isla: casas de campo, la mansión, granjas y bosques. Convertite en un árbol, una piedra o un mueble.', { world: 'isla' }, 'assets/modes/isla-real.webp', 'escondite isla bosque'),
  M('esc-noche', 'esc', 'Escondite Nocturno', 'De noche en la ciudad', 'El escondite de noche: las sombras ayudan a esconderse y los pasos se escuchan más.', { night: true }, null, 'escondite noche'),
  M('esc-relampago', 'esc', 'Escondite Relámpago', '20 s para esconderse', 'Solo 20 segundos para esconderse y 2 minutos de búsqueda.', { hide: 20, dur: 120 }, null, 'escondite rapido'),
  M('contagio', 'esc', 'Contagio de Risa', '4 empiezan contagiados', 'Cuatro arrancan contagiados de risa y salen enseguida. Cada uno que tocan se ríe y contagia. ¡Corré y que no te toquen!', { hide: 6, seekers: 4, dur: 180 }, null, 'contagio mancha zombie risa'),
  M('esc-objetos', 'esc', 'Escondite de Objetos', 'Todos empiezan disfrazados', 'Todos los que se esconden arrancan convertidos en un objeto de la ciudad. El buscador tiene que descubrir qué mueble está vivo.', { disguised: true }, null, 'prop objetos disfraz'),
  M('carrera', 'carrera', 'Carrera de Ecos', 'Dos pistas: isla o ciudad', 'Una carrera de 100 jugadores, por los caminos de la isla o por las calles de la ciudad. Pasá por todos los aros, pisá las pistas de turbo y agarrá cajas doradas. Tu mejor tiempo queda como un fantasma.', {}, null, 'carrera aros'),
  M('carrera-noche', 'carrera', 'Carrera Nocturna', 'Aros que brillan en la noche', 'La carrera de siempre, de noche: seguí los aros que brillan.', { night: true }, null, 'carrera noche'),
  M('carrera-jet', 'carrera', 'Carrera Voladora', 'Todos con jetpack y alas', 'Todos largan con Jetpack, Alas y Ventilador. Volá de aro en aro.', { jet: true }, null, 'carrera volar jetpack alas'),
  M('carrera-lunar', 'carrera', 'Carrera Lunar', 'Gravedad de la Luna', 'Carrera con gravedad baja: cada salto te lleva lejos.', { grav: 0.45 }, null, 'carrera luna gravedad'),
  M('tesoro', 'tesoro', 'Caza del Tesoro', 'El que junta más monedas', 'Hay más de mil monedas escondidas por la isla. Seguí el mapa: tres pistas llevan a una X donde se cava un cofre legendario. Cada tanto aparece el Gran Tesoro.', {}, null, 'tesoro monedas mapa'),
  M('tesoro-ciudad', 'tesoro', 'Tesoro en la Ciudad', 'Monedas entre las manzanas', 'La caza del tesoro en la ciudad: monedas en las veredas, en las casas y en los locales.', { world: 'ciudad' }, 'assets/modes/ciudad.webp', 'tesoro ciudad monedas'),
  M('fiebre', 'tesoro', 'Fiebre del Oro', '3 minutos · monedas dobles', 'Cada moneda vale doble y el Gran Tesoro aparece cada 25 segundos. Tres minutos de locura.', { dur: 180, granEvery: 25, coinX: 2 }, null, 'oro monedas rapido'),
  M('lava', 'lava', 'El Piso es Lava', 'Gana el último en pie', 'La lava sube desde el mar. Buscá los cerros, construí rampas, subite a las balsas de roca y agarrá lo que cae del cielo. Gana el último que queda.', {}, null, 'lava subir construir'),
  M('lava-rapida', 'lava', 'Lava Rápida', 'Sube casi al doble', 'La lava sube casi el doble de rápido. Construí apenas empieza.', { lavaSpeed: 1.8 }, null, 'lava rapida'),
  M('lava-lunar', 'lava', 'Lava Lunar', 'Gravedad baja', 'Con gravedad de la Luna saltás de balsa en balsa… si medís bien.', { grav: 0.45 }, null, 'lava luna'),
  M('lava-noche', 'lava', 'Lava de Noche', 'La lava ilumina todo', 'De noche, la única luz es la lava que sube.', { night: true }, null, 'lava noche'),
  M('corona', 'corona', 'La Corona', 'Quedate en los círculos', 'Hay tres círculos dorados que cada minuto se mudan. Adentro sumás un punto por segundo. Con clic empujás a los demás (sin lastimar).', {}, null, 'corona circulos puntos'),
  M('rey', 'corona', 'Rey de la Colina', 'Un solo círculo en lo más alto', 'Un único círculo grande en el cerro más alto de la isla, y no se mueve nunca. ¡Defendelo!', { zones: 1, fixed: true, R: 26 }, null, 'rey colina cerro'),
  M('corona-ciudad', 'corona', 'Corona en la Ciudad', 'Círculos entre las calles', 'La Corona en la ciudad: los círculos caen en plazas, esquinas y patios.', { world: 'ciudad' }, 'assets/modes/ciudad-real.webp', 'corona ciudad'),
  M('cinco-coronas', 'corona', 'Cinco Coronas', '5 círculos chicos que se mudan rápido', 'Cinco círculos chicos que se mudan cada 30 segundos. Hay que moverse todo el tiempo.', { zones: 5, move: 30, R: 15 }, null, 'cinco coronas circulos'),
  M('congelados', 'congelados', 'Mancha Congelada', 'Rojos contra azules', 'Dos equipos de 50 en la ciudad. Bolas de nieve que congelan y calor para salvar a tu equipo. Gana el equipo con más puntos a los 4 minutos.', {}, null, 'mancha congelada nieve equipos'),
  M('congelados-noche', 'congelados', 'Mancha Congelada Nocturna', 'Nieve bajo los faroles', 'La guerra de nieve de noche, con la ciudad iluminada.', { night: true }, null, 'mancha noche'),
  M('congelados-rapida', 'congelados', 'Mancha Congelada Relámpago', '2 minutos · se descongelan rápido', 'Dos minutos y el hielo dura solo 6 segundos: todo el tiempo pasa algo.', { dur: 120, iceT: 6 }, null, 'mancha rapida'),
  M('papa', 'papa', 'Papa Caliente', 'Pasala antes de que se queme', 'En la ciudad hay papas calientes. Tocá a alguien para pasársela. Cuando se termina la cuenta, el que la tiene se quema y queda afuera.', {}, null, 'papa caliente'),
  M('mancha', 'papa', 'La Mancha', 'Una sola mancha para todos', 'Hay una sola mancha. Si la tenés cuando suena, quedás afuera. Rondas de 40 segundos.', { per: 100, round: 40 }, null, 'mancha tocar clasica'),
  M('papa-loca', 'papa', 'Papa Loca', 'Una papa cada cuatro', 'Una papa cada cuatro jugadores y rondas de 10 segundos. ¡Caos total!', { per: 4, round: 10 }, null, 'papa loca caos'),
  M('papa-isla', 'papa', 'Papa Caliente en la Isla', 'Corré por el campo', 'La papa caliente en la isla: espacio abierto para escapar.', { world: 'isla' }, 'assets/modes/isla.webp', 'papa isla'),
  M('bandera', 'bandera', 'Atrapá la Bandera', 'Rojos contra azules', 'Dos equipos de 50, cada uno con su bandera. Llevá la bandera rival a la zona de tu color. Gana el primero en hacer 3.', {}, null, 'bandera equipos'),
  M('bandera-5', 'bandera', 'Bandera a Cinco', 'Primero en hacer 5', 'Partida larga: gana el primer equipo que hace 5 puntos.', { win: 5, dur: 420 }, null, 'bandera larga'),
  M('bandera-noche', 'bandera', 'Bandera Nocturna', 'Robá la bandera en la oscuridad', 'Atrapá la Bandera de noche: más fácil escabullirse.', { night: true }, null, 'bandera noche'),
  M('estrellas', 'estrellas', 'Lluvia de Estrellas', 'Juntá las que caen', 'Del cielo caen estrellas y cada 30 segundos una Estrella Gigante que vale 10. Con clic empujás y a los demás se les caen. Gana el que más tiene.', {}, null, 'estrellas juntar'),
  M('estrellas-ciudad', 'estrellas', 'Estrellas en la Ciudad', 'Caen sobre las calles', 'Lluvia de estrellas sobre la ciudad: en las terrazas, las veredas y los patios.', { world: 'ciudad' }, 'assets/modes/ciudad.webp', 'estrellas ciudad'),
  M('estrellas-gigantes', 'estrellas', 'Lluvia de Estrellas Gigantes', 'Todas valen 3', 'Todas las estrellas que caen son grandes y valen 3.', { big: true }, null, 'estrellas gigantes'),
  M('luzroja', 'luzroja', 'Luz Roja, Luz Verde', 'Que el Guardián no te vea moverte', 'Corré por la pista sobre el mar hasta la meta. Con luz verde podés correr; con luz roja el Guardián Eco se da vuelta: si te movés, volvés a la largada. Llegá primero.', {}, null, 'luz roja verde guardian semaforo'),
  M('pintura', 'pintura', 'Pintura en Equipos', 'Pintá la ciudad de tu color', 'Rojos contra azules: todo lo que pisás queda pintado de tu color, y con clic tirás un chorro de pintura. Gana el equipo que pinta más ciudad en 3 minutos.', {}, null, 'pintura pintar equipos'),
  M('futbol', 'futbol', 'Fútbol de Ecos', '8 contra 8 en una cancha en el mar', 'Una cancha flotando sobre el mar. Empujá la pelota corriendo o pateala con clic. Gana el equipo con más goles en 4 minutos.', {}, null, 'futbol pelota goles cancha'),
  M('futbol-gigante', 'futbol', 'Fútbol con Pelota Gigante', 'Una pelota de 4 metros', 'El mismo partido, pero con una pelota gigante que rebota por todos lados.', { ballR: 2 }, null, 'futbol pelota gigante'),
  M('gigantes', 'gigantes', 'Escapá de los Gigantes', 'Gigantes de Libros por toda la isla', 'Cada tanto aparece un Gigante de Libros que persigue al que tiene más cerca. Si te atrapa, quedás afuera. Gana el último que queda (o todos los que aguanten 5 minutos).', {}, null, 'gigantes libros escapar sobrevivir'),
  M('cazacofres', 'cazacofres', 'Cazadores de Cofres', 'El que abre más cofres', 'Cuatro minutos para abrir todos los cofres que puedas. Cada cofre suma según su rareza y vuelve a cerrarse a los 40 segundos.', {}, null, 'cofres abrir'),
];
export const VARIANT_BY = Object.fromEntries(VARIANTS.map((v) => [v.k, v]));
