# Leaflet 2 and a shared map-engine boundary

Analysis date: **2026-11-17**. Repository baseline: `41c7ea8`, including the working tree inspected on that date. **Proposal only:** no runtime code, dependency, setting or public API has been changed by this analysis.

## Recommendation

Introduce a small, application-owned map controller with independent Leaflet and MapLibre adapters. First preserve the current 2D behavior behind this boundary; then port the Leaflet adapter to Leaflet 2 and add MapLibre GL JS for optional 3D terrain. The two engine projects can proceed independently once the shared contract is validated.

Keep Leaflet as the default and as the non-WebGL fallback. Make MapLibre an explicit choice, with an independently configured basemap and elevation source. Do not couple the first architecture change to a default switch, a GPX/cache format migration or a Chart.js upgrade.

For the first 3D delivery, define the feature as **a route draped over elevation terrain, with pitch/rotation and the existing altitude-profile interaction**. Buildings, arbitrary 3D models, a globe and a flight path at recorded GPS altitude are separate capabilities, not acceptance conditions for this delivery.

Read the proposal in this order:

1. This document: current integration, upstream status, migration impact and decisions.
2. [Architecture and contracts](architecture.md): responsibilities, lifecycle, coordinates, providers, WordPress integration and compatibility.
3. [Worked examples](examples.md): neutral route data, Leaflet 2, MapLibre terrain and module registration.
4. [Migration and validation plan](migration-plan.md): independently reviewable implementation stages, tests and documentation work.

The existing raw ideas remain in [0.3.x](../0.3.x.md). The [0.3.4 color-swatches proposal](../0.3.4.md#color-swatches) is related through control styling, but this analysis does not promise the complete migration for 0.3.4.

## Verified upstream baseline

| Component | Observed version/status | Consequence |
| --- | --- | --- |
| Bundled Leaflet | Header reports `1.6.0+HEAD.0c81bdf`; the PHP asset registry identifies it as `1.6.0`. | This is a migration from the actual bundled 1.6-era build, not from an assumed 1.9.4 installation. |
| Leaflet stable | Official reference still lists **1.9.4** as stable. | An intermediate 1.9.4 upgrade is available if needed to separate historical compatibility problems, but is not a prerequisite for extracting the boundary. |
| Leaflet 2 | **2.0.0-beta.4**, released 2026-11-12; still a prerelease. | Pin the prototype to this exact version. Recheck the API and release status before shipping; do not silently consume `main` or `latest`. |
| MapLibre GL JS | **6.18.0**, released 2026-11-11 and marked latest. | Use this as the candidate prototype baseline, including its worker and CSS. |
| Existing TypeScript build | ES2020/CommonJS; manifests do not pin a compiler or define a map-bundle build. | Native browser modules require a deliberate build/loading path; changing only the library file will not work. |

Sources: [Leaflet API version selector](https://leafletjs.com/reference.html), [Leaflet beta.4 release](https://github.com/Leaflet/Leaflet/releases/tag/v2.0.0-beta.4), [MapLibre 6.18.0 release](https://github.com/maplibre/maplibre-gl-js/releases/tag/v6.18.0), local [Leaflet source](../../media/js/3rdParty/leaflet/leaflet-src.js), [asset registry](../../lib/Includes.php), [TypeScript configuration](../../media/js/tsconfig.json) and [contributor build notes](../../CONTRIBUTING.md#compiling-typescript).

Version numbers above describe the research snapshot. Live API manuals may change; use the tagged migration documents and tagged source when resolving disagreements.

## Current integration inventory

| Area | Current responsibility and coupling | Proposed destination |
| --- | --- | --- |
| [abp01-map.ts](../../media/js/components/abp01-map.ts) / `$.fn.mapTrack` | AJAX loading, error callbacks, bounds, raster tiles, route segments, markers, every map control, resize and destruction. Uses Leaflet factories throughout. | Compatibility facade plus controller; rendering goes into adapters. |
| [Frontend bootstrap](../../media/js/abp01-frontend-main.js) | Creates the map when its tab is shown; uses `loadMap`, `forceRedraw` and retry callbacks. Global context/settings and fixed element IDs. | Preserve behavior through the facade, then pass explicit per-viewer context and elements. |
| [Admin editor](../../media/js/abp01-admin-main.js) | Uses the same `mapTrack` API for uploaded-track preview, retry, replacement and destruction. | A second controller client; initially keep its existing 2D behavior. |
| [Altitude profile](../../media/js/components/map/abp01-altitude-profile.ts) | An `L.Control.extend` class owns Chart.js, DOM, hover timers, a Leaflet marker and automatic panning. Uses Chart.js 2 tooltip internals. | Engine-independent profile presenter; adapter only highlights a coordinate and ensures it is visible. |
| [Min/max box](../../media/js/components/map/abp01-min-max-altitude-box.ts), [icon button](../../media/js/components/map/abp01-icon-button.ts), [recenter](../../media/js/components/map/abp01-recenter-map.ts), [DOM utility](../../media/js/components/map/abp01-map-utility.ts) | Leaflet subclasses/factories and a mutation of `L.DomUtil`. | Shared DOM controls and commands, with small native control wrappers where useful. |
| [Includes.php](../../lib/Includes.php) | Classic-script dependency graph, localizes `abp01Settings`, identifies/wraps Leaflet plugins and injects the private Leaflet context. | Engine-aware asset loading and serialized configuration; retain old handles while the facade is needed. |
| [No-conflict shim](../../media/js/abp01-leaflet-noconflict.js), [PHP wrapper](../../abp01-plugin-leaflet-plugins-wrapper.php), [path rewriter](../../lib/includes/MaybeLeafletPluginScriptPathRewriter.php) | Temporarily captures/restores `window.L` and serves third-party scripts inside an IIFE bound to `window.abp01Leaflet`. | Retain for the legacy adapter only; modules isolate the new engines without global replacement. |
| [Settings](../../lib/Settings.php), [predefined layers](../../lib/settings/PredefinedTileLayer.php), [settings controller](../../lib/pluginModules/SettingsPluginModule.php), [tile URL validator](../../lib/validate/TileLayerUrl.php) | A raster URL template plus attribution and API key; validator requires `{z}`, `{x}`, `{y}`. | Keep this raster contract; add separate style and DEM configuration. |
| [Track endpoint](../../lib/pluginModules/GetTrackDataPluginModule.php) | Returns `track`, `profile`, `info`; preserves post protection and nonce handling. Profile/min-max fields depend on settings. | Keep endpoint/authentication/cache contracts; normalize once on the client. |
| [Track document](../../lib/route/track/Document.php), [processor](../../lib/route/track/processor/Default.php) | Multipart lines, waypoints, bounds and displayable data/profile caches. | Source of truth; neither engine should parse GPX or recompute business statistics. |
| [Viewer markup](../../views/wpts-frontend.php), [editor markup](../../views/wpts-editor.php), [frontend CSS](../../media/css/abp01-frontend-main-modern.css), [editor CSS](../../media/css/abp01-main.css) | Fixed map/profile IDs and several `.leaflet-*` selectors. | Instance-scoped elements, common control classes and small adapter-specific CSS. |
| [.htaccess](../../.htaccess), [release preparation](../../bin/tools/release/common.sh) | Public asset allowlist accepts `.css` and `.js`, not `.mjs`; release copies `media/` but does not build an ESM graph. | Explicit module/worker serving and complete asset packaging are migration requirements. |

The map wrapper is used by **both frontend and admin**. A frontend-only port would leave the upload preview on an incompatible or duplicated implementation.

### Existing behavior to characterize before refactoring

Static inspection found these issues in the current implementation. They are candidates for focused fixes/tests, not claims of a reproduced browser failure:

- `mapLoaded` is initialized/reset to `false` but never set to `true`; the intended repeated-load guard is incomplete.
- Requests are not retained for cancellation, and a completion callback can outlive a destroyed map.
- The global resize listener is not detached; its timer logic can cancel a redraw without scheduling a replacement.
- Min/max capability detection references the altitude-profile predicate without invoking it; the altitude-profile branch checks the min/max predicate.
- Profile markers are removed through `removeControl`, although they are layers. A generic `clearHighlight` operation should remove the correct engine resource.
- The profile needs min/max information for its chart scale, while the endpoint only populates `info` when the min/max option is enabled. Test the profile-on/min-max-off combination explicitly.
- Current frontend globals and fixed IDs do not establish multi-viewer support. The new boundary should be instance-safe, but that alone does not make the surrounding viewer multi-instance.

Record intended behavior for these cases rather than freezing accidental defects into the new contract.

## What Leaflet 2 changes here

The tagged [1.x-to-2.0 migration guide](https://github.com/Leaflet/Leaflet/blob/v2.0.0-beta.4/MIGRATION.md) establishes these breaking changes: ESM distribution, constructor-based creation, flattened class names, ES class extensions, Pointer Events and removed utilities. The global build does not restore 1.x factories or old plugin compatibility.

| Current use | Porting action |
| --- | --- |
| Classic `leaflet-src.js` plus global capture | Import the pinned module inside the adapter. |
| `L.map`, `L.tileLayer`, `L.polyline`, `L.marker`, `L.icon` | Use `LeafletMap`, `TileLayer`, `Polyline`, `Marker`, `Icon` constructors. |
| `L.latLng`, `L.latLngBounds` | Construct `LatLng`/`LatLngBounds`, or pass documented coordinate literals. |
| `L.control.scale`, `L.Icon.Default` | Use `ScaleControl` and `DefaultIcon`. |
| `L.Control.extend`, `initialize`, prototype `options` | ES classes, `constructor`/`super`, `static defaultOptions`. |
| Leaflet `mouse*` events | Review Pointer Event names and touch/pen behavior. |
| Removed DOM helpers and `L.bind` | Use DOM APIs and function binding. |

Do not mechanically rename every DOM/Chart.js mouse event: the Leaflet event migration applies to Leaflet's event API. See the [tagged exports](https://github.com/Leaflet/Leaflet/blob/v2.0.0-beta.4/src/Leaflet.js) and [API manual](https://leafletjs.com/reference.html) for the actual constructors.

### Controls and third-party plugins

| Feature | Current implementation | Proposed treatment |
| --- | --- | --- |
| Fullscreen | Bundled `leaflet-fullscreen` 1.0.2, `L.Control.extend`/`L.Map.include`, `fullscreenchange`. | Beta.4 has a native `FullscreenControl`; compare it with a shared outer-container fullscreen controller before replacing the plugin. Normalize `enterfullscreen`/`exitfullscreen`. |
| Magnifier | Bundled magnifying glass and button 1.0.6; creates a second Leaflet map and uses old helpers/events. | Explicit optional capability. Keep the current implementation only in the legacy adapter. A Leaflet 2 port requires a maintained compatible dependency or a reviewed local replacement. No MapLibre parity promise. |
| Scale | `L.control.scale`. | Native scale control in each adapter; test units and readability under pitch. |
| Download, recenter, min/max, profile toggle | Custom Leaflet controls. | Shared application commands/UI; do not rewrite the business behavior twice. |

The incompatibility conclusion concerns the **bundled source versions**, not every current upstream version of those plugins. No third-party plugin was executed against Leaflet 2 during this analysis.

Leaflet's [fullscreen API](https://leafletjs.com/reference.html#fullscreencontrol) also supports a window-filling fallback. The key product decision is which container becomes fullscreen: it must include the profile and common toolbar if those should remain visible, not only the map canvas.

## What MapLibre adds and requires

MapLibre GL JS 6 uses ESM and requires **WebGL2**. Its worker is part of the runtime distribution. This is relevant to low-end devices, disabled GPU acceleration, module loading and CSP, not just drawing code. See the [v6 release changes](https://github.com/maplibre/maplibre-gl-js/releases/tag/v6.0.0) and [v5-to-v6 migration guide](https://github.com/maplibre/maplibre-gl-js/blob/v6.0.0/docs/guides/v5-to-v6-migration-guide.md).

Three independent choices must remain visible in the architecture:

- **Engine:** Leaflet or MapLibre.
- **Basemap:** raster tiles or, for MapLibre, a style document and its referenced sources/assets.
- **Terrain:** a separate raster DEM source and its encoding, attribution and coverage.

MapLibre can display existing raster tiles; a vector basemap is not required to get started with terrain. However, an image server usable through Leaflet image tiles may still fail MapLibre's cross-origin texture requirements. Validate the selected provider in a real browser. See [raster sources](https://maplibre.org/maplibre-gl-js/docs/examples/add-a-raster-tile-source/) and [3D terrain](https://maplibre.org/maplibre-gl-js/docs/examples/3d-terrain/).

The DEM provides the surrounding ground surface. GPS elevation remains route/profile data, with its own precision and vertical reference. Initial rendering should drape a 2D route over the ground; a third GeoJSON ordinate must not be treated as a guarantee of a free-standing line at GPS altitude. Keep exaggeration at 1 by default and never use visual exaggeration to alter route statistics. See [terrain configuration](https://maplibre.org/maplibre-style-spec/terrain/) and [raster DEM sources](https://maplibre.org/maplibre-style-spec/sources/#raster-dem).

### Capability and degradation policy

| Capability | Leaflet adapter | MapLibre adapter | Product behavior |
| --- | --- | --- | --- |
| Raster basemap, route, endpoints, waypoints | Yes | Yes, with compatible raster source | Shared data and controls. |
| Vector style document | Outside initial scope | Yes | Separate settings, not a value stuffed into the raster URL field. |
| Altitude chart and hover highlight | Shared presenter | Shared presenter | Preserve units, data and download behavior. |
| Terrain and pitched/rotated camera | No | Yes, when GPU/data are available | Hide/disable unsupported commands with an explanation; do not fake success. |
| Magnifier | Legacy yes; Leaflet 2 pending | Not planned initially | Preserve the saved preference; disclose the selected engine's limitation. |
| GPU-independent rendering | Yes | No | Destroy failed MapLibre resources before creating the configured Leaflet fallback. |

An unavailable DEM should usually degrade to **MapLibre 2D**, retaining the route. A GPU/module initialization failure can select **Leaflet 2D** if a compatible raster fallback is configured. A missing/protected route or expired nonce is a data error and must not trigger an engine-switch loop. Do not silently change the site's basemap provider as a fallback.

## Alternatives considered

| Alternative | Assessment |
| --- | --- |
| Replace Leaflet files and fix errors as they appear | Misses global isolation, admin, plugins, asynchronous readiness, module/worker serving and provider settings. Useful only as a disposable compatibility probe. |
| Duplicate `abp01-map.ts` for MapLibre | Fast first demo, but duplicates loading, retry, profile behavior and future waypoint work. Avoid as the production architecture. |
| Render MapLibre as a Leaflet layer | Potentially useful for a specialized basemap experiment; keeping Leaflet as the owner of the camera does not provide the clean native terrain/pitch/rotation contract requested here. |
| Replace Leaflet entirely with MapLibre | Loses a GPU-independent option and creates unnecessary compatibility pressure. Revisit only after measured usage and browser coverage support it. |
| Abstract every engine method | Produces a large GIS framework with engine-specific concepts leaking through it. Limit the contract to current product operations plus terrain/camera capabilities. |
| Controller with independent adapters | Recommended: one data/profile/control workflow, separate rendering implementations and explicit degradation. |

## Decisions still needed before implementation

1. Whether Leaflet 2 may ship as an opt-in beta integration or must wait for a stable release. Default-switch approval should be a separate release decision.
2. Which basemap and DEM providers to support first, including coverage, attribution, CORS, quotas and key restrictions. No production provider has been selected here.
3. Whether the magnifier must have Leaflet 2 parity before that adapter becomes default.
4. Whether the first public 3D option applies only to the frontend, with the admin preview remaining 2D. Recommended initial scope: yes.
5. Browser/device support and measurable performance budgets, based on the current viewer rather than invented benchmark numbers.

The analysis is based on source inspection and official manuals. It does not establish visual parity, third-party plugin compatibility, actual GPU performance or provider availability. Those are explicit prototype gates in the [migration plan](migration-plan.md).
