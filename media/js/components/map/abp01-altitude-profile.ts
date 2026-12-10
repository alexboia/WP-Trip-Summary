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
/// <reference path="abp01-map-utility.d.ts" />
/// <reference path="abp01-altitude-profile.d.ts" />

(function(L) {
	"use strict";


	// This describes only the bundled Chart.js 2.9.4 API used by this control.
	// Keep its tooltip internals local rather than exposing them in the public control contract.
	interface ProfileChart {
		tooltip?: { _active?: Array<{ _index?: number|null }> };
		destroy(): void;
	}

	interface ProfileChartTooltipItem {
		yLabel: string|number;
	}

	interface ProfileChartConfiguration {
		type: 'line';
		data: {
			labels: string[];
			datasets: Array<{ borderColor: string; data: number[] }>;
		};
		options: {
			legend: { display: boolean };
			scales: { yAxes: Array<{ ticks: { stepSize: number } }> };
			onHover: (event: Event, data: unknown[]) => void;
			tooltips: {
				position: 'nearest';
				intersect: boolean;
				displayColors: boolean;
				backgroundColor: string;
				callbacks: {
					beforeLabel: () => string;
					label: (item: ProfileChartTooltipItem, data: unknown) => string;
					beforeTitle: (items: ProfileChartTooltipItem[], data: unknown) => string;
					afterLabel: (item: ProfileChartTooltipItem, data: unknown) => string;
				};
			};
			hover: { animationDuration: number };
		};
	}

	type ProfileChartConstructor = new(context: CanvasRenderingContext2D,
		configuration: ProfileChartConfiguration) => ProfileChart;

	interface ProfileDataSource {
		labels: string[];
		values: number[];
	}

	interface AltitudeProfileInstance extends L.Control.AltitudeProfile {
		_profileData: WpTripSummaryAltitudeProfileData;
		_profileInfo: WpTripSummaryTrackInfo;
		_chartContainer: HTMLElement;
		_canvas: HTMLCanvasElement|null;
		_map: L.Map|null;
		_chart: ProfileChart|null;
		_currentPointMarker: L.Marker|null;
		_buttonElement: HTMLElement|null;
		_currentHoverTimer: number|null;
		options: Required<L.Control.AltitudeProfileOptions>;

		_removeCurrentHighlightedProfilePoint(): void;
		_cancelHoverTimer(): void;
		_highlightProfilePoint(point: WpTripSummaryAltitudeProfilePoint): void;
		_getProfileDataSource(): ProfileDataSource;
		_tryGetActivePoint(): WpTripSummaryAltitudeProfilePoint|null;
		_determineYAxisStepSize(): number;
		_createProfileChart(context: CanvasRenderingContext2D): void;
		_showProfileChart(): void;
		_getContainerElement(): HTMLElement;
		_hideProfileChart(): void;
		_handleChartAreaLeave(): void;
		_createButton(): HTMLElement;
		_handleButtonClicked(event: Event): void;
		initialize(chartContainer: string|HTMLElement,
			profileData: WpTripSummaryAltitudeProfileData,
			profileInfo: WpTripSummaryTrackInfo,
			options?: L.Control.AltitudeProfileOptions): void;
	}

	// Leaflet supplies inherited members and invokes initialize as the constructor.
	L.Control.AltitudeProfile = L.Control.extend({
		_canvas: null,

		_map: null,
		_chart: null,
		_currentPointMarker: null,
		_buttonElement: null,

		_currentHoverTimer: null,

		options: {
			position: 'topleft',
			iconBaseUrl: null,
			//Color used to plot the chart line
			chartLineColor: '#003ac1',
			//Background color of the chart tooltip
			tooltipBackgroundColor: 'rgba(81,81,81,0.80)',
			//How much time has to pass since
			//  the last chart hover event before
			//  the map is adjusted to move the highlighted
			//  marker into view
			hoverPanTimeout: 75,
			//Labels used when constructing the chart tooltip
			labels: {
				altitude: 'Altitude:',
				distance: 'Distance:'
			}
		},

		_removeCurrentHighlightedProfilePoint: function(): void {
			if (this._currentPointMarker != null) {
				this._currentPointMarker.remove();
				this._currentPointMarker = null;
			}
		},

		_cancelHoverTimer: function(): void {
			if (this._currentHoverTimer !== null) {
				window.clearTimeout(this._currentHoverTimer);
				this._currentHoverTimer = null;
			}
		},

		_highlightProfilePoint: function(point: WpTripSummaryAltitudeProfilePoint): void {
			var me = this;
			var map = this._map;
			if (map == null) {
				return;
			}

			var icon = L.icon({
				iconUrl: this.options.iconBaseUrl + '/blip.png',
				iconSize: [24, 28],
				iconAnchor: [12, 28]
			});

			var markerCoord = L.latLng(point.coord.lat,
				point.coord.lng);

			if (this._currentPointMarker != null) {
				this._currentPointMarker.remove();
			}

			//See if the marker is within the current bounds of the map
			//  If not, start a timer to move the marker into view.
			//  We're using a timer because, if the user
			//  shuffles rapidly between chart positions
			//  we're going to have a lot of useless pans
			if (!map.getBounds().contains(markerCoord)) {
				//First, cancel out the existing timer
				this._cancelHoverTimer();

				//Start a new one
				this._currentHoverTimer = window.setTimeout(function() {
					me._currentHoverTimer = null;
					me._map?.panTo(markerCoord);
				}, this.options.hoverPanTimeout);
			}

			//Add the point anyway
			this._currentPointMarker = L.marker(markerCoord, {
				icon: icon
			}).addTo(map);
		},

		_getProfileDataSource: function(): ProfileDataSource {
			var labels: string[] = [];
			var values: number[] = [];

			for (var i = 0; i < this._profileData.profile.length; i ++) {
				var profileDataItem = this._profileData.profile[i];
				labels.push(Math.round(profileDataItem.displayDistance) + ' ' + this._profileData.distanceUnit);
				values.push(profileDataItem.displayAlt);
			}

			return {
				labels: labels,
				values: values
			};
		},

		_tryGetActivePoint: function(): WpTripSummaryAltitudeProfilePoint|null {
			var activePoint = this._chart?.tooltip?._active?.[0];
			if (activePoint == null) {
				return null;
			}

			if (!Object.prototype.hasOwnProperty.call(activePoint, '_index')) {
				return null;
			}

			if (activePoint._index == null) {
				return null;
			}

			return this._profileData.profile[activePoint._index] || null;
		},

		_determineYAxisStepSize: function(): number {
			var deltaAlt = Math.abs(this._profileInfo.maxAltitude.value
				- this._profileInfo.minAltitude.value);

			//If between the minimum altitude and maximum altitude
			//  the difference is greater than 1000 units
			//  use a step size of 100
			if (deltaAlt >= 1000) {
				return 100;
			}
			//If between 500 and 1000, use a step size of 70
			if (deltaAlt > 500) {
				return 70;
			}
			//If between 100 and 500, use a step size of 50
			if (deltaAlt > 100) {
				return 50;
			}

			//If below or at most 100, use a step size of 10
			return 10;
		},

		_createProfileChart: function(context: CanvasRenderingContext2D): void {
			var me = this;
			var dataSource = this._getProfileDataSource();
			// Chart.js is supplied by the existing WordPress script dependency, without a module import.
			var Chart = (window as Window & { Chart?: ProfileChartConstructor }).Chart;
			if (Chart == null) {
				throw new Error('Chart.js is required');
			}

			me._chart = new Chart(context, {
				type: 'line',

				data: {
					labels: dataSource.labels,
					datasets: [{
						borderColor: me.options.chartLineColor,
						data: dataSource.values
					}]
				},

				options: {
					legend: {
						display: false
					},

					scales: {
						yAxes: [{
							ticks: {
								stepSize: me._determineYAxisStepSize()
							}
						}]
					},

					onHover: function(event, data) {
						var point = me._tryGetActivePoint();
						if (point) {
							me._highlightProfilePoint(point);
						}
					},

					tooltips: {
						position: 'nearest',
						intersect: false,
						displayColors: false,
						backgroundColor: me.options.tooltipBackgroundColor,
						callbacks: {
							beforeLabel: function() {
								return '';
							},
							label: function(item, data) {
								return me.options.labels.altitude + ' ' + item.yLabel;
							},
							beforeTitle: function(item, data) {
								return me.options.labels.distance + ' ';
							},
							afterLabel: function(item, data) {
								return me._profileData.heightUnit;
							}
						}
					},

					hover: {
						animationDuration: 0
					}
				}
			});
		},

		_showProfileChart: function(): void {
			var element = this._getContainerElement();
			element.style.display = 'block';

			this._canvas = L.DomUtil.create('canvas', 'abp01-techbox-altitude-profile',
				this._chartContainer);

			var context = this._canvas
				.getContext('2d');

			if (context == null) {
				throw new Error('A 2D canvas context is required');
			}

			this._createProfileChart(context);

			L.DomEvent.on(this._chartContainer,
				'mouseleave',
				this._handleChartAreaLeave,
				this);
		},

		_getContainerElement: function(): HTMLElement {
			return this._chartContainer;
		},

		_hideProfileChart: function(): void {
			// Closing or removing the control must also stop a pending hover pan.
			this._cancelHoverTimer();
			var element = this._getContainerElement();
			element.style.display = 'none';

			if (this._chart != null) {
				//Remove the currently highlighted point from the map
				this._removeCurrentHighlightedProfilePoint();

				//Unbind event listeners
				L.DomEvent.off(this._chartContainer,
					'mouseleave',
					this._handleChartAreaLeave,
					this);

				//Destroy chart
				this._chart.destroy();
				this._chart = null;

				//Empty chart container
				L.DomUtil.empty(this._chartContainer);
				this._canvas = null;
			}
		},

		_handleChartAreaLeave: function(): void {
			//When the mouse pointer leaves the chart area,
			//  remove the map marker that highlights
			//  the current point on the profile
			//  and cancel the hover timer, so that
			//  the map won't needlessly move
			this._cancelHoverTimer();
			this._removeCurrentHighlightedProfilePoint();
		},

		_createButton: function(): HTMLElement {
			var buttonInfo = L.DomUtil.createMapButton({
				handleButtonClicked: this._handleButtonClicked,
				eventContext: this,
				iconCssClass: 'dashicons-chart-area',
				additionalCssClass: 'abp01-map-altitude-profile-btn'
			});

			this._buttonElement = buttonInfo.buttonElement;
			return buttonInfo.container;
		},

		_handleButtonClicked: function(event: Event): void {
			//Toggle chart on or off
			if (this._chart == null) {
				this._showProfileChart();
			} else {
				this._hideProfileChart();
			}

			L.DomEvent.preventDefault(event);
			L.DomEvent.stopPropagation(event);
		},

		initialize: function(chartContainer: string|HTMLElement,
			profileData: WpTripSummaryAltitudeProfileData,
			profileInfo: WpTripSummaryTrackInfo,
			options?: L.Control.AltitudeProfileOptions): void {
			if (chartContainer == null) {
				throw new Error('Container is required');
			}

			if (profileData == null) {
				throw new Error('Profile data is required');
			}

			if (profileInfo == null) {
				throw new Error('Profile info is required');
			}

			var container = L.DomUtil.get(chartContainer);
			if (container == null) {
				throw new Error('Container was not found');
			}

			this._chartContainer = container;
			this._profileData = profileData;
			this._profileInfo = profileInfo;

			L.Util.setOptions(this, options || {});
		},

		onAdd: function(map: L.Map): HTMLElement {
			this._map = map;
			return this._createButton();
		},

		onRemove: function(map: L.Map): void {
			//Unbind toggler event listeners
			if (this._buttonElement != null) {
				L.DomEvent.off(this._buttonElement,
					'click',
					this._handleButtonClicked,
					this);
			}

			//Destroy chart if shown
			if (this._chart != null) {
				this._hideProfileChart();
			}

			//Cleanup the rest of stuff
			this._buttonElement = null;
			// Leaflet still uses _map after onRemove returns and clears it itself.
		}
	} satisfies Partial<AltitudeProfileInstance> & ThisType<AltitudeProfileInstance>) as typeof L.Control.AltitudeProfile;

	L.control.altitudeProfile = function(chartContainer: string|HTMLElement,
		profileData: WpTripSummaryAltitudeProfileData,
		profileInfo: WpTripSummaryTrackInfo,
		options?: L.Control.AltitudeProfileOptions): L.Control.AltitudeProfile {

		return new L.Control.AltitudeProfile(chartContainer, profileData, profileInfo, options);
	};
})(window.abp01Leaflet);
