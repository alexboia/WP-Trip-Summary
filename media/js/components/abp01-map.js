"use strict";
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
/// <reference path="../abp01-common.d.ts" />
/// <reference path="abp01-map.d.ts" />
/// <reference path="map/abp01-icon-button.d.ts" />
/// <reference path="map/abp01-recenter-map.d.ts" />
(function ($, L) {
    "use strict";
    function getTileLayerUrl(tileLayer) {
        if (!tileLayer?.url) {
            throw new Error('No valid tile layer configuration provided: missing tile layer url');
        }
        if (!tileLayer.url.includes('{apiKey}')) {
            return tileLayer.url;
        }
        if (!tileLayer.apiKey) {
            throw new Error('No valid tile layer configuration provided: tile layer url requires api key, but no api key provided');
        }
        return tileLayer.url.replace('{apiKey}', tileLayer.apiKey);
    }
    function getTileLayerAttribution(tileLayer) {
        const label = tileLayer.attributionTxt || tileLayer.attributionUrl;
        if (!label) {
            return undefined;
        }
        // REPORT-2026-09-24/SEC-03. Leaflet consumes HTML. Serialize the DOM so the
        // label and href are escaped without double-encoding existing URL escapes.
        // URL scheme validation is still required when saving the tile layer.
        if (tileLayer.attributionUrl) {
            const link = document.createElement('a');
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = '© ' + label;
            link.href = tileLayer.attributionUrl;
            return link.outerHTML;
        }
        const span = document.createElement('span');
        span.textContent = '© ' + label;
        return span.outerHTML;
    }
    function hasTrackInfo(info) {
        return !!info?.minAltitude && !!info.maxAltitude;
    }
    function hasAltitudeProfile(profile) {
        return !!profile?.profile?.length
            && profile.distanceUnit != null
            && profile.heightUnit != null;
    }
    // With the min/max box disabled, the server sends an empty info object.
    // Derive the chart's Y-axis range from the samples in their display units.
    function getProfileRange(profile) {
        let minAltitude = profile.profile[0].displayAlt;
        let maxAltitude = minAltitude;
        for (const point of profile.profile) {
            minAltitude = Math.min(minAltitude, point.displayAlt);
            maxAltitude = Math.max(maxAltitude, point.displayAlt);
        }
        return {
            minAltitude: { value: minAltitude, unit: profile.heightUnit },
            maxAltitude: { value: maxAltitude, unit: profile.heightUnit }
        };
    }
    function addMagnifyingGlassCapability(map, tileLayerUrl) {
        const layer = L.magnifyingGlass({
            layers: [L.tileLayer(tileLayerUrl)],
            zoomOffset: 3
        });
        L.control.magnifyingGlassButton(layer, {
            forceSeparateButton: true
        }).addTo(map);
        map.on('fullscreenchange', function () {
            layer.removeFrom(map);
        });
    }
    function addMinMaxAltitudeBoxToggler(map, info, labels, recenter) {
        let box = null;
        L.control.iconButton('dashicons dashicons-sort abp01-track-minmaxalt-btn', null, {
            onClick: function () {
                if (box) {
                    map.removeControl(box);
                    box = null;
                }
                else {
                    // Keep the recenter button below the altitude box.
                    map.removeControl(recenter);
                    box = L.control.minMaxAltitudeBox(info, labels).addTo(map);
                    recenter.addTo(map);
                }
            }
        }).addTo(map);
    }
    function plotStartAndEnd(map, track, iconBaseUrl) {
        if (!track.start || !track.end) {
            return;
        }
        function getMarkerOptions(fileName) {
            if (!iconBaseUrl) {
                return {};
            }
            const icon = L.icon({
                iconUrl: iconBaseUrl + '/map/' + fileName,
                iconSize: [32, 37],
                iconAnchor: [16, 37]
            });
            return { icon: icon };
        }
        L.marker(track.start.coordinate, getMarkerOptions('direction_up.png')).addTo(map);
        L.marker(track.end.coordinate, getMarkerOptions('direction_down.png')).addTo(map);
    }
    $.fn.mapTrack = function (spec) {
        const $me = this;
        const opts = $.extend({
            showFullScreen: false,
            showMagnifyingGlass: false,
            showScale: true,
            showMinMaxAltitude: false,
            showAltitudeProfile: false,
            trackLineColour: '#0033ff',
            trackLineWeight: 3
        }, spec);
        const tileLayerUrl = getTileLayerUrl(opts.tileLayer);
        if (!opts.trackDataUrl) {
            return null;
        }
        const trackDataUrl = opts.trackDataUrl;
        let map = null;
        let pendingRequest = null;
        let mapDestroyed = false;
        let mapRedrawTimer = null;
        function addAltitudeControls(map, data, recenter) {
            const info = hasTrackInfo(data.info) ? data.info : null;
            const labels = opts.labels || {};
            // The old min/max check referenced the profile capability function without
            // calling it. That reference was truthy even when the box was unavailable.
            const canShowMinMax = typeof L.Control.MinMaxAltitudeBox === 'function'
                && typeof L.control.minMaxAltitudeBox === 'function';
            if (opts.showMinMaxAltitude && canShowMinMax && info) {
                addMinMaxAltitudeBoxToggler(map, info, labels, recenter);
            }
            // The profile can be enabled independently of the min/max box. Checking
            // the box here could hide a valid chart or call a missing profile factory.
            const canShowProfile = typeof L.Control.AltitudeProfile === 'function'
                && typeof L.control.altitudeProfile === 'function';
            if (opts.showAltitudeProfile && canShowProfile && hasAltitudeProfile(data.profile)) {
                L.control.altitudeProfile('abp01-altitude-profile-container', data.profile, info ?? getProfileRange(data.profile), {
                    iconBaseUrl: opts.iconBaseUrl,
                    chartLineColor: opts.trackLineColour,
                    hoverPanTimeout: 100,
                    labels: {
                        altitude: labels.altitude ?? 'Altitude:',
                        distance: labels.distance ?? 'Distance:'
                    }
                }).addTo(map);
            }
        }
        function addControls(map, bounds, data) {
            if (opts.trackDownloadUrl) {
                L.control.iconButton('dashicons dashicons-download abp01-track-download-link', opts.trackDownloadUrl).addTo(map);
            }
            const canMagnify = typeof L.magnifyingGlass === 'function'
                && typeof L.control.magnifyingGlassButton === 'function';
            if (opts.showMagnifyingGlass && canMagnify) {
                addMagnifyingGlassCapability(map, tileLayerUrl);
            }
            const recenter = L.control.reCenterMap(bounds);
            addAltitudeControls(map, data, recenter);
            if (opts.showScale) {
                L.control.scale({
                    position: 'bottomleft',
                    updateWhenIdle: true,
                    imperial: false,
                    metric: true
                }).addTo(map);
            }
            recenter.addTo(map);
        }
        function plotRoute(map, route) {
            for (const part of route.parts || []) {
                for (const line of part.lines || []) {
                    if (!line.trackPoints?.length) {
                        continue;
                    }
                    const path = line.trackPoints.map(point => point.coordinate);
                    L.polyline(path, {
                        color: opts.trackLineColour,
                        weight: Number(opts.trackLineWeight)
                    }).addTo(map);
                }
            }
        }
        function renderMap(track, data) {
            const bounds = L.latLngBounds(track.bounds.southWest, track.bounds.northEast);
            map = L.map($me[0], {
                center: bounds.getCenter(),
                fullscreenControl: opts.showFullScreen && typeof L.control.fullscreen === 'function'
            });
            map.fitBounds(bounds);
            map.addLayer(L.tileLayer(tileLayerUrl, {
                attribution: getTileLayerAttribution(opts.tileLayer)
            }));
            addControls(map, track.bounds, data);
            plotRoute(map, track.route);
            plotStartAndEnd(map, track, opts.iconBaseUrl);
        }
        function handleTrackResponse(data) {
            pendingRequest = null;
            // Ignore a discarded preview's response so it cannot hide the loading
            // indicator or show a retry button for the next preview.
            if (mapDestroyed) {
                return;
            }
            let success = false;
            if (data?.success && data.track) {
                try {
                    renderMap(data.track, data);
                    success = true;
                }
                catch (error) {
                    // A control or route can fail after Leaflet has claimed the container.
                    // Release it before a retry calls L.map() on the same element.
                    map?.remove();
                    map = null;
                    console.log(error);
                }
            }
            if (typeof opts.handleLoad === 'function') {
                opts.handleLoad.call($me, success);
            }
        }
        function loadMap() {
            // Repeated clicks on Retry could start two requests for the same container.
            // A failed load clears both the request and the map so the next click can retry.
            if (map || pendingRequest || mapDestroyed) {
                return;
            }
            if (typeof opts.handlePreLoad === 'function') {
                opts.handlePreLoad.call($me);
            }
            pendingRequest = $.ajax(trackDataUrl, {
                type: 'GET',
                cache: false,
                dataType: 'json'
            });
            pendingRequest.done(handleTrackResponse).fail(function () {
                handleTrackResponse(null);
            });
        }
        function forceRedraw() {
            // The tab can reopen after mapTrack() returns but before the track arrives.
            // Skip the redraw until renderMap() creates the Leaflet instance.
            map?.invalidateSize();
        }
        function handleWindowResize() {
            if (!map) {
                return;
            }
            // Each resize must replace the pending redraw. Cancelling the timer
            // without scheduling another left the map at its previous size.
            if (mapRedrawTimer !== null) {
                window.clearTimeout(mapRedrawTimer);
            }
            mapRedrawTimer = window.setTimeout(function () {
                mapRedrawTimer = null;
                forceRedraw();
            }, 250);
        }
        function destroyMap() {
            // The editor can discard a preview before Leaflet creates the map.
            // Mark it destroyed before abort() can synchronously invoke the failure callback.
            mapDestroyed = true;
            // The window listener and delayed redraw outlive Leaflet's own handlers.
            // Remove only this preview's listener so other maps still receive resize events.
            $(window).off('resize', handleWindowResize);
            if (mapRedrawTimer !== null) {
                window.clearTimeout(mapRedrawTimer);
                mapRedrawTimer = null;
            }
            pendingRequest?.abort();
            pendingRequest = null;
            // Leaflet removes its layers and notifies the controls on map unload.
            map?.remove();
            map = null;
        }
        $(window).on('resize', handleWindowResize);
        loadMap();
        return {
            loadMap: loadMap,
            destroyMap: destroyMap,
            forceRedraw: forceRedraw
        };
    };
})(jQuery, window.abp01Leaflet);
