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
/// <reference types="leaflet" />
/// <reference path="../../abp01-common.d.ts" />
/// <reference path="abp01-min-max-altitude-box.d.ts" />

(function(L) {
	"use strict";

	interface MinMaxAltitudeBoxInstance extends L.Control.MinMaxAltitudeBox {
		_data: WpTripSummaryTrackInfo;
		_labels: WpTripSummaryMinMaxAltitudeLabels;

		_formatAltitudeDisplay(altInfo: WpTripSummaryAltitudeValue): string;
		initialize(data: WpTripSummaryTrackInfo,
			labels: WpTripSummaryMinMaxAltitudeLabels,
			options?: L.ControlOptions): void;
	}

	// Required data is initialized by Leaflet before the control can be added to a map.
	L.Control.MinMaxAltitudeBox = L.Control.extend({
		options: {
			position: 'topright'
		},

		_formatAltitudeDisplay(altInfo: WpTripSummaryAltitudeValue): string {
			return altInfo.value + ' ' + altInfo.unit;
		},

		initialize: function(data: WpTripSummaryTrackInfo,
			labels: WpTripSummaryMinMaxAltitudeLabels,
			options?: L.ControlOptions): void {

			if (data == null) {
				throw new Error('Data is required!');
			}

			if (labels == null) {
				throw new Error('Labels are required');
			}

			this._data = data;
			this._labels = labels;
			L.Util.setOptions(this, options || {});
		},

		onAdd: function(map: L.Map): HTMLElement {
			var container = L.DomUtil.create('div', 'abp01-min-max-altitude-box');
			var minAltLine = L.DomUtil.create('div', 'abp01-min-max-altitude-box-line', container);
			var spacerLine = L.DomUtil.create('div', 'abp01-min-max-altitude-box-line-spacer', container);
			var maxAltLine = L.DomUtil.create('div', 'abp01-min-max-altitude-box-line', container);

			var minAltLabel = L.DomUtil.create('span', 'abp01-min-max-altitude-lbl', minAltLine);
			var minAltValue = L.DomUtil.create('span', 'abp01-min-max-altitude-val', minAltLine);
			var maxAltLabel = L.DomUtil.create('span', 'abp01-min-max-altitude-lbl', maxAltLine);
			var maxAltValue = L.DomUtil.create('span', 'abp01-min-max-altitude-val', maxAltLine);

			minAltLabel.innerHTML = this._labels.minAltitude || 'Minimum altitude:';
			maxAltLabel.innerHTML = this._labels.maxAltitude || 'Maximum altitude:';
			minAltValue.innerHTML = this._formatAltitudeDisplay(this._data.minAltitude);
			maxAltValue.innerHTML = this._formatAltitudeDisplay(this._data.maxAltitude);

			L.DomEvent.disableClickPropagation(container);
			return container;
		},

		onRemove: function(map: L.Map): void {
			return;
		}
	} satisfies Partial<MinMaxAltitudeBoxInstance> & ThisType<MinMaxAltitudeBoxInstance>) as typeof L.Control.MinMaxAltitudeBox;

	L.control.minMaxAltitudeBox = function(data: WpTripSummaryTrackInfo,
		labels: WpTripSummaryMinMaxAltitudeLabels,
		options?: L.ControlOptions): L.Control.MinMaxAltitudeBox {

		return new L.Control.MinMaxAltitudeBox(data, labels, options);
	};
})(window.abp01Leaflet);
