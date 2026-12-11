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
/// <reference types="urijs" />
/// <reference types="lodash" />
/// <reference path="../abp01-common.d.ts" />
/// <reference path="../components/abp01-modal.d.ts" />
/// <reference path="../components/abp01-alert-inline.d.ts" />
/// <reference path="../components/abp01-progress-modal.d.ts" />
/// <reference path="../components/abp01-confirm-dialog-modal.d.ts" />
/// <reference path="../components/abp01-numeric-stepper.d.ts" />
/// <reference path="./abp01-admin-log-entries.d.ts" />
(function ($) {
    'use strict';
    var context;
    var logEntryFormLastValues;
    var logEntryFormState = {
        isOpen: false
    };
    var progressBar = null;
    var editorModal = null;
    var confirmModal = null;
    var listingResult = null;
    var formResult = null;
    var isBusy = false;
    var tplLogEntryRow = null;
    function escapeHtml(value) {
        return (window.lodash || window._)?.escape(value || '') || '';
    }
    function getLogEntryRowTemplate() {
        if (!tplLogEntryRow) {
            tplLogEntryRow = window.kite('#tpl-abp01-logEntryRow');
        }
        if (tplLogEntryRow == null) {
            throw new Error('Log entry template is unavailable');
        }
        return tplLogEntryRow;
    }
    function renderLogEntryRowAndAppendToTable(logEntry, formattedLogEntry) {
        // Formatted isPublic is a translated string, 
        // so it must not replace the boolean used by Kite.
        var templateData = {
            ...logEntry,
            date: formattedLogEntry?.date ?? logEntry.date,
            timeInHours: formattedLogEntry?.timeInHours ?? String(logEntry.timeInHours ?? '')
        };
        var newRow = getLogEntryRowTemplate()(templateData);
        var $listingTable = $('#abp01-trip-summary-log-listingTable');
        var $container = $listingTable.find('tbody');
        $container.append(newRow);
        checkLogEntriesTableRowCountAndUpdateLayout($listingTable);
    }
    function updateLogEntryRow(logEntryId, logEntry, formattedLogEntry) {
        var $row = $('#abp01-trip-summary-log-listingRow-' + logEntryId);
        var $auxRow = $('#abp01-trip-summary-log-listingRowAux-' + logEntryId);
        if ($row.length) {
            $row.find('td.wpts-cell-rider').text(logEntry.rider || '-');
            $row.find('td.wpts-cell-date').text(formattedLogEntry?.date || logEntry.date || '-');
            $row.find('td.wpts-cell-timeInHours').text(formattedLogEntry?.timeInHours || String(logEntry.timeInHours ?? '-'));
            $row.find('td.wpts-cell-vehicle').text(logEntry.vehicle || '-');
            $row.find('td.wpts-cell-gear').text(logEntry.gear || '-');
            $row.find('td.wpts-cell-isPublic').text(formattedLogEntry?.isPublic || '');
        }
        if ($auxRow.length) {
            $auxRow.find('td.wpts-cell-notes').text(logEntry.notes || '-');
        }
    }
    function removeLogEntryRow(logEntryId) {
        var $listingTable = $('#abp01-trip-summary-log-listingTable');
        var $row = $('#abp01-trip-summary-log-listingRow-' + logEntryId);
        var $auxRow = $('#abp01-trip-summary-log-listingRowAux-' + logEntryId);
        if ($auxRow.length) {
            $auxRow.remove();
        }
        if ($row.length) {
            $row.remove();
            checkLogEntriesTableRowCountAndUpdateLayout($listingTable);
        }
    }
    function removeAllLogEntriesRows() {
        var $listingTable = $('#abp01-trip-summary-log-listingTable');
        var $rows = $listingTable.find('tbody tr');
        $rows.remove();
        checkLogEntriesTableRowCountAndUpdateLayout($listingTable);
    }
    function checkLogEntriesTableRowCountAndUpdateLayout($listingTable) {
        var $rows = $listingTable.find('tbody tr');
        if ($rows.length > 0) {
            $listingTable.show();
            $('#abp01-tripSummaryLog-noLogEntries').hide();
            $('#abp01-clearTripSummary-log').show();
            updateTripSummaryLogLauncherStatusItem(true);
        }
        else {
            $listingTable.hide();
            $('#abp01-tripSummaryLog-noLogEntries').show();
            $('#abp01-clearTripSummary-log').hide();
            updateTripSummaryLogLauncherStatusItem(false);
        }
    }
    function getContext() {
        return {
            postId: parseInt(String(window.abp01_postId || 0), 10),
            saveNonce: window['abp01_saveRouteLogEntryNonce'] || '',
            deleteLogEntryNonce: window['abp01_deleteRouteLogEntryNonce'] || '',
            deleteAllRouteLogEntriesNonce: window['abp01_deleteAllRouteLogEntriesNonce'] || '',
            getAdminLogEntryByIdNonce: window['abp01_getAdminLogEntryByIdNonce'] || '',
            ajaxSaveAction: window['abp01_ajaxSaveRouteLogEntryAction'] || '',
            ajaxDeleteLogEntryAction: window['abp01_ajaxDeleteRouteLogEntryAction'] || '',
            ajaxDeleteAllLogEntriesAction: window['abp01_deleteAllRouteLogEntriesAction'] || '',
            ajaxGetAdminlogEntryByIdAction: window['abp01_getAdminlogEntryByIdAction'] || '',
            ajaxBaseUrl: window['abp01_ajaxUrl'] || '',
        };
    }
    function toggleBusy(show, message) {
        isBusy = show;
        $('#abp01-tripSummaryLog-adminRoot, #abp01-tripSummaryLog-formContainer')
            .attr('aria-busy', String(show))
            .find('button').prop('disabled', show);
        if (show) {
            var target = logEntryFormState.isOpen
                ? '#abp01-tripSummaryLog-formContainer .modal-content'
                : '#abp01-tripSummaryLog-adminRoot';
            progressBar = $(target).abp01ProgressModal({
                id: 'abp01-log-progress-container',
                shouldDisableScroll: false,
                style: { width: 'calc(100% - 32px)', maxWidth: 400 }
            });
            progressBar.show(message);
        }
        else {
            progressBar?.hide();
            progressBar = null;
        }
    }
    function displayOperationMessage(success, message) {
        var result = logEntryFormState.isOpen ? formResult : listingResult;
        if (success) {
            result?.success(escapeHtml(message), false);
        }
        else {
            result?.danger(escapeHtml(message), false);
        }
    }
    function getLogEntryFormSaveUrl() {
        return URI(context.ajaxBaseUrl)
            .addSearch('action', context.ajaxSaveAction)
            .addSearch('abp01_postId', context.postId)
            .addSearch('abp01_nonce_log_entry', context.saveNonce)
            .toString();
    }
    function getLogEntryDeleteUrl(logEntryId) {
        return URI(context.ajaxBaseUrl)
            .addSearch('action', context.ajaxDeleteLogEntryAction)
            .addSearch('abp01_postId', context.postId)
            .addSearch('abp01_route_log_entry_id', logEntryId)
            .addSearch('abp01_nonce_log_entry', context.deleteLogEntryNonce)
            .toString();
    }
    function getLogEntriesDeleteUrl() {
        return URI(context.ajaxBaseUrl)
            .addSearch('action', context.ajaxDeleteAllLogEntriesAction)
            .addSearch('abp01_postId', context.postId)
            .addSearch('abp01_nonce_log_entry', context.deleteAllRouteLogEntriesNonce)
            .toString();
    }
    function getGetLogEntryByIdUrl(logEntryId) {
        return URI(context.ajaxBaseUrl)
            .addSearch('action', context.ajaxGetAdminlogEntryByIdAction)
            .addSearch('abp01_postId', context.postId)
            .addSearch('abp01_route_log_entry_id', logEntryId)
            .addSearch('abp01_nonce_log_entry', context.getAdminLogEntryByIdNonce)
            .toString();
    }
    function collectLogEntryFormData() {
        return {
            abp01_route_log_entry_id: $('#abp01-route-log-entry-id').singleVal(),
            abp01_log_rider: $('#abp01-log-rider').singleVal(),
            abp01_log_date: $('#abp01-log-date').singleVal(),
            abp01_log_time: $('#abp01-log-time').singleVal(),
            abp01_log_vehicle: $('#abp01-log-vehicle').singleVal(),
            abp01_log_gear: $('#abp01-log-gear').singleVal(),
            abp01_log_notes: $('#abp01-log-notes').singleVal(),
            abp01_log_ispublic: $('#abp01-log-is-public').is(':checked')
                ? $('#abp01-log-is-public').singleVal()
                : ''
        };
    }
    // Returns a boolean at runtime, but the type predicate 
    // 	also narrows data when the result is true:
    // 	the response is non-null and logEntry is required and non-null. 
    // 	The intersection (&) preserves the other response fields. 
    // A plain boolean return type would not provide this narrowing to callers.
    function hasLogEntry(data) {
        return !!data?.success && !!data.logEntry;
    }
    function saveLogEntry() {
        if (isBusy) {
            return;
        }
        formResult?.hide(false);
        const formValues = collectLogEntryFormData();
        const logEntryId = parseInt(formValues.abp01_route_log_entry_id, 10);
        const isEditing = !isNaN(logEntryId) && logEntryId > 0;
        toggleBusy(true, window.abp01AdminLogEntriesL10n.msgSaveWorking);
        $.ajax(getLogEntryFormSaveUrl(), {
            type: 'POST',
            dataType: 'json',
            cache: false,
            data: formValues
        }).done(function (data) {
            toggleBusy(false);
            if (hasLogEntry(data)) {
                closeAddLogEntryForm();
                updateTripSummaryLogLauncherStatusItem(true);
                if (!isEditing) {
                    renderLogEntryRowAndAppendToTable(data.logEntry, data.formattedLogEntry);
                }
                else {
                    updateLogEntryRow(logEntryId, data.logEntry, data.formattedLogEntry);
                }
                logEntryFormLastValues = formValues;
            }
            else {
                displayOperationMessage(false, data?.message || window.abp01AdminLogEntriesL10n.errCouldNotSaveLogEntry);
            }
        }).fail(function () {
            toggleBusy(false);
            displayOperationMessage(false, window.abp01AdminLogEntriesL10n.errCouldNotSaveLogEntry);
        });
    }
    function openAddLogEntryForm(onShow) {
        if (isBusy) {
            return;
        }
        listingResult?.hide(false);
        formResult?.hide(false);
        onShow?.();
        setLogEntryFormOpen();
        // Bootstrap owns the scroll lock. 
        // The legacy html height lock clips the WordPress page behind it.
        editorModal?.show();
    }
    function setLogEntryFormOpen() {
        logEntryFormState.isOpen = true;
    }
    function setLogEntryFormClosed() {
        logEntryFormState.isOpen = false;
    }
    function closeAddLogEntryForm() {
        if (!isBusy) {
            editorModal?.hide();
        }
    }
    function deleteLogEntry(event) {
        event.preventDefault();
        if (isBusy) {
            return;
        }
        const $me = $(this);
        const logEntryId = parseInt($me.attr('data-log-entry-id') || '', 10);
        const isValidId = Number.isInteger(logEntryId) && logEntryId > 0;
        if (!isValidId) {
            return;
        }
        confirmRemoval(window.abp01AdminLogEntriesL10n.msgConfirmLogEntryRemoval, function () {
            toggleBusy(true, window.abp01AdminLogEntriesL10n.msgDeleteLogEntryWorking);
            $.ajax(getLogEntryDeleteUrl(logEntryId), {
                type: 'POST',
                dataType: 'json',
                cache: false
            }).done(function (data) {
                toggleBusy(false);
                if (data?.success) {
                    displayOperationMessage(true, data.message || window.abp01AdminLogEntriesL10n.msgLogEntryDeleted);
                    removeLogEntryRow(logEntryId);
                }
                else {
                    displayOperationMessage(false, data?.message || window.abp01AdminLogEntriesL10n.errCouldNotDeleteLogEntry);
                }
            }).fail(function () {
                toggleBusy(false);
                displayOperationMessage(false, window.abp01AdminLogEntriesL10n.errCouldNotDeleteLogEntry);
            });
        });
    }
    function setLogEntryFormValues(values) {
        if (!values) {
            return;
        }
        setLogEntryFormTitle(values);
        $('#abp01-route-log-entry-id').val(values.abp01_route_log_entry_id || 0);
        $('#abp01-log-rider').val(values.abp01_log_rider || '');
        $('#abp01-log-gear').val(values.abp01_log_gear || '');
        $('#abp01-log-date').val(values.abp01_log_date || '');
        $('#abp01-log-time').val(values.abp01_log_time || '');
        $('#abp01-log-vehicle').val(values.abp01_log_vehicle || '');
        $('#abp01-log-notes').val(values.abp01_log_notes || '');
        $('#abp01-log-is-public').prop('checked', values.abp01_log_ispublic === 'yes');
    }
    function setLogEntryFormTitle(values) {
        const $formTitle = $('#abp01-tripSummaryLog-formTitle');
        if (parseInt(values.abp01_route_log_entry_id, 10) <= 0) {
            $formTitle.text(window.abp01AdminLogEntriesL10n.lblLogEntryAddFormTitle);
        }
        else {
            $formTitle.text(window.abp01AdminLogEntriesL10n.lblLogEntryEditFormTitle);
        }
    }
    function deleteAllLogEntries() {
        confirmRemoval(window.abp01AdminLogEntriesL10n.msgConfirmLogAllEntriesRemoval, function () {
            toggleBusy(true, window.abp01AdminLogEntriesL10n.msgDeleteAllLogEntriesWorking);
            $.ajax(getLogEntriesDeleteUrl(), {
                type: 'POST',
                dataType: 'json',
                cache: false
            }).done(function (data) {
                toggleBusy(false);
                if (data?.success) {
                    displayOperationMessage(true, data.message || window.abp01AdminLogEntriesL10n.msgLogAllEntriesDeleted);
                    removeAllLogEntriesRows();
                    updateTripSummaryLogLauncherStatusItem(false);
                }
                else {
                    displayOperationMessage(false, data?.message || window.abp01AdminLogEntriesL10n.errCouldNotDeleteAllLogEntries);
                }
            }).fail(function () {
                toggleBusy(false);
                displayOperationMessage(false, window.abp01AdminLogEntriesL10n.errCouldNotDeleteAllLogEntries);
            });
        });
    }
    function openEditLogEntry(event) {
        event.preventDefault();
        if (isBusy) {
            return;
        }
        const $me = $(this);
        const logEntryId = parseInt($me.attr('data-log-entry-id') || '', 10);
        const isValidId = Number.isInteger(logEntryId) && logEntryId > 0;
        if (!isValidId) {
            return;
        }
        toggleBusy(true, window.abp01AdminLogEntriesL10n.msgLoadAdminLogEntryByIdForEditing);
        $.ajax(getGetLogEntryByIdUrl(logEntryId), {
            type: 'GET',
            dataType: 'json',
            cache: false
        }).done(function (data) {
            toggleBusy(false);
            if (hasLogEntry(data)) {
                var logEntry = data.logEntry;
                openAddLogEntryForm(function () {
                    var newFormValues = $.extend({}, logEntryFormLastValues, {
                        abp01_route_log_entry_id: String(logEntryId),
                        abp01_log_rider: (logEntry.rider || ''),
                        abp01_log_date: (logEntry.date || ''),
                        abp01_log_time: String(logEntry.timeInHours ?? ''),
                        abp01_log_vehicle: (logEntry.vehicle || ''),
                        abp01_log_gear: (logEntry.gear || ''),
                        abp01_log_notes: (logEntry.notes || ''),
                        abp01_log_ispublic: logEntry.isPublic ? 'yes' : 'no'
                    });
                    setLogEntryFormValues(newFormValues);
                });
            }
            else {
                displayOperationMessage(false, data?.message || window.abp01AdminLogEntriesL10n.errCouldNotLoadAdminLogEntryDataById);
            }
        }).fail(function () {
            toggleBusy(false);
            displayOperationMessage(false, window.abp01AdminLogEntriesL10n.errCouldNotLoadAdminLogEntryDataById);
        });
    }
    function initEvents() {
        $(document).on('click', '#abp01-addTripSummary-logEntry', function () {
            openAddLogEntryForm(function () {
                var newFormValues = $.extend({}, logEntryFormLastValues, {
                    abp01_route_log_entry_id: '0',
                    abp01_log_notes: '',
                    abp01_log_time: '1'
                });
                setLogEntryFormValues(newFormValues);
            });
        });
        $(document).on('click', '.abp01-close-tripSummaryLog-form', closeAddLogEntryForm);
        $(document).on('click', '#abp01-cancel-logEntry', closeAddLogEntryForm);
        $(document).on('click', '#abp01-save-logEntry', saveLogEntry);
        $(document).on('click', '#abp01-tripSummaryLog-adminRoot [rel="logentry-item-delete"]', deleteLogEntry);
        $(document).on('click', '#abp01-tripSummaryLog-adminRoot [rel="logentry-item-edit"]', openEditLogEntry);
        $(document).on('click', '#abp01-clearTripSummary-log', deleteAllLogEntries);
        $(document)
            .on('click', 'a[data-action=abp01-goToLogEntries]', {}, function () {
            $([document.documentElement, document.body]).animate({
                scrollTop: $('#abp01-tripSummaryLog-adminRoot').offset()?.top || 0
            }, 1000);
        });
    }
    function initForm() {
        $('#abp01-log-date').datepicker({
            dateFormat: 'yy-mm-dd'
        });
        $('#abp01-log-time').abp01NumericStepper({
            minValue: 1,
            maxValue: 1000,
            defaultValue: 1
        });
    }
    function setupKiteFormatters() {
        window.kite.formatters['esc-html'] = function (v) {
            return escapeHtml(v);
        };
    }
    function initFormState() {
        context = getContext();
        logEntryFormLastValues = collectLogEntryFormData();
    }
    function updateTripSummaryLogLauncherStatusItem(hasLogEntries) {
        const $statusItem = $('#abp01-editor-launcher-status-trip-summary-logs');
        getEditorHost().toggleEnhancedEditorStatusItemIcon?.($statusItem, hasLogEntries);
        getEditorHost().toggleEnhancedEditorStatusItemText?.($statusItem, hasLogEntries, window.abp01AdminLogEntriesL10n.lblTripSummaryLogPresent, window.abp01AdminLogEntriesL10n.lblTripSummaryLogNotPresent);
        refreshTooltips();
    }
    function initTooltips() {
        getEditorHost().addSimpleTooltip?.('abp01-editor-launcher-status-trip-summary-logs a');
    }
    function cleanupTooltips() {
        getEditorHost().cleanupTooltip?.('abp01-editor-launcher-status-trip-summary-logs a');
    }
    function refreshTooltips() {
        cleanupTooltips();
        initTooltips();
    }
    function getEditorHost() {
        return window.abp01;
    }
    function confirmRemoval(message, onConfirmed) {
        if (isBusy) {
            return;
        }
        confirmModal?.show(message, function (confirmed) {
            var shouldRemove = confirmed && !isBusy;
            if (shouldRemove) {
                listingResult?.hide(false);
                onConfirmed();
            }
        });
    }
    function initControls() {
        listingResult = $('#abp01-log-action-result')
            .abp01AlertInline({
            dismissible: false
        });
        formResult = $('#abp01-log-form-action-result')
            .abp01AlertInline({
            dismissible: false
        });
        confirmModal = $.abp01ConfirmDialogModal({
            id: 'abp01-log-confirm-modal'
        });
        // Keep the modal outside WordPress's post form and the metabox's stacking context.
        editorModal = $('#abp01-tripSummaryLog-formContainer')
            .appendTo(document.body)
            .abp01Modal({
            trigger: null,
            onShow: function () {
                $('#abp01-log-rider').trigger('focus');
            },
            onHide: function () {
                setLogEntryFormClosed();
                $('#abp01-addTripSummary-logEntry').trigger('focus');
            }
        });
    }
    $(function () {
        if (!$('#abp01-tripSummaryLog-adminRoot').length) {
            return;
        }
        initControls();
        initFormState();
        setupKiteFormatters();
        initForm();
        initEvents();
        window.setTimeout(function () {
            initTooltips();
        }, 1000);
    });
})(jQuery);
