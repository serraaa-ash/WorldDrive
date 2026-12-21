# WorldDrive

Simulador de conducción en el navegador por calles reales de cualquier sitio del mundo (las de España salen primero en el buscador). Las fachadas son las de Google (Photorealistic 3D Tiles) y las calles, semáforos, límites y edificios salen de OpenStreetMap.

## Cómo se juega

- **Elige vehículo en el garaje:** baja por la portada hasta el garaje y elige entre Audi RS6, Fórmula 1, Yamaha TMAX, Honda Africa Twin, Yamaha R1, Yamaha YZ450F y Honda CR. Dentro del juego cambias con la tecla V.
- **Mando:** funciona con mandos de PS4, PS5 y Xbox (y cualquiera compatible). En Ajustes (Esc o el botón Options/Menú) sale el esquema del mando conectado, y los menús se manejan con la cruceta, ✕/A para pulsar y ○/B para volver.
- **Línea guía:** al marcar un destino en el mapa aparece una línea en la calzada: azul normalmente, amarilla si vas algo rápido para la próxima curva y roja si vas demasiado rápido.
- **Elige la calle:** escríbela en el buscador de la pantalla de inicio. Si hay varias ciudades con una calle así, sale la lista y eliges dónde empezar. El juego descarga en ese momento las calles, semáforos, edificios y árboles de 1,2 km a la redonda (puede tardar de 10 segundos a un minuto según la zona y la conexión).
- **Recientes:** el botón «Recientes» enseña las calles que has elegido antes (las 15 últimas), para volver a empezar en ellas sin buscar.
- **Marcas y rutas:** en el mapa grande, clic para poner una marca; la ruta por carretera se dibuja en el minimapa y en el mapa (dentro de la zona cargada la calcula el juego; fuera, el servicio OSRM de OpenStreetMap). El botón «Ir a la marca» te teletransporta allí.
- **GPS de todo el mundo:** el minimapa y el mapa grande (tecla P) usan un mapa por imágenes, así que funcionan en cualquier sitio. En el mapa grande la rueda del ratón aleja hasta ver el país entero.
- Fuera de la zona cargada puedes seguir conduciendo, pero ahí no hay tráfico, semáforos ni multas, y los edificios no paran el coche.

Necesita internet: la ciudad 3D, el buscador, la descarga de calles y el mapa del GPS vienen de la red.

## Jugar online

https://serraaa-ash.github.io/WorldDrive/ — no hace falta instalar nada.

## Archivos

- `src/inicio.js`: pantalla de inicio, buscador de calles y recientes.
- `src/mando.js`, `src/mando-menu.js`: esquemas del mando para Ajustes y manejo de los menús con el mando.
- `src/portada.js`: portada del menú (garaje en 3D con el vehículo elegido, scroll suave con Lenis y animaciones con GSAP).
- `src/osm-vivo.js`: búsqueda (Nominatim), descarga de la zona (Overpass), altura del terreno (Open-Meteo) y conversión de OpenStreetMap a datos del juego.
- `src/juego.js`: el juego.
- `src/coche-rs6.js`, `public/modelos/`: modelos 3D de los vehículos.
- `src/piloto.js`: el piloto, colocado en cada vehículo con cinemática inversa (manos al volante o al manillar, pies a los pedales).
- `public/sonidos/`: grabaciones de los motores (`rs6.mp3`, `f1.mp3`, `tmax.mp3`, `deportiva.mp3` para la Africa Twin y la R1, `cross.mp3` para las de cross). Si falta alguna, ese vehículo usa el motor sintetizado.

## Créditos

Proyecto personal, sin uso comercial (el modelo del Audi tiene licencia no comercial).


- Imágenes 3D © Google.
- Calles y datos del mapa © colaboradores de OpenStreetMap (ODbL). Búsqueda con Nominatim y descarga con Overpass API.
- Mapa del GPS: teselas de openstreetmap.org (© colaboradores de OpenStreetMap), oscurecidas en el juego.
- Altura del terreno: Open-Meteo. Rutas largas: OSRM (router.project-osrm.org).
- Modelo «tmax turbo 530» de Ritowelchapio (Sketchfab), licencia CC BY 4.0, recoloreado en negro.
- Modelo «2023 Honda CRF1100L Africa Twin» de VTX (Sketchfab), licencia CC BY-NC-SA 4.0 (repintada en azul).
- Modelo «2022 Yamaha R1» de Hari (Sketchfab), licencia estándar de Sketchfab.
- Modelo «2026 Yamaha YZ450F» de Res1n (Sketchfab), licencia CC BY 4.0.
- Modelo «MOTO» (Honda CR de cross) de Gianmarco.Caruso1 (Sketchfab), licencia CC BY 4.0, optimizado y con los detalles rojos en azul.
- Modelo «2020 ABT Sportline Audi RS6-R» de Ddiaz Design (Sketchfab), licencia CC BY-NC-SA 4.0 (sin uso comercial), repintado en negro mate.
- Modelo «Mercedes W13 Concept F1» de vecarz (Sketchfab), licencia CC BY 4.0.
- Modelo «Race Car Driver - Low Poly» de tomkart (Sketchfab), licencia CC BY 4.0, recoloreado en negro y azul eléctrico y articulado por código para cada vehículo.
