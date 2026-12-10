# Map-engine worked examples

These are **design examples**, not installed plugin features or complete production adapters. Read the [contract](architecture.md) and [migration gates](migration-plan.md) first. Examples target the researched Leaflet `2.0.0-beta.4` and MapLibre GL JS `6.18.0` APIs; recheck them when changing versions.

Package imports below assume an isolated ESM prototype with exact dependencies and its own build configuration. CSS and matching library/worker assets must be loaded locally. The existing plugin's CommonJS compilation does not supply this setup automatically. No dependency installation is required to read the proposal.

## 1. Convert existing route lines without losing segment boundaries

This helper receives `response.track` after envelope/structure validation. It produces the route geometry part of the proposed scene. Endpoint/waypoint conversion, accepted-geometry bounds and profile normalization are separate functions. The example rejects a malformed line instead of joining across a bad point.

```javascript
export function isDisplayCoordinateValid(coordinate) {
	if (!coordinate) {
		return false;
	}

	const hasFiniteValues = Number.isFinite(coordinate.lat)
		&& Number.isFinite(coordinate.lng);
	const isWithinAbsoluteRange = Math.abs(coordinate.lat) <= 90
		&& Math.abs(coordinate.lng) <= 180;
	return hasFiniteValues && isWithinAbsoluteRange;
}

export function normalizeRouteLines(track) {
	const features = [];

	track.route.parts.forEach((part, partIndex) => {
		part.lines.forEach((line, lineIndex) => {
			const coordinates = line.trackPoints.map(point => {
				const coordinate = point.coordinate;
				if (!isDisplayCoordinateValid(coordinate)) {
					throw new Error(`Invalid coordinate in part ${partIndex}, line ${lineIndex}`);
				}

				// GeoJSON uses longitude first; elevation stays in the profile data.
				return [coordinate.lng, coordinate.lat];
			});

			if (coordinates.length < 2) {
				return;
			}

			features.push({
				type: 'Feature',
				id: `route-part-${partIndex}-line-${lineIndex}`,
				properties: {partIndex, lineIndex},
				geometry: {type: 'LineString', coordinates}
			});
		});
	});

	return {type: 'FeatureCollection', features};
}
```

Two input lines produce two features, even if their endpoints are close. A coordinate such as `{lat: 45.7, lng: 24.6}` becomes `[24.6, 45.7]`. The geometry is 2D intentionally. Before treating this as a full normalizer, add antimeridian splitting, point-only behavior, diagnostics and the validation policy described in the architecture. [GeoJSON positions and LineStrings](https://datatracker.ietf.org/doc/html/rfc7946#section-3.1.1) define the coordinate order and minimum two-position line.

## 2. Leaflet 2 rendering inside an adapter

This sketch renders a normalized scene using one prepared raster template. A complete adapter also owns replacement, highlighting, events, fullscreen behavior and shared controls. Multiple raster URLs/subdomain selection belong in the provider resolver; this example selects the first resolved URL.

```javascript
import {LeafletMap, TileLayer, GeoJSON, Marker, ScaleControl} from 'leaflet';

export function mountLeafletScene(container, scene, raster, attributionHtml) {
	const map = new LeafletMap(container).setView([0, 0], 2);

	try {
		new TileLayer(raster.tiles[0], {
			tileSize: raster.tileSize,
			minZoom: raster.minZoom,
			maxZoom: raster.maxZoom,
			tms: raster.scheme === 'tms',
			attribution: attributionHtml
		}).addTo(map);

		new GeoJSON(scene.route, {
			style: {color: scene.routeColor, weight: scene.routeWidth}
		}).addTo(map);

		for (const point of scene.points) {
			// Leaflet coordinate shorthand is latitude first.
			new Marker([point.coordinate.lat, point.coordinate.lng], {
				title: point.label
			}).addTo(map);
		}

		new ScaleControl({imperial: false, metric: true}).addTo(map);
		if (scene.bounds) {
			map.fitBounds([
				[scene.bounds.south, scene.bounds.west],
				[scene.bounds.north, scene.bounds.east]
			], {padding: [24, 24], maxZoom: 16});
		}
	} catch (error) {
		map.remove();
		throw error;
	}

	let destroyed = false;
	return function destroy() {
		if (!destroyed) {
			destroyed = true;
			map.remove();
		}
	};
}
```

`attributionHtml` must be produced from validated provider data using DOM/text construction, not arbitrary route text. The default markers above demonstrate placement; production must preserve the distinct start/end icons and accessible labels. `GeoJSON` consumes `[lng, lat]` directly: do not reverse coordinates before passing GeoJSON to Leaflet.

API references: [Leaflet GeoJSON](https://leafletjs.com/reference.html#geojson), [markers](https://leafletjs.com/reference.html#marker), [tile layers](https://leafletjs.com/reference.html#tilelayer), [scale control](https://leafletjs.com/reference.html#scalecontrol). The research baseline is beta.4; the live reference will follow later releases.

## 3. MapLibre scene and DEM terrain

The adapter receives a validated style URL/object and an optional terrain configuration matching the proposed contract: TileJSON URL, encoding, tile size and exaggeration. These represent provider choices; they are not inferred from the GPX file. Use the same normalized scene as the Leaflet sketch.

This example includes bounded initial readiness and cleanup on failure. It still omits production behavior such as style replacement, long-lived GPU recovery, provider retry classification, icon parity and the controller's fallback policy. `onResourceError` should record/display a sanitized resource status; it must not start an unbounded engine-switch loop.

```javascript
import {Map as MapLibreMap, Marker, GPUInitializationError} from 'maplibre-gl';

function waitForMapLoad(map, signal, timeoutMs = 15000) {
	return new Promise((resolve, reject) => {
		let timer;
		let settled = false;

		function finish(error) {
			if (settled) {
				return;
			}
			settled = true;
			clearTimeout(timer);
			map.off('load', onLoad);
			map.off('error', onError);
			signal.removeEventListener('abort', onAbort);
			if (error) {
				reject(error);
			} else {
				resolve();
			}
		}

		function onLoad() {
			finish();
		}

		function onAbort() {
			finish(new DOMException('Map loading cancelled', 'AbortError'));
		}

		function onError(event) {
			if (event.error instanceof GPUInitializationError) {
				finish(event.error);
			}
		}

		map.on('load', onLoad);
		map.on('error', onError);
		signal.addEventListener('abort', onAbort, {once: true});
		timer = setTimeout(() => finish(new Error('Map initialization timed out')), timeoutMs);
		if (signal.aborted) {
			onAbort();
		}
	});
}

export async function mountMapLibreScene(container, scene, options, signal, onResourceError) {
	if (signal.aborted) {
		throw new DOMException('Map loading cancelled', 'AbortError');
	}

	// Construction can throw GPUInitializationError before a map exists.
	const map = new MapLibreMap({
		container,
		style: options.style,
		center: [0, 0],
		zoom: 2,
		pitch: 0,
		bearing: 0
	});
	const markers = [];
	let destroyed = false;

	function destroy() {
		if (destroyed) {
			return;
		}
		destroyed = true;
		map.off('error', onResourceError);
		markers.forEach(marker => marker.remove());
		map.remove();
	}

	try {
		map.on('error', onResourceError);
		await waitForMapLoad(map, signal);
		if (signal.aborted) {
			throw new DOMException('Map loading cancelled', 'AbortError');
		}

		map.addSource('wpts-route', {type: 'geojson', data: scene.route});
		map.addLayer({
			id: 'wpts-route-line',
			type: 'line',
			source: 'wpts-route',
			layout: {'line-cap': 'round', 'line-join': 'round'},
			paint: {'line-color': scene.routeColor, 'line-width': scene.routeWidth}
		});

		for (const point of scene.points) {
			const markerElement = document.createElement('div');
			markerElement.className = 'wpts-example-map-point';
			markerElement.textContent = point.role === 'start' ? 'S' : point.role === 'end' ? 'E' : '•';
			markerElement.setAttribute('role', 'img');
			markerElement.setAttribute('aria-label', point.label);
			markers.push(new Marker({element: markerElement})
				.setLngLat([point.coordinate.lng, point.coordinate.lat])
				.addTo(map));
		}

		if (options.terrain) {
			map.addSource('wpts-terrain', {
				type: 'raster-dem',
				url: options.terrain.tileJsonUrl,
				encoding: options.terrain.encoding,
				tileSize: options.terrain.tileSize
			});
			map.setTerrain({source: 'wpts-terrain', exaggeration: options.terrain.exaggeration});
		}

		if (scene.bounds) {
			map.fitBounds([
				[scene.bounds.west, scene.bounds.south],
				[scene.bounds.east, scene.bounds.north]
			], {padding: 24, maxZoom: 16, duration: 0});
		}
		return destroy;
	} catch (error) {
		destroy();
		throw error;
	}
}
```

Supply CSS for `.wpts-example-map-point` in the isolated prototype; the marker text is deliberately plain. Start with terrain exaggeration 1. At initial load, this sketch stays north-up and unpitched. The prototype's 3D command can call `map.easeTo({pitch: 55, bearing: 15})` **inside the adapter**, with reduced-motion handling. Production should fit the route with the final terrain/camera settings and test that the route remains visible. Setting terrain configuration is not confirmation that the DEM tiles loaded successfully.

Update an existing route through the owned source's `setData` rather than repeatedly creating source IDs. MapLibre 6.18 documents a promise-returning `GeoJSONSource.setData`; do not use a legacy second `waitForCompletion` argument. Reinstall source/layer IDs after style replacement. The `wpts-*` IDs are private to one map and must be reserved against custom-style collisions.

References: [Map API](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/), [GeoJSONSource.setData](https://maplibre.org/maplibre-gl-js/docs/API/classes/GeoJSONSource/#setdata), [official terrain example](https://maplibre.org/maplibre-gl-js/docs/examples/3d-terrain/), [GPU failure handling](https://maplibre.org/maplibre-gl-js/docs/examples/check-if-webgl-is-supported/). Use a separate DEM source for optional hillshade, as the terrain example demonstrates; hillshade is not required for the initial terrain feature.

## 4. Module assets through WordPress

This is an **alternative registration sketch for a fully modular client**, not an instruction to replace the current frontend bootstrap immediately. Invoke it from the appropriate enqueue path only when a viewer/editor requires these assets. URLs below describe proposed generated outputs; those files do not exist yet.

```php
function wpts_register_map_modules(string $assetsBaseUrl): void {
	wp_register_script_module(
		'@wp-trip-summary/map-engine-leaflet',
		$assetsBaseUrl . 'leaflet-adapter.js',
		array(),
		ABP01_VERSION);

	wp_register_script_module(
		'@wp-trip-summary/map-engine-maplibre',
		$assetsBaseUrl . 'maplibre-adapter.js',
		array(),
		ABP01_VERSION);

	wp_enqueue_script_module(
		'@wp-trip-summary/map-viewer',
		$assetsBaseUrl . 'map-viewer.js',
		array(
			array('id' => '@wp-trip-summary/map-engine-leaflet', 'import' => 'dynamic'),
			array('id' => '@wp-trip-summary/map-engine-maplibre', 'import' => 'dynamic')
		),
		ABP01_VERSION);
}
```

The built viewer module would dynamically import the selected adapter by the registered identifier. Adapter output must include or correctly reference its library dependencies. These registrations do not enqueue CSS, inject JSON configuration, copy the MapLibre worker or establish the old jQuery facade's readiness; those remain separate integration responsibilities. For the first extraction, the explicit facade/import-promise approach in the [architecture](architecture.md#wordpress-modules-and-deployment) is less disruptive.

References: [wp_register_script_module](https://developer.wordpress.org/reference/functions/wp_register_script_module/), [wp_enqueue_script_module](https://developer.wordpress.org/reference/functions/wp_enqueue_script_module/), [WP_Script_Modules::register](https://developer.wordpress.org/reference/classes/wp_script_modules/register/).

## 5. Profile interaction without a native map dependency

The shared profile presenter keeps its existing unit labels and selects a coordinate from `profile.profile[index].coord`. Its controller callback follows this sequence:

```text
profile selection -> controller cancels previous reveal timer
                  -> engine.setHighlight({lng, lat})
                  -> controller schedules engine.reveal({lng, lat})

profile leave/hide -> cancel reveal timer -> engine.setHighlight(null)
controller destroy -> unsubscribe presenter -> cancel timer -> destroy engine
```

The presenter receives a callback, not a Leaflet control or MapLibre instance. The controller owns the current engine, so the callback automatically targets a fallback renderer. It checks the controller generation before running a delayed reveal. Keyboard/touch selection uses the same path as mouse hover. The scene's line may be simplified or split; the profile coordinate remains the source for its marker.

## Example verification scope

Checks performed for this documentation revision: the self-contained contract passed strict TypeScript checking with the available compiler (7.0.2); all three JavaScript blocks passed `node --check`; the PHP block passed `php -l`; the normalizer passed checks for coordinate order, segmentation, stable IDs, invalid/boundary coordinates, short lines and input immutability. Relative documentation links resolve. Temporary check files remain under ignored `build/map-engine-analysis/`.

The engine sketches still require pinned packages, served CSS/worker assets, approved provider data and a browser to establish runtime compatibility. No engine package was installed or browser prototype run for this analysis. Syntax validation does not establish that compatibility.
