# Litoral GT

`litoral.glb` es un modelo original creado para Ecojuego. La carrocería, la cabina, las llantas y las ópticas se modelaron por secciones y curvas paramétricas. Los materiales PBR usan colores por vértice. El archivo es autónomo y no contiene mallas, imágenes, marcas ni texturas de terceros.

El modelo sigue el eje longitudinal +X con +Y hacia arriba. El origen está en el suelo entre los ejes. Los dos niveles de detalle están superpuestos en la escena glTF para compartir el origen. Para inspeccionar el modelo en un editor, ocultá los nodos del otro nivel.

| Nodos | Triángulos | Uso |
| --- | ---: | --- |
| `Near_*` | 36.286 | Hasta 18 m. Pintura, molduras, cristales, aleación y ópticas. |
| `Far_*` | 2.026 | Desde 18 m. Pintura y detalles opacos simplificados. |

`litoral.js` instancia las piezas visibles de cada nivel. El material `Paint` recibe el color de cada auto. Las colisiones y la recolección siguen a cargo de los sólidos del juego.

## Regeneración

El juego carga el archivo ya compilado. Para modificarlo editá `generar_litoral.py` y ejecutá estos comandos desde la raíz del proyecto. El generador reemplaza el GLB situado junto al script. Se verificó la reproducción con Python 3.14.4 y NumPy 2.4.4.

```sh
python3 -m venv /tmp/eco-litoral-env
/tmp/eco-litoral-env/bin/python -m pip install numpy==2.4.4
/tmp/eco-litoral-env/bin/python assets/cars/generar_litoral.py
shasum -a 256 assets/cars/litoral.glb
```

El SHA-256 verificado es `2cfcf9baf3726e94f63f18454575e259c8aa0a967d8faaee5547a645de9a6def`. Las bibliotecas matemáticas de otra plataforma podrían redondear los cálculos de normales de manera diferente.

La sombra de contacto se genera en `litoral.js`. Comparte una textura entre las instancias cercanas y suma dos triángulos por vehículo.
