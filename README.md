# ECO

Jugalo en **https://eco-two-self.vercel.app** (se actualiza solo con cada `git push`).

Juego 3D en el navegador (three.js) con 100 jugadores: vos y 99 **Ecos**, copias de jugadores que juegan con su propio estilo. No hay armas ni violencia: todo se resuelve corriendo, escondiéndose, construyendo y tocando a los demás.

## Modos

| Modo | Mapa | De qué se trata |
| --- | --- | --- |
| **Battle Royale** · Último en brillar | Isla | Saltás del dirigible. Juntás orbes de luz y abrís cofres. Con un toque le robás luz a otro jugador. Si te quedás sin luz, quedás afuera. La tormenta apaga a los que quedan fuera del círculo. |
| **Escondite** | Ciudad | Uno busca y 99 se esconden en casas, locales, depósitos, parques y estacionamientos. Cada jugador encontrado se suma a buscar. Si aguantás escondido hasta el final, ganás. |
| **Carrera de Ecos** | Isla o ciudad | Circuito de aros con pistas de turbo y cajas doradas que dan objetos. Tu mejor tiempo queda como un fantasma. Si te trabás, `R` te devuelve a la pista. |
| **Caza del Tesoro** | Isla | Cinco minutos para juntar monedas. Un mapa con tres pistas lleva a una X donde se cava un cofre legendario. Cada tanto aparece el Gran Tesoro, que vale 50. |
| **El Piso es Lava** | Isla | La lava sube desde el mar hasta casi la cima más alta. Hay balsas de roca que flotan (y con el tiempo se hunden) y del cielo bajan balsas con globos y cajas con paracaídas. |

## Objetos (ninguno lastima a nadie)

Zapatillas Turbo · Resorte · Lanzagarfio · Radar · Señuelo · Capa de Invisibilidad · Disfraz de Objeto · Burbuja · Jetpack · Alas de Eco.

La **Ranura Eco** (tecla G) despliega una copia tuya que te ayuda de forma distinta en cada modo.

## Tienda de avatares

Hay 120 avatares en la tienda (40 estilos × 3 cuerpos), con 6 rarezas: de Común a Ultra. Se compran con las monedas que ganás jugando. También hay 12 **emotes** (bailes y gestos) que se compran con monedas y se usan con `B`. Hay 4 avatares exclusivos más: 3 SECRETO y 1 ???. Esos solo salen de sus cofres. Las monedas y los avatares se guardan en el navegador (`localStorage`).

## Controles

`WASD` moverse · `Mouse` mirar · `Clic` usar / atrapar / juntar · `1–5` objetos · `F` mano · `E` abrir / tomar · `Espacio` saltar, planear, volar · `Shift` correr · `Q` pared · `C` rampa · `V` material · `G` Ranura Eco · `B` emote · `H` silbar (escondite) · `R` volver a la pista (carrera) · `M` mapa · `Esc` pausa

En el celular aparecen controles táctiles: joystick a la izquierda, deslizar a la derecha para mirar y botones para saltar, usar, abrir, Eco, emote y pausa. Se pueden forzar agregando `?tactil=1` a la dirección.

## Correrlo en tu compu

Es un sitio estático, sin compilación. Cualquier servidor sirve:

```sh
python3 -m http.server 8080
# abrir http://localhost:8080
```

three.js se carga desde jsDelivr (versión 0.187.0). Los personajes están en `models/*.js`: son modelos glTF guardados en base64.

## Archivos

- `index.html`: pantallas (lobby, tienda, HUD, pausa, final) y estilos.
- `main.js`: reglas de los 5 modos, IA de los Ecos, objetos, física, HUD y minimapa.
- `gfx.js`: render, terreno, agua, lava, casas, mansión, ciudad, personajes y avatares.
- `terrain.js`: altura y suelos de los dos mundos (isla y ciudad).
- `shop.js`: catálogo de avatares, monedero y compras.

Para desplegar en Vercel no hace falta configurar nada: importá el repositorio y cada `git push` publica una versión nueva.
