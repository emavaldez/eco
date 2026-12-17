# ECO · Qué probar en la próxima versión

**Modo Eco ya tiene diez misiones individuales.** La primera se llama Doble turno. Las misiones siguientes agregan desvíos, saltos, sensores dobles y ventanas más cortas de apertura. La copia también está presente en los diez modos competitivos y todavía puede tener una ayuda más específica en cada uno.

Revisión de las reglas en `main.js`, los controles de `README.md` y el plan de pruebas de `ROADMAP.md`. No hubo partidas observadas con jugadores. Los tiempos calculados salen de las reglas. Los demás valores son puntos de partida para probar. Esta revisión distingue los cambios que ya están en el código local de las propuestas pendientes.

## Prioridad 0 · Que la pantalla y el resultado sean confiables

| Caso | Qué pasa hoy | Cambio y prueba de aceptación |
| --- | --- | --- |
| Ranura Eco | **Pistas corregidas.** `ECO_HINT` ya tiene diez entradas. Con carga completa, Corona, Mancha, Papa, Bandera y Estrellas todavía reciben el mismo ayudante que busca monedas durante 18 s. | Al iniciar cada modo, probar G y el botón Eco al 0 % y al 100 %. Separar la instrucción para cargar del efecto al activar. Ningún mensaje vacío ni promesa de una acción que el ayudante todavía no hace. |
| Atrapá la Bandera | **Estados corregidos.** `updateHUD` ya informa por separado si cada bandera está en base, suelta o en manos de alguien. Todavía falta indicar cuánto tarda en volver. `updateBandera` permite anotar aunque falte la propia, pese al comentario del código. | Mantener la regla ágil que ya funciona. Agregar «Tuya · suelta, vuelve en 8 s» con el tiempo real de `F.dropT`. Verificar los dos robos simultáneos, devolución manual, vencimiento y punto con la propia ausente. |
| Empates en Corona, Estrellas y Tesoro | `standings` ordena por puntos y `placeOf` usa el índice. Al empatar, el orden inicial favorece a quien se creó primero, que es el jugador. | Compartir puesto contando cuántos tienen estrictamente más puntos. Con 20, 20 y 18, mostrar 1.º, 1.º y 3.º. Usar el mismo criterio en tabla, premio e historial. Si todos terminan en cero, cerrar sin ganador y dar solo el premio de participación. |
| Eliminaciones simultáneas en Papa | `updatePapa` elimina uno por uno y `knockOut` asigna puesto en cada paso. En la primera ronda, nueve jugadores salen a la vez y el primero procesado recibe el puesto 100. | Tomar la lista antes de eliminar y dar a todos el puesto siguiente al último sobreviviente, 92.º en este caso. Comprobar que al invertir la lista se conserva el premio aun cuando el grupo cruza un umbral del top 10. |

## Prioridad 1 · Que valga la pena usar tu Eco

En `thinkHelper`, el recolector busca orbes en Battle Royale o monedas. Por ejemplo, en Lluvia de Estrellas esas monedas no cuentan como estrellas. Probá los efectos de a uno, empezando por Bandera. Las pistas de la tabla son ejemplos de redacción y describen fuentes actuales de carga.

| Modo | Pista breve | Efecto propuesto con carga completa |
| --- | --- | --- |
| Bandera | «Frená al portador o recuperá tu bandera» | Tu Eco marca durante 6 s el camino hasta tu bandera suelta o, si llevás la rival, hasta tu base. Sin objetivo válido se conserva la carga. |
| Corona | «Sumá segundos en el círculo» | Durante los últimos 10 s antes de la mudanza, revela el próximo círculo. Hay que elegir el destino por adelantado y respetarlo. Activación fuera de esa ventana conserva la carga y avisa cuándo volver a probar. |
| Mancha Congelada | «Salvá a un compañero o congelá a un rival» | Tu Eco corre al aliado congelado más cercano, hasta 20 m. Lo salva únicamente al llegar. Si ya lo salvaron, busca otro una sola vez. |
| Papa | «Juntá monedas o usá gadgets» | Durante 4 s señala al receptor válido más cercano y avisa cuándo se puede pasar. Mantené el toque manual. Probar además +10 de carga por pase, con 5 s de espera entre premios. |
| Estrellas | «Juntá estrellas» | Tu Eco recoge hasta tres estrellas comunes en 10 s. Excluir la gigante y acreditar cada estrella una sola vez, sin recargar la ranura. |

En celular, reemplazá «pulsá G» y «clic» por el botón disponible. Como el clic con un gadget equipado lo activa antes que el toque, conviene que **Usar** muestre la acción real, por ejemplo «Turbo» o «Pasar». Al recibir la papa, ofrecer un acceso directo a la mano. Probar si alguien que llegó con el garfio equipado logra pasarla sin gastar el garfio por error.

### Una variante rápida para Papa Caliente

Con 100 participantes, `newPotatoRound` reparte una papa cada 12 jugadores, redondeando hacia arriba. Cada ronda dura el mayor valor entre 14 y 26 menos el número de ronda. Si llegás al final, son **31 rondas y 8 min 20 s** de reloj de juego, sin contar transiciones. Si quedás afuera, tu partida termina antes.

Probar una papa cada cinco con el mismo reloj da **16 rondas y 4 min 50 s**. El riesgo es que al inicio haya demasiados pases seguidos y al final cueste encontrar a alguien. Comparar por separado las primeras tres rondas y las últimas tres. Registrar la proporción de jugadores que recibieron una papa y lograron al menos un pase, el tiempo hasta el primer encuentro y las monedas por minuto. Si el final sigue vacío, probar una plaza como punto de reunión antes de volver a acortar el reloj.

## Prioridad 2 · Tres modos para prototipar, en orden

### 1. Doble turno · Resolvé un recorrido con tu propia copia

**Estado actual** · La primera sala jugable está en el lobby. El pabellón tiene una placa, un portón y una salida. Grabás hasta 12 s a partir del primer movimiento. Quedate 5 s sobre la placa para dar paso al Eco. El cruce se puede repetir sin borrar la grabación. G, R o el botón Reiniciar vuelven a grabar. El prototipo no participa en premios ni ranking.

**Ampliación propuesta**

**Isla, individual, 3 salas cortas, sin eliminación.** En la primera vuelta corrés por una pasarela y pisás una baldosa. Al reiniciar, tu Eco repite esos 12 s. Mientras él mantiene la baldosa activa, vos cruzás por la otra pasarela y atravesás la puerta. Una cuenta regresiva muestra cuánto falta para que tu copia levante el pie.

- Primera sala sin gadgets. La segunda agrega un resorte para llegar a tiempo. En la tercera elegís qué ruta grabar y cuál recorrer vos. G o Eco vuelve a grabar y reinicia solo la sala actual.
- Reutilizar la reproducción del fantasma de Carrera. Grabar también los intervalos de contacto con la baldosa para que la apertura sea idéntica con distintas tasas de cuadros. Mostrar la trayectoria antes de repetirla. Si la puerta se cierra cuando estás cruzando, dejarte terminar de pasar.
- Primer prototipo con una puerta y dos caminos al aire libre, sin IA, persistencia ni ranking. Si al menos 4 de 5 personas resuelven la primera sala en tres intentos sin explicación oral, avanzar a la segunda. Si esperan inmóviles frente a la puerta, revisar cómo se enseña a grabar.

### 2. Postas de barrio · Elegí dónde hacer el relevo

**Ciudad, cuatro equipos de cuatro, tres tramos por equipo y un relevo de reserva.** Para el primer ensayo, vos y 15 Ecos. Cada equipo lleva una luz a través de tres plazas en orden. Al entrar en una plaza, elegís a cuál de dos compañeros cercanos pasársela con la mano. Uno sigue la calle con turbo y el otro toma un atajo con resorte. Cada receptor puede correr un solo tramo. G marca la próxima zona de entrega.

- Mientras otro lleva la luz, adelantate a la siguiente plaza y activá una pista de impulso para tu equipo. Gana quien completa primero el circuito. A los 3 minutos decide el último control alcanzado y luego la distancia a la meta.
- Reusar aros, pistas y seguimiento del portador de Bandera. Limitar la primera versión a cruces abiertos. Si en 5 s no llega ningún receptor, acercar al suplente a una marca segura y permitirle repetir tramo.
- Medir esperas y tiempo sin una acción útil. Si más de una de cada diez entregas necesita suplente, corregir la ruta de los Ecos antes de sumar equipos.

### 3. La ciudad se enciende · Cooperá para iluminar las calles

**Ciudad de noche, vos y tres Ecos, 3 minutos.** Hay tres faroles apagados y dos placas junto a cada uno. Para encenderlo, dos integrantes deben ocupar placas distintas durante 3 s. Marcá una placa con la mano para pedir ayuda. G deja una copia tuya quieta 6 s. El equipo gana al encender los tres faroles, en cualquier orden.

- La decisión es dividirse en dos parejas o usar la copia para resolver un farol por tu cuenta. Cada Eco confirma el pedido con un emote. Reservar una placa por personaje para evitar que todos persigan la misma.
- Reutilizar calles, luces y temporizadores de zona. Indicar cada farol con número e icono además del color. Mantener visibles las placas incluso con calidad baja.
- Probar un solo cruce antes de hacer el barrio entero. Medir pedidos atendidos en 8 s y cuántas partidas se resuelven sin intervención humana. Si los Ecos hacen todo solos, reservar al jugador la elección del siguiente farol.

## Cómo decidir qué queda

1. Ampliar la prueba de 60 s de la hoja de ruta a los diez identificadores de `startMatch`. A los cinco originales se suman `corona`, `congelados`, `papa`, `bandera` y `estrellas`. Probar también el cierre de cada modo, la recompensa y la vuelta al lobby. Para casos de carga usar `window.__eco.ecoFull()` y `window.__eco.key('KeyG')`.
2. Repetir las tareas de interacción con teclado y con `?tactil=1`. Para evaluar los controles con ambos pulgares hace falta además un celular real. Para rendimiento, comparar tiempos de cuadro en calidad media sobre el mismo recorrido. `step()` acelera la simulación y `measure()` informa llamadas y triángulos, ninguno mide por sí solo la fluidez percibida.
3. Mantener los prototipos fuera del ranking semanal hasta definir cómo comparar tiempos, aportes cooperativos y puestos. Usar un registro local de pruebas. Revisar la mediana de monedas por minuto por modo antes de fijar premios, en especial si se puede reiniciar una sala en segundos.
