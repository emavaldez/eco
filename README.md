# ECO

Jugalo en [Ecojuego](https://ecojuego.vercel.app/). Vercel publica automáticamente los cambios de `main`.

Juego 3D en el navegador (three.js) con **50 modos** (con buscador en el lobby) para competir con hasta 99 **Ecos** y una sala individual para jugar con una copia tuya. Los menús están en **110 idiomas** y para jugar hay que entrar con una cuenta. No hay armas ni violencia: todo se resuelve corriendo, escondiéndose, construyendo y tocando a los demás.

## Modos

| Modo | Mapa | De qué se trata |
| --- | --- | --- |
| **Modo Eco** | Faro, muelles, cantera, central e invernadero | Diez misiones de dos tramos. Grabá recorridos, subite a tu Eco, cruzá pasarelas que se retiran y sincronizá sensores. |
| **Battle Royale** · Último en brillar | Isla | Saltás del dirigible. Juntás orbes de luz y abrís cofres. Con un toque le robás luz a otro jugador. Si te quedás sin luz, quedás afuera. La tormenta apaga a los que quedan fuera del círculo. |
| **Escondite** | Ciudad | El rol se sortea. Uno busca y 99 se esconden en casas, locales, edificios, depósitos, parques y estacionamientos. Con la mano (`F`) y clic te convertís en un objeto (mesa, silla, planta, lámpara, sillón, heladera, tele…); `R` te devuelve. Cada jugador encontrado se suma a buscar. |
| **Carrera de Ecos** | Isla o ciudad | Circuito de aros con pistas de turbo y cajas doradas que dan objetos. Tu mejor tiempo queda como un fantasma. Si te trabás, `R` te devuelve a la pista. |
| **Caza del Tesoro** | Isla | Cinco minutos para juntar monedas. Un mapa con tres pistas lleva a una X donde se cava un cofre legendario. Cada tanto aparece el Gran Tesoro, que vale 50. |
| **El Piso es Lava** | Isla | La lava no para de subir hasta que queda uno solo. Hay balsas de roca que flotan (y con el tiempo se hunden) y del cielo bajan balsas con globos y cajas con paracaídas. |
| **La Corona** | Isla | Un círculo dorado que cada minuto se muda a un lugar cercano. Adentro sumás un punto por segundo; con clic empujás a los demás (sin lastimar). |
| **Mancha Congelada** | Ciudad | Rojos contra azules. Tocá a un rival para congelarlo y a un compañero congelado para salvarlo. Gana el equipo que congela a todos, o el que tiene más gente libre a los 4 minutos. |
| **Papa Caliente** | Ciudad | Hay papas calientes: tocá a alguien para pasársela. Cuando se termina la cuenta, el que la tiene se quema y queda afuera (sin lastimarse). Gana el último. |
| **Atrapá la Bandera** | Ciudad | Rojos contra azules. Llevá la bandera rival hasta la zona de tu color; si te tocan mientras la llevás, la soltás. Gana el primero en hacer 3. |
| **Lluvia de Estrellas** | Isla | Caen estrellas del cielo (y cada 30 s una gigante que vale 10). Con clic empujás y a los demás se les caen algunas. Gana el que más junta en 4 minutos. |
| **Luz Roja, Luz Verde** | Pista sobre el mar | 40 jugadores. Con luz verde se corre; con luz roja el Guardián Eco (9 m) se da vuelta y el que se mueve vuelve a la largada. Llegan 15. |
| **Pintura en Equipos** | Ciudad | Rojos contra azules: todo lo que pisás se pinta y con clic tirás un chorro. Gana el equipo que pinta más ciudad en 3 minutos. |
| **Fútbol de Ecos** | Cancha sobre el mar | 8 contra 8. La pelota se empuja corriendo o se patea con clic (mirando para arriba sale alta). Hay arqueros, pases y tiros. |
| **Escapá de los Gigantes** | Isla | Cada 25 s nace otro Gigante de Libros que persigue al que tiene más cerca. Si te atrapa quedás afuera. Gana el último (o todos los que aguanten 5 minutos). |
| **Cazadores de Cofres** | Isla | Cuatro minutos para abrir cofres: cuanto más raro, más puntos. Se vuelven a cerrar a los 40 s. |

Los otros 34 modos son variantes de estos (están todas en `modos.js`): de noche, en la otra isla o la ciudad, con gravedad lunar, gigantes o chiquitos, con objetos al empezar, con cofres míticos, Rey de la Colina, Cinco Coronas, Contagio de Risa, Escondite de Objetos, La Mancha, Papa Loca, Fiebre del Oro, Carrera Voladora, Lava Rápida, Pelota Gigante, etc. El buscador del lobby encuentra por nombre, por palabra («noche», «ciudad», «luna») y sin importar las tildes.

### Modo Eco

1. Elegí **Modo Eco** y una misión. **Doble turno** empieza con el portón conocido. Grabá cómo llegás a la placa y cruzá cuando tu Eco la sostenga. Al tocar la salida avanzás a **La cornisa del faro**.
2. En las cornisas, grabá el camino hasta la placa. Después saltá encima del Eco y volvé a saltar desde ahí para subir. En los muelles, la pasarela se retira al empezar la repetición. Subite al Eco y dejá que te lleve. Además de saltar, podés acercarte y presionar **E** o tocar **Subir Eco**.
3. En el invernadero y la central, grabá los sensores ámbar en orden. Al reproducir, pisá el contacto azul correspondiente mientras tu Eco pisa el ámbar. El HUD indica qué par sigue.
4. Podés reintentar con la misma grabación o volver a grabar el tramo con **G**, **R** o **Reiniciar**. El progreso se marca al superar ambos tramos. Después podés volver al selector o pasar a la siguiente misión.

Las diez misiones se pueden elegir desde el inicio. Las completadas quedan marcadas en el navegador. Estas partidas tienen su propio progreso y no dan monedas ni cuentan en el ranking. La grabación dura hasta que vuelvas a grabar o salgas de la sala.

## Objetos (ninguno lastima a nadie)

Zapatillas Turbo · Resorte · Lanzagarfio · Radar · Señuelo · Capa de Invisibilidad · Disfraz de Objeto · Burbuja · Jetpack · Alas de Eco · Rayo de Hielo (congela 5 s) · Trampolín · Nube · Imán · Globos · Bomba de Humo · Miel · Cáscara de Banana · Soplador · Paraguas · Hongo Chiquito · Botas Saltarinas · Teletransporte · Escalera Plegable · Brújula · Patineta Flotante · Batería · Pared de Gelatina · Reloj de Arena · Lanzavallas (deja una valla que hay que saltar).

Más: Charco de Jabón · Cohete de Bolsillo · Aspiradora · Pintura Camaleón · Máquina de Burbujas · Saltarín Pogo · Linterna Mágica · Silbato Mareador · Caja Sorpresa · Puente Arcoíris · Rebobinador · Pelota Saltarina.

Solo de cofres especiales: **SECRETO** (Tornado de Bolsillo, Ventisca, Antigravedad, Remolino de Confeti, Portales: dos tiros, naranja y azul, ida y vuelta) y **???** (Estrella Prisma, Hongo Gigante).

Nuevos (diseños de Bruno): **Tridente** (épico, te impulsa para adelante) · **Alterarealidades** (???, un rayo violeta te manda 1 minuto a un universo paralelo y volvés con 10 de luz) · **Botón de Apagado** (legendario, congela 5 s al que apuntás) · **Oscurecedor** (ultra, 10 rayitos que sacan 10 de luz) · **Ventilador** (épico, volás 7,5 s con el sonido del helicóptero) · **Súper Puño** (ultra, 10 golpes que sacan 20 de luz) · **Bola de Fuego Sobrecargada** (SECRETO, 5 tiros de 40) · **Cartas de Truco** (???, 100 cartas a 5 por segundo, 5 de luz cada una) · **Bombilla de Luz** (poco común, encandila 3 s) · **Lanza de Tejido Cósmico** (???) · **Burbuja** (común) · **Red** (común) · **Doble Filo Mágico** (ultra) · **Pincel** (legendario, 10 s para dibujar paredes que se pueden romper). Lo que «saca luz» solo resta luz: nadie se lastima. Cuando alguien se apaga, se le caen todos sus objetos. Los pasos de los que no ves se oyen y aparecen como huellas en el borde de la pantalla.

Para el Ventilador se puede poner el audio del meme en `assets/sonidos/` (ver el README de esa carpeta); si no está, se sintetiza un «chop-chop».

**Misiones del día**: cada día hay 3 misiones nuevas (abrir cofres, usar objetos, jugar un modo…) que dan monedas.

Los aparatos que se apuntan (Rayo de Hielo, Lanzavallas, Portales, Lanzagarfio, Soplador, Máquina de Burbujas, Aspiradora, Linterna y Teletransportador) tienen aspecto realista: se llevan con las dos manos, cada pieza tiene su material (goma, plástico, cromo, metal, vidrio) y al usarlos tienen retroceso, sonido y un efecto en la punta.

En los modos competitivos, la **Ranura Eco** (tecla G) despliega una copia tuya que te ayuda de forma distinta en cada modo.

## Tienda de avatares

Hay 616 skins: 589 en la tienda (195 estilos × 3 cuerpos, con capas, alas, colas, mochilas, estampados y sombreros distintos, más 4 bananas de **Bananín**), de Común a Ultra (600 a 15.000 monedas), más **20 SECRETO** y **6 ???** que solo salen de sus cofres (entre ellas el **Bananín Cibernético**). Cada skin tiene una habilidad chica que mejora con la rareza. También hay 12 **emotes** (la tienda muestra al personaje bailando) y 115 **picos** para la mano, de todas las rarezas (10 SECRETO y 5 ??? que solo salen de sus cofres). Cuanto más raro el pico, más grande es y más rápido rompe árboles, piedras y paredes (hasta ×3) y más materiales da. Las monedas y los avatares se guardan en el navegador (`localStorage`).

## Controles

`WASD` moverse · `Mouse` mirar · `Clic` usar / atrapar / juntar · `1–5` objetos · `F` mano · `E` abrir / tomar · `Espacio` saltar, planear, volar · `Shift` correr · `Q` pared · `C` rampa · `V` material · `G` Ranura Eco · `B` emote · `H` silbar (escondite) · `R` volver a la pista (carrera) o dejar de ser un objeto (escondite) · `M` mapa · `Esc` pausa

En el celular aparecen controles táctiles: joystick a la izquierda, deslizar a la derecha para mirar y botones para saltar, usar, abrir, Eco, emote y pausa. Se pueden forzar agregando `?tactil=1` a la dirección.

## Cuentas

**Para jugar hay que entrar.** Si Firebase no está configurado (o se juega fuera de la página oficial), la cuenta queda en el dispositivo: nombre y contraseña (guardada con PBKDF2, nunca en texto), y cada cuenta tiene su propio monedero, skins y misiones. Lo jugado como invitado pasa a la primera cuenta que se crea.

Con una cuenta en la nube las monedas, skins, picos y emotes quedan guardados en la nube; hay historial de partidas y ranking semanal. Usa Firebase (plan gratis): se entra con mail y contraseña o con Google. Se activa cuando `cloud-config.js` tiene los datos del proyecto: ver `firebase/README.md`. Sin esos datos el juego guarda solo en el navegador, como siempre.

## Correrlo en tu compu

Es un sitio estático, sin compilación. Cualquier servidor sirve:

```sh
python3 -m http.server 8080
# abrir http://localhost:8080
```

three.js se carga desde jsDelivr (versión 0.187.0). Los personajes están en `models/*.js`: son modelos glTF guardados en base64.

## Archivos

- `index.html`: pantallas (lobby, tienda, HUD, pausa, final) y estilos.
- `main.js`: reglas de los 16 motores de juego, IA de los Ecos, objetos, física, HUD, minimapa y cuentas.
- `modos.js`: los 50 modos (cada uno es un motor con opciones).
- `i18n.js`: textos de los menús en 110 idiomas.
- `objetos.js` y `bananin.js`: modelos de los objetos nuevos y de las bananas.
- `eco-missions.js` y `eco-course-room.js`: recorridos, objetivos, límites de tiempo y escenarios 3D de Modo Eco.
- `gfx.js`: render, terreno, agua, lava, casas, mansión, ciudad, personajes y avatares.
- `terrain.js`: altura y suelos de los dos mundos (isla y ciudad).
- `shop.js`: catálogo de avatares, monedero y compras.
- `cloud.js` y `cloud-config.js`: login con Firebase y guardado en la cuenta.
- `firebase/`: las reglas de seguridad de la base (`firestore.rules`) y cómo crear el proyecto. Vercel no la publica (`.vercelignore`).

## Rendimiento

El cuadro se arma con menos trabajo sin cambiar la imagen (`gfx.js`):

- La sombra del sol se calcula una sola vez por cuadro (antes se repetía en la pasada del AO) y solo para lo que puede proyectar sombra dentro de la vista.
- La ropa, los sombreros y las cabezas de disfraz de cada personaje van unidos en una pieza por material que sigue a los huesos; para la sombra y el AO alcanza con una sola pieza.
- El botín y los cofres iguales se dibujan juntos (instancias).
- Los personajes lejanos usan versiones con menos triángulos cuya diferencia mide menos de un cuarto de píxel, y los que no se ven ni dan sombra no mueven los huesos hasta que vuelven a aparecer.
- Matrices y esqueletos se calculan una vez por cuadro.

`GX.setShadowCull`, `GX.setRigidMerge` y `GX.setInstancing` apagan cada parte para comparar.

Para desplegar en Vercel no hace falta configurar nada: importá el repositorio y cada `git push` publica una versión nueva.
