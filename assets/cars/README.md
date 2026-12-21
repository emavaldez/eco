# Litoral GT

`litoral.glb` es un modelo original creado para Ecojuego. La carrocería, la cabina, las llantas y las ópticas se modelaron por secciones y curvas paramétricas. Los materiales PBR usan colores por vértice. El archivo es autónomo y no contiene mallas, imágenes, marcas ni texturas de terceros.

El modelo sigue el eje longitudinal +X con +Y hacia arriba. El origen está en el suelo entre los ejes. Los dos niveles de detalle están superpuestos en la escena glTF para compartir el origen. Para inspeccionar el modelo en un editor, ocultá los nodos del otro nivel.

| Nodos | Triángulos | Uso |
| --- | ---: | --- |
| `Near_*` | 36.502 | A corta distancia. Barniz, molduras, cristales, goma, aleación y ópticas. |
| `Far_*` | 2.026 | A distancia. Pintura y detalles opacos simplificados. |

`litoral.js` instancia las piezas visibles de cada nivel. Al acercarse la carrocería detallada entra a 17 m. Al alejarse pasa al modelo simplificado a 20 m. `Paint` y `PaintFar` reciben el color de cada auto. El desgaste está en los colores por vértice y se conserva entre niveles. Las colisiones y la recolección siguen a cargo de los sólidos del juego.

## Regeneración

El juego carga el archivo ya compilado. Para modificarlo editá `generar_litoral.py` y ejecutá estos comandos desde la raíz del proyecto. El generador reemplaza el GLB situado junto al script. Se verificó la reproducción con Python 3.14.4 y NumPy 2.4.4.

```sh
python3 -m venv /tmp/eco-litoral-env
/tmp/eco-litoral-env/bin/python -m pip install numpy==2.4.4
/tmp/eco-litoral-env/bin/python assets/cars/generar_litoral.py
shasum -a 256 assets/cars/litoral.glb
```

El SHA-256 verificado es `4c58aec3cb46e5c5b903b2aedc1d28403908c4e5b2cf0f7479ef4394a292ce84`. Las bibliotecas matemáticas de otra plataforma podrían redondear los cálculos de normales de manera diferente.

La sombra de contacto se genera en `litoral.js`. Comparte una textura entre las instancias cercanas y suma dos triángulos por vehículo.

## Prueba en partida

Se comparó el sedán blanco de Caza del Tesoro desde una cámara fija a 1,65 m. Se mantuvo el mismo encuadre y se revisó el resultado al mediodía y al atardecer con el HUD de partida. Para medir el costo del activo se alternaron las dos versiones del vehículo con el resto de la revisión visual en la misma rama local.

| Medición | Anterior | Actual |
| --- | ---: | ---: |
| Tamaño del GLB | 1.127.300 bytes | 1.135.640 bytes |
| Llegada al menú listo, una carga por versión | 5,90 s | 6,77 s |
| Mediana de cuadro, rango de tres corridas | 3,65–3,85 ms | 3,10–4,10 ms |
| Percentil 95, rango de tres corridas | 4,50–10,20 ms | 4,00–6,50 ms |

Navegador integrado de Codex con Chromium 159, WebGL mediante ANGLE Metal en Apple M5 Max, calidad Media, resolución 1280 × 720. Cada corrida tomó 30 muestras tras 12 cuadros de calentamiento al mediodía. Se midió el tiempo de la llamada de render y se esperó el trabajo de GPU con `gl.finish()`. La simulación quedó pausada durante la medición. La carga del menú incluye descarga de recursos, generación del mundo y trabajo del navegador. El tráfico de los bots varió entre corridas, así que los resultados ilustran esta escena y la variación observada.
