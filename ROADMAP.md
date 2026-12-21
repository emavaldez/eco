# ECO — hoja de ruta de la semana

Cada día una sesión toma la **primera tarea sin tildar**, la hace, prueba el juego y la tilda. Si queda tiempo, sigue con la siguiente. Siempre en español y siempre sin armas ni violencia.

## Reglas para cada sesión

1. Leer `README.md` y este archivo antes de tocar código.
2. Probar en el navegador con un servidor local (`python3 -m http.server`). Revisar la consola: cero errores.
3. Probar los 5 modos al menos 60 s cada uno. Usar el gancho de pruebas `window.__eco`: `start('br'|'esc'|'carrera'|'tesoro'|'lava')`, `step(seg)`, `player`, `bots`.
4. No romper el rendimiento. Con calidad "media", un cuadro tiene que tardar lo mismo o menos que antes.
5. Al terminar, tildar la tarea y anotar en "Registro" qué cambió (una línea por día).

## Gráficos más realistas (se itera todos los días)

- [x] Día 1 · Ciudad: veredas con baldosas, cordón con relieve, tapas de alcantarilla, semáforos y carteles de calle.
- [x] Día 1 · Iluminación: ciclo de hora del día elegible en el lobby (mañana, tarde, atardecer) con cielo y niebla que acompañen.
- [x] Día 2 · Agua: espuma en la orilla y reflejos más suaves; lava con olas de calor (distorsión) y chispas.
- [x] Día 2 · Terreno: más variedad de pasto (flores, matas secas) y caminos con huellas.
- [x] Día 3 · Personajes: sombras de contacto bajo los pies y parpadeo de luz en los avatares metálicos.
- [x] Día 4 · Postproceso: viñeta suave, corrección de color por modo (cálida en lava, fría en escondite).
- [x] Día 5 · Nivel de detalle: impostores para árboles lejanos para poder subir la distancia de dibujo.

## Casas y mansión

- [x] Día 1 · Casas con garage y auto adentro; algunas de dos pisos con escalera interior.
- [x] Día 2 · Patios traseros: parrilla, pileta de lona, ropa colgada, cerco de madera con puerta.
- [x] Día 3 · Mansión: pileta y quincho en el jardín trasero (isla), sótano con bodega y pasadizo secreto.
- [x] Día 4 · Mansión: escalera doble en el hall, araña de luz, galería de cuadros, terraza en el techo.
- [x] Día 5 · Interiores: más muebles por ambiente (baño, cuarto de chicos, estudio) y luces encendidas de noche.

## Juego

- [x] Día 1 · Escondite: botón para "silbar" (los buscadores te oyen, pero ganás monedas extra).
- [x] Día 2 · Carrera: segunda pista (vuelta a la ciudad) y repetición del mejor tiempo como fantasma.
- [x] Día 3 · Tesoro: mapa del tesoro con pistas que llevan a un cofre enterrado.
- [x] Día 4 · Lava: plataformas que flotan sobre la lava y objetos que caen del cielo.
- [x] Día 5 · Lobby: fila de amigos Eco que bailan, emotes en la tienda (se compran con monedas).
- [x] Día 6 · Controles táctiles para jugar desde el celular.
- [x] Día 7 · Balance general: revisar premios en monedas, dificultad de los Ecos y textos.

## Registro

- 21 de diciembre de 2026 · Pedido de Bruno (22 cambios con dibujos): 14 objetos nuevos con modelos 3D, Bananín con 5 skins, transformarse en lo que tocás en el escondite, huellas en pantalla para los pasos que no ves, se caen los objetos al apagarse, 50 modos con buscador (5 motores nuevos: Luz Roja, Pintura, Fútbol, Gigantes y Cazadores de Cofres), bots que se reparten y abren cofres, 110 idiomas y cuenta obligatoria para jugar. Se apagó el bloom en Alta porque dejaba la imagen lavada.
- 17 de diciembre de 2026 · Nuevo inicio con Modo Eco destacado. Las diez misiones ahora tienen dos tramos, cambios de escenario y desafíos de altura, transporte y sincronización con el Eco.
- 17 de diciembre de 2026 · Modo Eco reúne diez misiones elegibles, con desvíos, saltos, sensores, contactos con tiempo y progreso guardado. Segunda pasada visual sobre escenas 3D de isla, ciudad y lava con comparativas en el navegador.
- 17 de diciembre de 2026 · Doble turno ya se puede jugar en una sala individual. El Eco repite el recorrido grabado y sostiene la placa para abrir el portón. Se detallaron el hormigón, las laderas, los materiales de gadgets y la ropa de avatares en el render compartido.
- Diciembre de 2026 · El selector de modos muestra arte de la isla, la ciudad y la lava. La Máquina de Burbujas ganó una cúpula y detalles dorados. Bandera muestra el estado de los dos equipos y comparte los marcadores de forma con Mancha Congelada. La Ranura Eco muestra una pista en los diez modos. Los próximos prototipos están en [Propuestas de jugabilidad](PROPUESTAS-JUGABILIDAD.md).

- Día 0 · Sin armas. 5 modos (Battle Royale de luz, Escondite en la ciudad, Carrera, Tesoro, Lava). Lobby con avatar en 3D. Tienda con 120 avatares y 4 exclusivos de cofres. Ciudad nueva de 81 manzanas. Casas con alero, macetas y buzón. Mansión con dinteles, faroles, topiarios y frontis.
- Día 1 · Veredas de baldosas con cordón y cuneta, rejillas, tapas de alcantarilla, 162 semáforos y carteles con el nombre de las 20 calles. Hora del día en el lobby (mañana, mediodía, atardecer). Casas con garage y auto, y casas de dos pisos con escalera y dormitorio arriba (los Ecos suben a esconderse). Escondite: tecla H para silbar (+15 monedas, los buscadores te oyen y el silbido aparece en el mapa).
- Día 2 · Olas de espuma que llegan a la orilla y reflejos más suaves. Lava con aire que tiembla por el calor, brasas que suben y humo. Flores silvestres en manchones y matas secas en el pasto; huellas de ruedas en los caminos de tierra. Patios traseros con cerco de madera y puerta, parrilla de ladrillo, pileta de lona o tendedero con ropa (90 en la isla). Carrera: segunda pista, Vuelta a la Ciudad (46 aros), y fantasma con tu mejor tiempo en cada pista.
- Día 3 · Sombra de contacto bajo cada personaje (se achica al saltar o volar) y reflejo que recorre los avatares de metal y oro. Jardín trasero de la mansión con pileta de verdad, reposeras y sombrilla, y quincho con parrilla, mesa y guirnalda de luces. Sótano con bodega (barricas, botellas, cofre) y pasadizo secreto detrás de un estante de vinos que sale al quincho; se baja por una escalera exterior y los Ecos se esconden ahí. Tesoro: mapa con 3 pistas (pergaminos con luz dorada), círculo de búsqueda en el minimapa y una X para cavar con E: cofre legendario, +100 monedas. Seis Ecos también lo buscan.
- Día 4 · Color por modo con viñeta suave (frío en Escondite, cálido en Lava, dorado en Tesoro, vivo en Carrera) que cambia de a poco. Mansión: escalera imperial (un tramo al descanso y dos que vuelven), galería de doble altura con baranda, araña de cristal con velas, 16 cuadros originales con luz propia y terraza en el techo (pérgola con sillones y guirnalda, mesa con sombrilla, reposeras, macetones, catalejo y balaustrada) con escalera desde el hall alto. Lava: 34 balsas de roca que flotan, te llevan con la corriente y se hunden con el tiempo; del cielo bajan balsas con globos y cajas con paracaídas (burbuja, jetpack, resorte, garfio o alas), con aviso en el piso y en el minimapa.
- Día 5 · Árboles lejanos como impostores (fotos de los árboles reales que miran a la cámara) por celdas de 90 m; se ve más lejos (menos niebla y más distancia de dibujo según la calidad). Casas: baño (ducha, inodoro, lavatorio con espejo, toallero) en la planta alta y en suite en algunas plantas bajas, cuarto de chicos (cucheta, escritorio, caja de juguetes, pósters, puf) y estudio (bibliotecas, escritorio, archivero, sillón, globo terráqueo), lámparas de techo en cada ambiente. Nueva hora «Noche»: luna, estrellas, ventanas prendidas, faroles con luz en la vereda. Lobby con cuatro amigos Eco bailando y pestaña Emotes en la tienda: 12 emotes (uno gratis, el resto con monedas) que se usan con la tecla B; los Ecos festejan cuando ganan algo.
- Día 6 · Controles táctiles: joystick que aparece donde apoyás el pulgar izquierdo (hasta el borde para correr), deslizar a la derecha para mirar, botones de Saltar, Usar, Abrir/tomar, Eco y emote, Silbar en Escondite, Pared y Rampa en Lava, mapa y pausa; los objetos de abajo se eligen tocándolos y el panel de materiales cambia al tocarlo. En el celu el menú y el HUD se achican, pide girar la pantalla si está vertical y entra en pantalla completa al jugar (se puede forzar con ?tactil=1). Realismo: el mar ya no muestra la grilla repetida (ondas regulares solo de cerca, ruido suave de lejos y profundidad sin escalones en la costa) y las calles tienen asfalto con grano, parches, grietas y manchas.
- Día 7 · Balance con partidas completas simuladas de los 5 modos. Carrera: los Ecos se trababan contra casas y patios y solo terminaban 37 de 99; ahora esquivan obstáculos sin cambiar de lado a cada rato, los aros se pasan aunque vayas un poco más alto o más bajo, y si pasan 16 s sin pasar un aro vuelven a la pista (vos también, con R o el botón «Volver a pista»). El circuito de la isla es más corto (32 aros): terminan 98 de 99, el primero en unos 3,5 minutos; en la ciudad terminan todos en 3. Lava: antes tapaba toda la isla en los últimos segundos; ahora sube hasta medio metro debajo de la cima más alta, avisa cuando llega arriba, y los Ecos saltan a balsas cercanas cuando la lava los alcanza. Premios revisados (entre 50 y 400 monedas por partida más lo que juntes): un avatar común sale con una partida y uno Ultra con unas 10-15. Textos de los modos actualizados con lo nuevo de la semana y README con el link de Vercel.
