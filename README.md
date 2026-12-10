# WorldDrive

Simulador de conducción en el navegador por calles reales de cualquier sitio del mundo (las de España salen primero en el buscador). Las fachadas son las de Google (Photorealistic 3D Tiles) y las calles, semáforos, límites y edificios salen de OpenStreetMap.

## Cómo se juega

- **Elige la calle:** escríbela en el buscador de la pantalla de inicio. Si hay varias ciudades con una calle así, sale la lista y eliges dónde empezar. El juego descarga en ese momento las calles, semáforos, edificios y árboles de 1,2 km a la redonda (puede tardar de 10 segundos a un minuto según la zona y la conexión).
- **Recientes:** el botón «Recientes» enseña las calles que has elegido antes (las 15 últimas), para volver a empezar en ellas sin buscar.
- **Marcas y rutas:** en el mapa grande, clic para poner una marca; la ruta por carretera se dibuja en el minimapa y en el mapa (dentro de la zona cargada la calcula el juego; fuera, el servicio OSRM de OpenStreetMap). El botón «Ir a la marca» te teletransporta allí.
- **GPS de todo el mundo:** el minimapa y el mapa grande (tecla P) usan un mapa por imágenes, así que funcionan en cualquier sitio. En el mapa grande la rueda del ratón aleja hasta ver el país entero.
- Fuera de la zona cargada puedes seguir conduciendo, pero ahí no hay tráfico, semáforos ni multas, y los edificios no paran el coche.

Necesita internet: la ciudad 3D, el buscador, la descarga de calles y el mapa del GPS vienen de la red.

## Jugar online

https://serraaa-ash.github.io/WorldDrive/ — no hace falta instalar nada. La primera vez pega tu token de Cesium ion en la pantalla de inicio (se queda guardado en ese navegador).

## Arrancar en tu PC

- `arrancar.bat` si el ordenador tiene Node.js instalado.
- `jugar.bat` usa el Node portátil: el de esta carpeta si existe, o el de la carpeta `al-volante` de al lado.

El token de Cesium ion va en `.env` (`VITE_CESIUM_TOKEN=...`); copia `.env.example` a `.env` y pega el tuyo (es gratis en cesium.com/ion). También se puede pegar en la pantalla de inicio. El `.env` no se sube al repositorio.

Sin los .bat: `npm install --legacy-peer-deps` y `npm run dev`.

## Archivos

- `src/inicio.js`: pantalla de inicio, buscador de calles y recientes.
- `src/osm-vivo.js`: búsqueda (Nominatim), descarga de la zona (Overpass), altura del terreno (Open-Meteo) y conversión de OpenStreetMap a datos del juego.
- `src/juego.js`: el juego.
- `src/coche-rs6.js`, `public/modelos/`: modelos 3D de los vehículos.
- `public/sonidos/`: grabaciones de los motores.

## Créditos

Proyecto personal, sin uso comercial (el modelo del Audi tiene licencia no comercial).


- Imágenes 3D © Google.
- Calles y datos del mapa © colaboradores de OpenStreetMap (ODbL). Búsqueda con Nominatim y descarga con Overpass API.
- Mapa del GPS: teselas de openstreetmap.org (© colaboradores de OpenStreetMap), oscurecidas en el juego.
- Altura del terreno: Open-Meteo. Rutas largas: OSRM (router.project-osrm.org).
- Modelo «tmax turbo 530» de Ritowelchapio (Sketchfab), licencia CC BY 4.0, recoloreado en negro.
- Modelo «2022 Yamaha YZ450F» de Res1n (Sketchfab), licencia CC BY 4.0.
- Modelo «2020 ABT Sportline Audi RS6-R» de Ddiaz Design (Sketchfab), licencia CC BY-NC-SA 4.0 (sin uso comercial), repintado en negro mate.
