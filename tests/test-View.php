<?php

use Yoast\PHPUnitPolyfills\Polyfills\AssertStringContains;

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

class ViewTests extends WP_UnitTestCase {
	use ViewerTestDataHelpers;
	use AdminTestDataHelpers;
	use AssertStringContains;

	protected function setUp(): void {
		parent::setUp();
		TestFrontendTheme::reset();
	}

	protected function tearDown(): void {
		parent::tearDown();
		TestFrontendTheme::reset();
	}
	
	public function test_viewCorrectlyInitialized_withoutCustomThemeClass(): void {
		$view = $this->_getInitializedView();
		$this->assertTrue($view->isUsingTheme('Abp01_FrontendTheme_Decorator'));
	}

	public function test_viewCorrectlyInitialized_withCustomThemeClass(): void {
		$this->_registerTestThemeClass();
		$view = $this->_getInitializedView();
		$this->assertTrue($view->isUsingTheme('TestFrontendTheme'));
	}

	private function _registerTestThemeClass(): void {
		add_filter('abp01_get_frotend_theme_class', function(?string $currentThemeClass): string {
			return 'TestFrontendTheme';
		});
	}

	public function test_canEnqueueFrontendViewerScripts_withLocalization(): void {
		$view = $this->_getInitializedView();

		$view->includeFrontendViewerScripts(Abp01_TranslatedScriptMessages::getFrontendViewerScriptTranslations());
		$this->_assertScriptEnqueuedWithTranslations(Abp01_Includes::JS_ABP01_FRONTEND_MAIN, 
			'abp01Settings', 
			'abp01FrontendL10n');
	}

	private function _assertScriptEnqueuedWithTranslations(string $handle, string ...$localizationVarNames) {
		$this->assertTrue(wp_script_is($handle, 'enqueued'));
		if (!empty($localizationVarNames)) {
			foreach ($localizationVarNames as $varName) {
				$this->assertTrue(wp_script_has_localization($handle, 
					$varName));
			}
		}
	}

	public function test_canEnqueueFrontendViewerScripts_withoutLocalization(): void {
		$view = $this->_getInitializedView();

		$view->includeFrontendViewerScripts(array());

		$this->_assertScriptEnqueuedWithTranslations(Abp01_Includes::JS_ABP01_FRONTEND_MAIN, 
			'abp01Settings');
	}

	public function test_canEnqueueFrontendViewerStyles(): void {
		$this->_registerTestThemeClass();
		$view = $this->_getInitializedView();

		$view->includeFrontendViewerStyles();
		$this->assertTrue(TestFrontendTheme::areFrontendViewerStylesIncluded());
	}

	public function test_canRenderFrontendTeaser(): void {
		$this->_registerTestThemeClass();
		$view = $this->_getInitializedView();

		$data = $this->_getRandomFrontendTopTeaserData();
		$teaser = $view->renderFrontendTeaser($data);

		$this->assertEquals(TestFrontendTheme::GENERATED_TEASER_CODE, $teaser);
		$this->assertTrue(TestFrontendTheme::areFrontendViewerHelpersIncluded());
		$this->assertTrue(TestFrontendTheme::isTeaserRenderedWithData($data));
	}

	public function test_canRenderFrontendViewer(): void {
		$this->_registerTestThemeClass();
		$view = $this->_getInitializedView();

		$dataset = array(
			$this->_getRandomHikingTripData(),
			$this->_getRandomBikingTripData(),
			$this->_getRandomTrainRideTripData()
		);

		foreach ($dataset as $data) {
			$viewer = $view->renderFrontendViewer($data);

			$this->_assertCoreViewerCodeCorrect($viewer);
			$this->_assertViewerCodeHasViewerJsVars($viewer);

			$this->assertTrue(TestFrontendTheme::areFrontendViewerHelpersIncluded());
			$this->assertTrue(TestFrontendTheme::isViewerRenderedWithData($data));
			TestFrontendTheme::reset();
		}
	}

	private function _assertCoreViewerCodeCorrect(?string $viewer): void {
		$this->assertNotEmpty($viewer);
		$this->assertStringEndsWith(TestFrontendTheme::GENERATED_VIEWER_CODE, $viewer);
	}

	private function _assertViewerCodeHasViewerJsVars(string $viewer): void {
		$this->assertStringContainsString('<script type="text/javascript">', $viewer);
		$this->assertStringContainsString('var abp01_imgBase', $viewer);
		$this->assertStringContainsString('var abp01_ajaxUrl', $viewer);
		$this->assertStringContainsString('var abp01_ajaxGetTrackAction', $viewer);
		$this->assertStringContainsString('var abp01_downloadTrackAction', $viewer);
		$this->assertStringContainsString('var abp01_hasInfo', $viewer);
		$this->assertStringContainsString('var abp01_hasTrack', $viewer);
		$this->assertStringContainsString('var abp01_postId', $viewer);
		$this->assertStringContainsString('var abp01_nonceGet', $viewer);
		$this->assertStringContainsString('var abp01_nonceDownload', $viewer);
		$this->assertStringContainsString('</script>', $viewer);
	}

	public function test_canRenderAdminSettingsPage(): void {
		$view = $this->_getInitializedView();
		$data = $this->_generateAdminSettingsData();

		$settingsPage = $view->renderAdminSettingsPage($data);
		
		$this->assertNotEmpty($settingsPage);
		$this->_assertAdminSettingsPageHasScriptVars($settingsPage);
		$this->_assertAdminSettingsPageBasicStructureCorrect($settingsPage);
	}

	private function _assertAdminSettingsPageHasScriptVars(string $settingsPage): void {
		$this->assertStringContainsString('<script type="text/javascript">', $settingsPage);
		$this->assertStringContainsString('var abp01_nonce', $settingsPage);
		$this->assertStringContainsString('var abp01_ajaxSaveAction', $settingsPage);
		$this->assertStringContainsString('var abp01_ajaxBaseUrl', $settingsPage);
		$this->assertStringContainsString('</script>', $settingsPage);
	}

	private function _assertAdminSettingsPageBasicStructureCorrect(string $settingsPage): void {
		$this->assertStringContainsString('<div id="abp01-settings-page" class="abp01-bootstrap abp01-page">', $settingsPage);
		$this->assertStringContainsString('<form id="abp01-settings-form" method="post">', $settingsPage);
		$this->assertStringContainsString('<div id="abp01-admin-settings-menu-container" class="abp01-page-side-bar-content">', $settingsPage);
		$this->assertStringContainsString('<div class="tab-content abp01-page-workspace-content">', $settingsPage);
		$this->assertStringContainsString('<div id="abp01-general-settings"', $settingsPage);
		$this->assertStringContainsString('<div id="abp01-viewer-settings"', $settingsPage);
		$this->assertStringContainsString('<div id="abp01-map-settings"', $settingsPage);
		$this->assertStringContainsString('<div class="apb01-settings-save">', $settingsPage);
		$this->assertStringContainsString('<div id="abp01-predefined-tile-layers-window" class="modal fade abp01-modal-window" aria-hidden="true" tabindex="-1">', $settingsPage);
	}

	public function test_canRenderAdminAboutPage(): void {
		$view = $this->_getInitializedView();
		$data = $this->_generateAboutPageData();

		$aboutPage = $view->renderAdminAboutPage($data);

		$this->assertNotEmpty($aboutPage);
		$this->_assertAdminAboutPageBasicStructureCorrect($aboutPage);
	}

	private function _assertAdminAboutPageBasicStructureCorrect(string $aboutPage): void {
		$this->assertStringContainsString('<div id="abp01-about-page" class="abp01-bootstrap abp01-page">', $aboutPage);
		$this->assertStringContainsString('<h2 class="abp01-page-title">', $aboutPage);
		$this->assertStringContainsString('<div id="abp01-admin-help-plugin-info-container" class="abp01-page-side-bar-content">', $aboutPage);
		$this->assertStringContainsString('<div id="abp01-about-info">', $aboutPage);
		$this->assertStringContainsString('<table id="abp01-about-info-listing" class="table table-hover table-striped">', $aboutPage);
		$this->assertStringContainsString('<div id="abp01-about-actions">', $aboutPage);
		$this->assertStringContainsString('<div class="abp01-rounded-container abp01-page-workspace-inner">', $aboutPage);
	}

	public function test_canRenderAdminLookupPage(): void {
		$view = $this->_getInitializedView();
		$data = $this->_generateAdminLookupPageData();

		$lookupPage = $view->renderAdminLookupPage($data);

		$this->assertNotEmpty($lookupPage);
		$this->_assertAdminLookupPageHasScriptVars($lookupPage);
		$this->_assertAdminLookupPageBasicStructureCorrect($lookupPage);
	}

	private function _assertAdminLookupPageHasScriptVars(string $lookupPage): void {
		$this->assertStringContainsString('<script type="text/javascript">', $lookupPage);
		$this->assertStringContainsString('var abp01_getLookupNonce', $lookupPage);
		$this->assertStringContainsString('var abp01_addLookupNonce', $lookupPage);
		$this->assertStringContainsString('var abp01_editLookupNonce', $lookupPage);
		$this->assertStringContainsString('var abp01_deleteLookupNonce', $lookupPage);
		$this->assertStringContainsString('var abp01_ajaxUrl', $lookupPage);
		$this->assertStringContainsString('var abp01_ajaxGetLookupAction', $lookupPage);
		$this->assertStringContainsString('var abp01_ajaxAddLookupAction', $lookupPage);
		$this->assertStringContainsString('var abp01_ajaxEditLookupAction', $lookupPage);
		$this->assertStringContainsString('var abp01_ajaxDeleteLookupAction', $lookupPage);
		$this->assertStringContainsString('</script>', $lookupPage);
	}

	private function _assertAdminLookupPageBasicStructureCorrect(string $lookupPage) {
		$this->assertStringContainsString('<div id="abp01-admin-lookup-page" class="abp01-bootstrap abp01-page">', $lookupPage);
		$this->assertStringContainsString('<div id="abp01-edit-lookup-window" class="modal modal-lg fade abp01-modal-window" tabindex="-1" aria-labelledby="abp01-edit-lookup-window-title" aria-hidden="true">', $lookupPage);
		$this->assertStringContainsString('<div id="abp01-admin-lookup-data-menu-container" class="abp01-page-side-bar-content">', $lookupPage);
		$this->assertStringContainsString('<div class="abp01-lookup-data-mgmt-context-item-container-link">', $lookupPage);
		$this->assertStringContainsString('<div class="abp01-lookup-data-mgmt-context-item-container">', $lookupPage); 
		$this->assertStringContainsString('<div class="abp01-rounded-container abp01-page-workspace-inner">', $lookupPage);
		$this->assertStringContainsString('<table id="abp01-admin-lookup-listing" class="table table-hover table-striped">', $lookupPage);
		$this->assertStringContainsString('<script id="tpl-abp01-lookupDataRow" type="text/x-kite">', $lookupPage);
	}

	public function test_canRenderAdminTripSummaryEditor(): void {
		$view = $this->_getInitializedView();
		$data = $this->_generateAdminTripSummaryEditorData();

		$editor = $view->renderAdminTripSummaryEditor($data);

		$this->assertNotEmpty($editor);
		$this->_assertAdminViewHelperFunctionsExist();
		$this->_assertAdminEditorHasScriptVars($editor);
		$this->_assertAdminEditorBasicStructureCorrect($editor);
	}

	private function _assertAdminViewHelperFunctionsExist(): void {
		$expectedFunctions = array(
			'abp01_render_partial_view',
			'abp01_extract_value_from_data',
			'abp01_render_difficulty_level_options',
			'abp01_render_checkbox_option',
			'abp01_render_select_option',
			'abp01_render_checkbox_options',
			'abp01_render_select_options'
		);

		foreach ($expectedFunctions as $fn) {
			$this->assertTrue(function_exists($fn));
		}
	}

	private function _assertAdminEditorHasScriptVars(string $editor): void {
		$this->assertStringContainsString('<script type="text/javascript">', $editor);
		$this->assertStringContainsString('var abp01_imgBase', $editor);
		$this->assertStringContainsString('var abp01_ajaxUrl', $editor);
		$this->assertStringContainsString('var abp01_editInfoNonce', $editor);
		$this->assertStringContainsString('var abp01_ajaxEditInfoAction', $editor);
		$this->assertStringContainsString('var abp01_uploadTrackNonce', $editor);
		$this->assertStringContainsString('var abp01_ajaxUploadTrackAction', $editor);
		$this->assertStringContainsString('var abp01_ajaxGetTrackAction', $editor);
		$this->assertStringContainsString('var abp01_clearTrackNonce', $editor);
		$this->assertStringContainsString('var abp01_ajaxClearTrackAction', $editor);
		$this->assertStringContainsString('var abp01_clearInfoNonce', $editor);
		$this->assertStringContainsString('var abp01_ajaxClearInfoAction', $editor);
		$this->assertStringContainsString('var abp01_tourType', $editor);
		$this->assertStringContainsString('var abp01_uploadMaxFileSize', $editor);
		$this->assertStringContainsString('var abp01_uploadChunkSize', $editor);
		$this->assertStringContainsString('var abp01_uploadKey', $editor);
		$this->assertStringContainsString('var abp01_postId', $editor);
		$this->assertStringContainsString('var abp01_hasTrack', $editor);
		$this->assertStringContainsString('var abp01_hasInfo', $editor);
		$this->assertStringContainsString('var abp01_baseTitle', $editor);
		$this->assertStringContainsString('</script>', $editor);
	}

	private function _assertAdminEditorBasicStructureCorrect(string $editor): void {
		$this->assertStringContainsString('<div id="abp01-techbox-editor" style="display:none;">', $editor);
		$this->assertStringContainsString('<div id="abp01-editor-wrapper" class="abp01-editor-wrapper">', $editor);
		$this->assertStringContainsString('<script id="tpl-abp01-formInfo-unselected" type="text/x-kite">', $editor);
		$this->assertStringContainsString('<script id="tpl-abp01-formInfo-bikeTour" type="text/x-kite">', $editor);
		$this->assertStringContainsString('<script id="tpl-abp01-formInfo-hikingTour" type="text/x-kite">', $editor);
		$this->assertStringContainsString('<script id="tpl-abp01-formInfo-trainRide" type="text/x-kite">', $editor);
		$this->assertStringContainsString('<script id="tpl-abp01-formMap-unselected" type="text/x-kite">', $editor);
		$this->assertStringContainsString('<script id="tpl-abp01-progress-container" type="text/x-kite">', $editor);
		$this->assertStringContainsString('<script id="tpl-abp01-formMap-uploaded" type="text/x-kite">', $editor);
	}

	public function test_canRenderAdminTripSummaryEditorLauncherMetabox(): void {
		$view = $this->_getInitializedView();
		$data = $this->_getAdminEditorLauncherMetaboxData();

		$launcherMetabox = $view->renderAdminTripSummaryEditorLauncherMetabox($data);

		$this->assertNotEmpty($launcherMetabox);
		$this->_assertAdminViewHelperFunctionsExist();
		$this->_assertAdminEditorLauncherMetaboxBasicStructureCorrect($launcherMetabox);
	}

	private function _assertAdminEditorLauncherMetaboxBasicStructureCorrect(string $launcherMetabox): void {
		$this->assertStringContainsString('<div id="abp01-editor-launcher-root">', 
			$launcherMetabox);
		$this->assertStringContainsString('<div id="abp01-editor-launcher-status">', 
			$launcherMetabox);
		$this->assertStringContainsString('<div id="abp01-editor-launcher-actions">', 
			$launcherMetabox);
	}

	public function test_canRenderAdminLogEntryMetabox(): void {
		$view = $this->_getInitializedView();
		$data = $this->_generateAdminPostLogEntriesViewModel();

		$logEntriesMetabox = $view->renderAdminTripSummaryLogEditor($data);

		$this->assertNotEmpty($logEntriesMetabox);
		$this->_assertLogEntriesMetaboxStructureCorrect($logEntriesMetabox);
	}

	private function _assertLogEntriesMetaboxStructureCorrect(string $logEntriesMetabox): void {
		$this->assertStringContainsString('<script type="text/javascript">', 
			$logEntriesMetabox);
		$this->assertStringContainsString('<div id="abp01-tripSummaryLog-adminRoot" class="abp01-bootstrap hide-if-no-js">', 
			$logEntriesMetabox);
		$this->assertStringContainsString('<div class="wpts-trip-summary-log-listingContainer table-responsive">', 
			$logEntriesMetabox);

		$this->assertStringContainsString('table id="abp01-trip-summary-log-listingTable"', 
			$logEntriesMetabox);
		$this->assertStringContainsString('<div class="wpts-trip-summary-log-controls">', 
			$logEntriesMetabox);
		$this->assertStringContainsString('<button id="abp01-addTripSummary-logEntry"', 
			$logEntriesMetabox);
		$this->assertStringContainsString('<button id="abp01-clearTripSummary-log"', 
			$logEntriesMetabox);

		$this->assertStringContainsString('<div id="abp01-tripSummaryLog-formContainer" class="modal modal-lg fade abp01-modal-window" tabindex="-1" aria-labelledby="abp01-tripSummaryLog-formTitle" aria-hidden="true" style="display: none;">', 
			$logEntriesMetabox);
		$this->assertStringContainsString('<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">', 
			$logEntriesMetabox);
		$this->assertStringContainsString('<script id="tpl-abp01-logEntryRow" type="text/x-kite">', 
			$logEntriesMetabox);
	}

	public function test_canRenderAdminLogEntryLauncherStatusMetaboxItem(): void {
		$view = $this->_getInitializedView();

		foreach (array(0, 1) as $logEntryCount) {
			$log = $this->_generateRouteLogviewModel($logEntryCount);
			$data = $this->_generateAdminPostLogEntriesMetaboxStatusItemViewModel($log);
			$statusItem = $view->renderAdminTripSummaryLogEditorMetaboxStatusItem($data);

			$this->assertNotEmpty($statusItem);
			$this->_assertAdminTripSummaryLogEditorMetaboxStatusItemCorrect($statusItem, $logEntryCount > 0);
		}
	}

	private function _assertAdminTripSummaryLogEditorMetaboxStatusItemCorrect(string $statusItem, bool $hasLogEntries): void {
		$expectedIcon = $hasLogEntries ? 'dashicons-yes-alt' : 'dashicons-dismiss';
		$expectedStatus = $hasLogEntries
			? esc_html__('Trip summary log is present for this post', 'abp01-trip-summary')
			: esc_html__('Trip summary log is not present for this post', 'abp01-trip-summary');
		
		$expectedLabel = esc_html__('Trip summary log', 'abp01-trip-summary');

		$this->assertStringContainsString('<div id="abp01-editor-launcher-status-trip-summary-logs" class="abp01-editor-launcher-status-item">',
			$statusItem);
		$this->assertStringContainsString('<span class="launcher-icon dashicons ' . $expectedIcon . '"></span>',
			$statusItem);
			
		$this->assertStringContainsString('data-status-text="' . $expectedStatus . '"', $statusItem);
		$this->assertStringContainsString('data-action="abp01-goToLogEntries"', $statusItem);
		$this->assertStringContainsString('class="status-text launch-editor-trigger">' . $expectedLabel . '</a>',
			$statusItem);
	}

	private function _getInitializedView(): Abp01_View {
		$view = $this->_getView();
		$view->initView();
		return $view;
	}

	private function _getView(): Abp01_View {
		return new Abp01_View();
	}
}
