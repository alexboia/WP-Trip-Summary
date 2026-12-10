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
/// <reference path="abp01-icon-button.d.ts" />

(function(L) {
	"use strict";

	const VOID_ICON_CSS_CLASS = 'abp01-none';
	const VOID_TARGET_URL = 'javascript:void(0)';

	interface IconButtonInstance extends L.Control.IconButton {
		_targetUrl: string;
		_iconCssClass: string;
		_buttonLinkElement: HTMLAnchorElement|null;

		_hasOnClickListener(): boolean;
		_handleButtonClicked(event: Event): void;

		initialize(
			iconCssClass: string|null,
			targetUrl: string|null,
			options?: L.Control.IconButtonOptions
		): void;
	}
	
	// The prototype supplies only overrides; 
	// Leaflet adds inherited members and uses initialize 
	// as the constructor.
	// Also see: https://blog.master.dev/satisfies-in-typescript/
	L.Control.IconButton = L.Control.extend({
		_targetUrl: VOID_TARGET_URL,
		_iconCssClass: VOID_ICON_CSS_CLASS,
		_buttonLinkElement: null,

		options: {
			position: 'topleft',
			openInNewWindow: false
		},

		initialize(iconCssClass: string|null, 
			targetUrl: string|null, 
			options?: L.Control.IconButtonOptions): void {

			this._iconCssClass = iconCssClass || VOID_ICON_CSS_CLASS;
			this._targetUrl = targetUrl || VOID_TARGET_URL;

			L.Util.setOptions(this, options || {});
		},

		_hasOnClickListener(): boolean {
			return typeof this.options.onClick == 'function';
		},

		_handleButtonClicked(event: Event): void {
			const onClick = this.options.onClick;
			if (typeof onClick == 'function') {
				// Leaflet types all DOM listeners as Event; this handler is registered only for click.
				onClick(event as MouseEvent);
			}

			L.DomEvent.preventDefault(event);
			L.DomEvent.stopPropagation(event);
		},

		onAdd: function(map: L.Map): HTMLElement {
			const container = L.DomUtil.create('div', 
				'leaflet-bar leaflet-control abp01-leaflet-icon-button-container');            

			const buttonLink = L.DomUtil.create('a', 
				'abp01-leaflet-icon-button-link', 
				container);

			buttonLink.href = this._targetUrl;
			if (this._targetUrl != VOID_TARGET_URL && !!this.options.openInNewWindow) {
				buttonLink.target = '_blank';
			}

			//add listener, if specified
			if (this._hasOnClickListener()) {
				L.DomEvent.on(buttonLink, 
					'click', 
					this._handleButtonClicked, 
					this);
			}

			//add icon
			L.DomUtil.create('span', this._iconCssClass, buttonLink);

			//store reference to element
			this._buttonLinkElement = buttonLink;
			return container;
		},

		onRemove: function(map: L.Map): void {
			if (this._hasOnClickListener() 
				&& this._buttonLinkElement != null) {
				L.DomEvent.off(this._buttonLinkElement, 
					'click', 
					this._handleButtonClicked, 
					this);
			}
			
			this._buttonLinkElement = null;
		}
	} satisfies Partial<IconButtonInstance> & ThisType<IconButtonInstance>) as typeof L.Control.IconButton;

	L.control.iconButton = function(iconCssClass: string|null, 
		targetUrl: string|null, 
		options?: L.Control.IconButtonOptions): L.Control.IconButton {
		return new L.Control.IconButton(iconCssClass, 
			targetUrl, 
			options);
	};
})(window.abp01Leaflet);
