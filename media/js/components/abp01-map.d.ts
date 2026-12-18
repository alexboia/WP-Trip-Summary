/**
 * Copyright (c) 2014-2026 Alexandru Boia and Contributors
 *
 * Redistribution and use in source and binary forms, with or without modification, 
 * are permitted provided that the following conditions are met:
 * 
 *	1. Redistributions of source code must retain the above copyright notice, 
 *		this list of conditions and the following disclaimer.
 *
 * 	2. Redistributions in binary form must reproduce the above copyright notice, 
 *		this list of conditions and the following disclaimer in the documentation 
 *		and/or other materials provided with the distribution.
 *
 *	3. Neither the name of the copyright holder nor the names of its contributors 
 *		may be used to endorse or promote products derived from this software without 
 *		specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" 
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, 
 * THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. 
 * IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY 
 * DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES 
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; 
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) 
 * HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, 
 * OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) 
 * ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED 
 * OF THE POSSIBILITY OF SUCH DAMAGE.
 */
/// <reference types="jquery" />
/// <reference types="leaflet" />
/// <reference path="map/abp01-altitude-profile.d.ts" />
/// <reference path="map/abp01-min-max-altitude-box.d.ts" />

export {};

declare global {
	interface WpTripSummaryMap {
		loadMap(): void;
		destroyMap(): void;
		forceRedraw(): void;
	}

	interface WpTripSummaryMapTileLayer {
		url: string;
		apiKey?: string|null;
		attributionTxt?: string|null;
		attributionUrl?: string|null;
	}

	interface WpTripSummaryMapOptions {
		tileLayer: WpTripSummaryMapTileLayer;
		trackDataUrl?: string|null;
		trackDownloadUrl?: string|null;
		iconBaseUrl?: string|null;
		showFullScreen?: boolean;
		showMagnifyingGlass?: boolean;
		showScale?: boolean;
		showMinMaxAltitude?: boolean;
		showAltitudeProfile?: boolean;
		trackLineColour?: string;
		trackLineWeight?: number|string;
		labels?: WpTripSummaryMinMaxAltitudeLabels & Partial<WpTripSummaryAltitudeProfileLabels>;
		handlePreLoad?(this: JQuery): void;
		handleLoad?(this: JQuery, success: boolean): void;
	}

	interface JQuery {
		mapTrack(opts: WpTripSummaryMapOptions): WpTripSummaryMap|null;
	}

	// Only the frontend loads the bundled fullscreen and magnifying glass plugins.
	namespace L {
		interface MapOptions {
			fullscreenControl?: boolean;
		}

		function magnifyingGlass(options: { layers: Layer[]; zoomOffset: number }): Layer;

		namespace control {
			function fullscreen(options?: ControlOptions): Control;
			function magnifyingGlassButton(layer: Layer, options: { forceSeparateButton: boolean }): Control;
		}
	}
}
