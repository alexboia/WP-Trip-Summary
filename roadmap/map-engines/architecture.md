# Map-engine architecture proposal

Status: draft, 2026-11-17. Names below describe proposed internal APIs, not shipped hooks or classes. Start with the [analysis](README.md).

## Responsibilities

```mermaid
flowchart TD
    Frontend[Frontend viewer] --> Facade[Existing mapTrack facade]
    Admin[Admin upload preview] --> Facade
    Facade --> Controller[MapController: lifecycle and commands]
    Controller --> Loader[TrackDataLoader: nonce and cancellation]
    Loader --> Normalizer[TrackNormalizer: validated scene]
    Normalizer --> Controller
    Profile[AltitudeProfilePresenter] -->|highlight and reveal coordinate| Controller
    Controls[Shared toolbar and fullscreen host] --> Controller
    Controller --> Adapter[MapEngine interface]
    Adapter --> Leaflet[Leaflet adapter]
    Adapter --> MapLibre[MapLibre adapter]
    Providers[Basemap and DEM configuration] --> Controller
```

| Component | Owns | Does not own |
| --- | --- | --- |
| `TrackDataLoader` | Existing endpoint, nonce, response validation, cancellation. | Native map objects or tile fetching. |
| `TrackNormalizer` | Coordinate validation, line/part boundaries, stable feature IDs, endpoints and waypoints. | PHP storage migration or display-unit conversion. |
| `MapController` | State, selected engine, initialization, retry, scene, fallback and cleanup. | Leaflet layers or MapLibre source/layer definitions. |
| `AltitudeProfilePresenter` | Chart.js instance, profile selection, labels and throttling. | Native map controls, DEM-derived statistics. |
| Shared controls | Download, recenter, profile/min-max toggles, terrain toggle and accessible feedback. | Route transport or engine internals. |
| Engine adapter | Native map, camera conversion, route rendering, markers, highlights, subscriptions and resources. | WordPress AJAX actions, application-level retry, GPX parsing. |

Initially keep `$.fn.mapTrack(opts)` as a thin facade returning `loadMap`, `destroyMap` and `forceRedraw`, with the existing callbacks and their calling context. It can translate these calls into the asynchronous controller without requiring simultaneous changes to both clients. Mark the facade as transitional; new callers use the controller directly.

Do not expose `L.Map`, `maplibregl.Map`, native layers or engine event objects through the shared contract. Adapter extensions may use native APIs internally. Avoid a generic `getNativeMap()` escape hatch in the application layer: it would recreate the dependency this refactor is intended to remove.

## Proposed minimum contract

The following TypeScript declaration is self-contained and intentionally narrower than either library. It includes the GeoJSON subset needed for route display; an implementation can substitute the standard GeoJSON package types without changing the data shape.

```typescript
export type WpTripSummaryMapEngineId = 'leaflet'|'maplibre';

export interface WpTripSummaryCoordinate {
	readonly lng: number;
	readonly lat: number;
}

export interface WpTripSummaryMapBounds {
	readonly west: number;
	readonly south: number;
	readonly east: number;
	readonly north: number;
}

export interface WpTripSummaryRouteFeature {
	readonly type: 'Feature';
	readonly id: string;
	readonly properties: {
		readonly partIndex: number;
		readonly lineIndex: number;
	};
	readonly geometry: {
		readonly type: 'LineString';
		readonly coordinates: ReadonlyArray<readonly [number, number]>;
	};
}

export interface WpTripSummaryRouteGeometry {
	readonly type: 'FeatureCollection';
	readonly features: ReadonlyArray<WpTripSummaryRouteFeature>;
}

export interface WpTripSummaryMapPoint {
	readonly id: string;
	readonly coordinate: WpTripSummaryCoordinate;
	readonly role: 'start'|'end'|'waypoint';
	readonly label: string;
}

export interface WpTripSummaryMapScene {
	readonly route: WpTripSummaryRouteGeometry;
	readonly points: ReadonlyArray<WpTripSummaryMapPoint>;
	readonly bounds: WpTripSummaryMapBounds|null;
	readonly routeColor: string;
	readonly routeWidth: number;
}

export interface WpTripSummaryRasterBasemap {
	readonly kind: 'raster';
	readonly id: string;
	readonly tiles: ReadonlyArray<string>;
	readonly tileSize: number;
	readonly minZoom: number;
	readonly maxZoom: number;
	readonly scheme: 'xyz'|'tms';
	readonly attributionText: string;
	readonly attributionUrl: string|null;
}

export interface WpTripSummaryStyleBasemap {
	readonly kind: 'style';
	readonly id: string;
	readonly styleUrl: string;
}

export type WpTripSummaryBasemap =
	WpTripSummaryRasterBasemap|WpTripSummaryStyleBasemap;

export interface WpTripSummaryTerrainConfiguration {
	readonly tileJsonUrl: string;
	readonly encoding: 'mapbox'|'terrarium';
	readonly tileSize: number;
	readonly exaggeration: number;
}

export interface WpTripSummaryMapCapabilities {
	readonly rasterBasemap: boolean;
	readonly styleBasemap: boolean;
	readonly pitchAndBearing: boolean;
	readonly magnifier: boolean;
}

export interface WpTripSummaryMapCamera {
	readonly center: WpTripSummaryCoordinate;
	readonly metersPerPixel: number;
	readonly bearing: number;
	readonly pitch: number;
}

export interface WpTripSummaryTerrainController {
	setTerrain(configuration: WpTripSummaryTerrainConfiguration|null): Promise<void>;
}

export interface WpTripSummaryMapMountOptions {
	readonly container: HTMLElement;
	readonly basemap: WpTripSummaryBasemap;
	readonly signal: AbortSignal;
}

export interface WpTripSummaryMapEngine {
	readonly id: WpTripSummaryMapEngineId;
	readonly capabilities: WpTripSummaryMapCapabilities;
	readonly terrain: WpTripSummaryTerrainController|null;
	mount(options: WpTripSummaryMapMountOptions): Promise<void>;
	setScene(scene: WpTripSummaryMapScene): Promise<void>;
	fitBounds(bounds: WpTripSummaryMapBounds, paddingPixels: number): void;
	getCamera(): WpTripSummaryMapCamera;
	setCamera(camera: WpTripSummaryMapCamera): void;
	setHighlight(coordinate: WpTripSummaryCoordinate|null): void;
	reveal(coordinate: WpTripSummaryCoordinate): void;
	resize(): void;
	destroy(): void;
}
```

Contract details:

- Factory/registry: creates an adapter by engine ID. The temporary legacy Leaflet implementation and the Leaflet 2 implementation are alternative implementations of the `leaflet` entry, not two permanent user-facing engines.
- `mount` resolves when the native map/style is usable for scene attachment, not when every visible tile or DEM tile has downloaded. Fatal initialization, timeout and abort reject. `setScene` waits for owned route data to be attached; it does not wait indefinitely for network idleness.
- Operations other than `destroy` require a mounted engine. The controller queues/coalesces work before readiness; adapters reject invalid use rather than silently accepting it.
- `setScene` replaces owned route/point content with stable IDs. Empty input removes it. `setHighlight(null)` removes the temporary marker. No extra source/layer is accumulated on each profile hover.
- `reveal` pans only if needed, using the rendered viewport rather than blindly trusting a geographic bounding rectangle under pitch. It must account for overlay padding and avoid a camera jump on every hover.
- `resize` follows container size changes/tab activation. `destroy` is idempotent and cancels native listeners, markers, controls and pending adapter work, even after partial initialization.
- A missing `terrain` controller means terrain is unsupported. Presence means the renderer can attempt terrain, not that a provider is reachable. A failed enable operation leaves the last usable 2D scene available and reports the failure.
- `setTerrain(null)` disables terrain without losing the configured provider. Invalid values, unsupported basemaps and nonzero pitch on Leaflet are explicit errors; the controller deliberately adapts camera state during fallback.
- Camera scale is expressed as local ground meters per CSS pixel at the center for an unpitched view. Native zoom numbers are not portable: tile size and renderer conventions differ. On fallback, preserve center/scale where possible and reset pitch/bearing deliberately. For an initial route view, fitting shared bounds is simpler and more reliable.
- Add a typed event subscription contract when interactions require it: initially `cameraChanged`, `waypointSelected`, `resourceError` and `contextLost`. Return an unsubscribe function, use plugin IDs/coordinates, and never forward native event objects. Their final payloads remain a prototype design task.

## Data normalization

Preserve the endpoint's `success`, `track`, `profile` and `info` envelope. Normalize `track.route.parts[].lines[].trackPoints[].coordinate` into one line feature per continuous line. Preserve part/line identity; never join disconnected pieces into a single polyline. Keep `track.route.waypoints`, `track.start` and `track.end` as separate point roles.

Use named `{lng, lat}` objects at application boundaries. Only GeoJSON and adapter calls use tuples. GeoJSON uses longitude first, while Leaflet's `LatLng` and coordinate shorthand use latitude first; the conversion belongs in one tested place. See [RFC 7946 positions](https://datatracker.ietf.org/doc/html/rfc7946#section-3.1.1) and the [MapLibre Leaflet migration guide](https://maplibre.org/maplibre-gl-js/docs/guides/leaflet-migration-guide/).

Validate finite numbers and absolute WGS84 ranges. A bad interior point must cause a diagnostic plus a rejected line or split runs; filtering it out and connecting its neighbors invents geometry. Empty/single-point runs do not become invalid LineStrings. Recompute display bounds from accepted geometry. Keep point-only routes and invalid-data errors distinct.

Handle antimeridian crossings explicitly: split/unwrap display geometry and calculate the narrow view, rather than averaging the old west/east extrema. Define `west <= east` in the view-bounds contract, allowing an unwrapped east beyond 180 for a crossing; adapters translate it to their camera representation. Include ±180 and near-polar fixtures. Geographic validity up to ±90 does not imply that every latitude can be displayed by the selected Web Mercator basemap. Do not rewrite stored coordinates to satisfy a renderer.

Keep the server profile's `coord`, `displayAlt`, `displayDistance`, `heightUnit` and `distanceUnit` independently from render simplification. Hover uses the profile's coordinate; it must not assume that profile index N is vertex N in simplified GeoJSON. DEM values and exaggerated terrain heights never replace stored profile/statistical values. MapLibre's [queryTerrainElevation](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/#queryterrainelevation) reflects terrain exaggeration, another reason to keep these data flows separate.

## Lifecycle, failures and retry

Controller states: `idle -> loading-data -> mounting -> ready`; failures lead to `error`, cancellation to `idle` or `destroyed`. Destruction is terminal for that controller instance.

1. Share one in-flight load per controller. A retry first aborts the previous attempt and disposes its partially created renderer.
2. Give each attempt a generation number. Check it after every asynchronous boundary, including engine import, track fetch, map readiness and scene upload.
3. An `AbortController` cancels HTTP work where possible. Module imports cannot be cancelled; ignore a stale result and immediately dispose any resource it created.
4. Always retain the normalized scene in the controller so engine fallback or style restoration does not re-fetch protected track data unnecessarily.
5. Distinguish route transport/authentication errors, style configuration failures, tile/DEM warnings, initialization timeout and GPU failure. Tile errors must not repeatedly reinitialize the engine.
6. Bound fallback attempts: MapLibre to Leaflet at most once per attempt; no automatic oscillation. Keep retry available after a real failure.
7. On MapLibre style changes, restore owned route sources/layers, icons and terrain after the new style is usable. Use generation checks and idempotent restoration; do not stack handlers or assume custom layers survive a style replacement.

MapLibre 6.18's official [GPU error example](https://maplibre.org/maplibre-gl-js/docs/examples/check-if-webgl-is-supported/) handles `GPUInitializationError` during construction and through subsequent `error` events. Use the pinned version's behavior, not an old `supported()` snippet copied from a different major. A GPU capability probe alone is not proof that the final map will initialize.

## Settings and provider compatibility

Suggested new options, subject to implementation review:

| Option | Default/meaning |
| --- | --- |
| `mapEngine` | `leaflet`; existing sites preserve their 2D renderer. |
| `mapLibreBasemap` | Typed raster or style configuration; absent means not configured. |
| `mapTerrainProvider` | Separate TileJSON/DEM configuration; absent means terrain unavailable. |
| `mapTerrainEnabled` | `false`; do not download DEM tiles when not enabled. |
| `mapTerrainExaggeration` | `1`; validate a bounded product range before use. |

Keep `mapTileLayerUrls`, `trackLineColour`, `trackLineWeight`, download authorization and existing visibility preferences intact. An upgrade can expose a normalized raster view of the existing main tile layer without writing back a different provider or deleting old settings. The existing predefined-layer filters continue supplying raster choices; new style/terrain registries must not redefine their meaning.

Translate raster URL templates deliberately: resolve `{apiKey}` without logging it, expand supported `{s}` subdomains into concrete URLs and handle `{r}`/retina semantics explicitly. Preserve XYZ/TMS scheme, tile size, zoom bounds and attribution. Reject unknown placeholders rather than emitting broken URLs. MapLibre's [source specification](https://maplibre.org/maplibre-style-spec/sources/) defines its supported tile tokens; this is not the same templating language as Leaflet's.

The minimal contract above models terrain using an approved TileJSON URL plus explicit encoding and tile size. The adapter passes these source options to MapLibre; do not assume that a TileJSON URL alone establishes the correct DEM decoder. A provider resolver must validate these values, zoom/coverage and attribution. Initially accept `mapbox` or `terrarium`; custom encoding and direct DEM tile templates need their own typed configuration if required later. Do not guess encoding from file extension. Style URLs have their own validation and must not pass through the current `{z}/{x}/{y}` validator.

Client map keys are visible to visitors: use provider-issued public/restricted keys, not server secrets. Serve library code locally. For style/source/sprite/glyph/DEM URLs, validate protocols and selected provider configuration; do not introduce an unrestricted PHP proxy. Preserve post-protection checks and nonce failures on the track endpoint. Construct user waypoint labels as text, and validate attribution URLs before creating links.

Proposed extension points, all **unimplemented**:

- PHP provider-registry filter for typed basemap and terrain definitions; validation runs after filtering.
- PHP selection filter receiving the proposed engine/configuration, post ID and frontend/admin context; resolve it before collecting that page's asset requirements.
- JavaScript adapter registration by ID through an application registry, not by PHP containing executable JavaScript.

Choose final names/signatures after the first two adapters prove the boundary. Then document them through the repository hook workflow and add a real extension example. Do not add draft hooks to the generated inventory now.

## WordPress, modules and deployment

Use a dedicated ESM build configuration for the new map code, keeping the existing CommonJS setup unchanged for unrelated scripts. Pin the compiler, bundler and libraries, with a reproducible lockfile and explicit output directory/manifest. Do not assume the existing `tsc` command bundles dependencies or workers.

Recommended transition: keep a small classic `mapTrack` facade registered before the current frontend/admin scripts. It obtains the controller through a shared `import(entryUrl)` promise using a local, versioned asset URL. The facade returns immediately and forwards asynchronous success/failure through existing callbacks. The dependency is explicit; module execution order is not inferred from the old classic-script graph.

For new fully modular clients, [wp_register_script_module](https://developer.wordpress.org/reference/functions/wp_register_script_module/) and [wp_enqueue_script_module](https://developer.wordpress.org/reference/functions/wp_enqueue_script_module/) provide module registration/import-map support. Use plugin-specific IDs. A module and a classic script with similar handles do not automatically share configuration or readiness. Test both frontend and the classic admin editor on the supported WordPress baseline.

Transport configuration as JSON, scoped to each viewer/controller. Preserve the current `abp01Settings` payload while the facade has consumers. Keep third-party modules private to the graph; neither adapter should overwrite another plugin's `window.L`. Load only the selected engine initially; a configured fallback is dynamically imported when needed. Deduplicate the import promise, but never share native map instances.

**Deployment blocker found locally:** the root [.htaccess](../../.htaccess) denies access except for specific extensions and the legacy wrapper. It permits `.js`/`.css`, not `.mjs`. A native MapLibre 6 module/worker served from this tree would therefore be denied under those rules. Either emit the new module graph as correctly served `.js` assets, or narrowly extend asset access for the selected `.mjs` distribution. Check MIME types, compression, CORS and CSP on Apache/Nginx; do not broadly expose the whole plugin directory.

Keep MapLibre's matching worker and any shared chunks alongside the library, or configure a versioned same-origin worker URL explicitly. Copying only `maplibre-gl.mjs` is insufficient. Cache keys must change for the main module, worker and dependent chunks together. Current [MapLibre installation/CSP guidance](https://maplibre.org/maplibre-gl-js/docs/#csp-directives) describes same-origin workers and the additional implications of cross-origin/opaque-origin loading; there is no reason to weaken the site's CSP unconditionally.

The release scripts currently copy runtime assets from `media/` and exclude npm manifests/locks. Add a deterministic map-build/preflight step or an explicit generated-asset policy before packaging; verify ZIP contents, worker URLs and dependency notices from the package itself. [assets.tsv](../../bin/tools/release/assets.tsv) maps screenshots for WordPress.org; it is not the JavaScript dependency manifest.

Retire the Leaflet PHP wrapper, no-conflict shim, rewrite rules and their tests only after all legacy consumers are removed. Until then, keep their current security behavior. ESM avoids the wrapper's purpose; it does not authorize deleting a still-used endpoint during the first extraction.

## Presentation and performance boundaries

Keep a map host containing a native engine viewport, shared controls, status and profile; fullscreen should preserve the intended host contents. Scope native controls to `.abp01-map` plus an engine marker such as `data-map-engine`. Keep the [swatch proposal](../0.3.4.md#color-swatches) responsible for UI colors; preserve the independent route line setting and provider basemap colors.

Use `ResizeObserver` or an equivalent detachable observer for real container changes, with tab/fullscreen activation calling the same resize command. Avoid creating a WebGL map while a hidden tab has zero dimensions. Respect reduced motion, keyboard operation, touch page scrolling and accessible names for map commands. Provide textual route information and download access when rendering fails.

Create MapLibre only when needed; release it when an editor preview is replaced. Keep route data in one GeoJSON source with a small number of layers, and use a separate small highlight source/marker. Preserve the server's displayable-track simplification; investigate additional simplification only after measurement. For many waypoints, prefer native symbol/circle layers over hundreds of DOM markers. See the official [large-data guide](https://maplibre.org/maplibre-gl-js/docs/guides/large-data/).

Terrain adds GPU memory and network cost. Benchmark realistic mountain tracks, long multipart tracks and mobile devices, measuring cold/warm load, JS/worker bytes, DEM/texture traffic, responsiveness and repeated mount/destroy memory. No numeric budget or performance improvement is claimed by this proposal.
