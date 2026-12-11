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
/// <reference types="lodash" />
/// <reference path="../abp01-common.d.ts" />

export {};

declare global {
	interface WpTripSummaryAdminLogEntriesContext {
		postId: number;
		saveNonce: string;
		deleteLogEntryNonce: string;
		deleteAllRouteLogEntriesNonce: string;
		getAdminLogEntryByIdNonce: string;
		ajaxSaveAction: string;
		ajaxDeleteLogEntryAction: string;
		ajaxDeleteAllLogEntriesAction: string;
		ajaxGetAdminlogEntryByIdAction: string;
		ajaxBaseUrl: string;
	}

	interface WpTripSummaryLogEntryFormValues {
		abp01_route_log_entry_id: string;
		abp01_log_rider: string;
		abp01_log_date: string;
		abp01_log_time: string;
		abp01_log_vehicle: string;
		abp01_log_gear: string;
		abp01_log_notes: string;
		abp01_log_ispublic: string;
	}

	interface WpTripSummaryAdminLogEntry {
		id: number;
		rider: string|null;
		date: string|null;
		timeInHours: number|null;
		vehicle: string|null;
		gear: string|null;
		notes: string|null;
		isPublic: boolean;
	}

	interface WpTripSummaryFormattedLogEntry {
		date: string;
		timeInHours: string;
		isPublic: string;
	}

	interface WpTripSummaryLogEntryResponse {
		success: boolean;
		message?: string|null;
		logEntry?: WpTripSummaryAdminLogEntry|null;
		formattedLogEntry?: WpTripSummaryFormattedLogEntry|null;
	}

	type WpTripSummaryLogEntryRow = Omit<WpTripSummaryAdminLogEntry, 'timeInHours'> & {
		timeInHours: string;
	};

	interface WpTripSummaryAdminLogEntriesL10N {
		msgSaveWorking: string;
		msgDeleteLogEntryWorking: string;
		msgDeleteAllLogEntriesWorking: string;
		msgLoadAdminLogEntryByIdForEditing: string;
		msgConfirmLogEntryRemoval: string;
		msgConfirmLogAllEntriesRemoval: string;
		msgLogEntryDeleted: string;
		msgLogAllEntriesDeleted: string;
		errCouldNotSaveLogEntry: string;
		errCouldNotDeleteLogEntry: string;
		errCouldNotDeleteAllLogEntries: string;
		errCouldNotLoadAdminLogEntryDataById: string;
		lblLogEntryAddFormTitle: string;
		lblLogEntryEditFormTitle: string;
		lblTripSummaryLogPresent: string;
		lblTripSummaryLogNotPresent: string;
	}

	type WpTripSummaryLogEditorHost = Window['abp01'] & {
		toggleEnhancedEditorStatusItemIcon?: ($item: JQuery, hasAsset: boolean) => void;
		toggleEnhancedEditorStatusItemText?: ($item: JQuery, hasAsset: boolean, present: string, absent: string) => void;
		addSimpleTooltip?: (selector: string) => void;
		cleanupTooltip?: (selector: string) => void;
	};

	// Only the jQuery UI datepicker surface used by the log editor is required here.
	interface JQuery {
		datepicker(options: { dateFormat: string }): JQuery;
	}

	interface Window {
		abp01AdminLogEntriesL10n: WpTripSummaryAdminLogEntriesL10N;
		abp01_postId?: number|string;
		abp01_ajaxUrl: string|null;
		abp01_saveRouteLogEntryNonce?: string;
		abp01_deleteRouteLogEntryNonce?: string;
		abp01_deleteAllRouteLogEntriesNonce?: string;
		abp01_getAdminLogEntryByIdNonce?: string;
		abp01_ajaxSaveRouteLogEntryAction?: string;
		abp01_ajaxDeleteRouteLogEntryAction?: string;
		abp01_deleteAllRouteLogEntriesAction?: string;
		abp01_getAdminlogEntryByIdAction?: string;
		lodash: LoDashFacade;
		_?: LoDashFacade;
	}
}
