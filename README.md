# Mapa de Rutas - Sistema de Transporte Universitario (UNAH)

Visualización web interactiva de las rutas del Sistema de Transporte Universitario (PUM) de la Universidad Nacional Autónoma de Honduras (UNAH) en Ciudad Universitaria (Tegucigalpa, Distrito Central), incluyendo paradas, cobertura territorial por barrios y colonias e isócronas de accesibilidad a pie.

**Ver mapa en vivo:** [https://andurayb10.github.io/Mapa_UNAH/](https://andurayb10.github.io/Mapa_UNAH/)

## Características principales

* **Exploración de la red completa o por ruta individual:** permite visualizar las 15 rutas en conjunto (204.83 km totales) o filtrar cada ruta de forma independiente con ajuste automático de encuadre (`fitBounds`).
* **Cobertura de barrios y colonias:** muestra las 791 colonias del Distrito Central y resalta las 250 colonias únicas atendidas (31.61% de cobertura territorial), además del detalle de colonias visitadas por cada ruta.
* **Paradas georreferenciadas:** visualización de paradas con información emergente (*tooltip* y *popup*) sobre su ubicación, descripción y distancia a la línea de ruta.
* **Isócronas de accesibilidad a pie:** análisis espacial de cobertura peatonal a 15, 30 y 60 minutos (individuales o acumuladas) con cálculo de área en km².
* **Mapas base intercambiables:** soporte para estilos OpenFreeMap Positron, Liberty y Bright.
* **Indicadores clave (KPIs):** resumen dinámico de longitud de recorrido, colonias atendidas, matrícula de Ciudad Universitaria (46,093 estudiantes, III PAC 2026), usuarios aproximados (~20,000) y cobertura estudiantil (43.4%).

## Tecnologías utilizadas

* **HTML5 / CSS3 / JavaScript (Vanilla):** aplicación autocontenida en un solo archivo (`index.html`) sin dependencias de servidor (*backend*).
* **MapLibre GL JS:** renderizado vectorial interactivo, filtrado dinámico de capas GeoJSON, *popups* y controles de navegación.
* **OpenFreeMap:** teselas vectoriales para los estilos de mapa base.
* **GitHub Pages:** alojamiento y despliegue estático.

## Estructura del repositorio

```text
Mapa_UNAH/
├── index.html   # Aplicación web completa (interfaz, estilos, lógica y capas GeoJSON)
└── README.md    # Documentación del proyecto
