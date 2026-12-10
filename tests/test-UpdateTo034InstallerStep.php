<?php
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
class UpdateTo034InstallerStepTests extends WP_UnitTestCase {
	use LookupDataTestHelpers;

	private array $_originalLookupData;

	protected function setUp(): void {
		// The installer uses its own connection and the lookup tables are MyISAM.
		// Restore explicit snapshots instead of starting a WordPress transaction.
		$this->_originalLookupData = $this->_readAllLookupData();
		$this->_clearLookupDataTablesOnly();
		$install = new Abp01_Installer_Service_InstallLookupData($this->_getEnv());
		$this->assertTrue($install->execute());
		global $wpdb;
		$wpdb->delete($this->_getEnv()->getLookupLangTableName(), array('lookup_lang' => 'pl_PL'));
	}

	protected function tearDown(): void {
		$this->_clearLookupDataTablesOnly();
		$this->_restoreAllLookupData($this->_originalLookupData);
	}

	public function test_targetVersion_is034(): void {
		$step = new Abp01_Installer_Step_Update_UpdateTo034($this->_getEnv());
		$this->assertSame('0.3.4', $step->getTargetVersion());
	}

	public function test_execute_addsMissingPolishTranslations(): void {
		$this->_executeStep();
		(new AssertExpectedLookupDataInstalled())->check();
	}

	public function test_execute_preservesExistingTranslationsAndLookupRows(): void {
		global $wpdb;
		$table = $this->_getEnv()->getLookupLangTableName();
		$easyId = $this->_findLookupId('difficultyLevel', 'Easy');
		$wpdb->insert($table, array('ID' => $easyId, 'lookup_lang' => 'pl_PL', 'lookup_label' => 'Moja łatwa trasa'));
		$before = $this->_readAllLookupData();

		$this->_executeStep();

		$after = $this->_readAllLookupData();
		$this->assertEquals($before['lookup'], $after['lookup']);
		foreach ($before['lookupLang'] as $row) {
			$this->assertContains($row, $after['lookupLang']);
		}

		// 27 default items, each translated into ro_RO, fr_FR, de_DE and pl_PL
		$this->assertCount(108, $after['lookupLang']);
	}

	public function test_execute_isIdempotentWhenRetried(): void {
		$this->_executeStep();
		$before = $this->_readAllLookupData();

		$this->_executeStep();

		$this->assertEquals($before, $this->_readAllLookupData());
	}

	public function test_upgradeFrom033_runsPolishStep(): void {
		$update = new Abp01_Installer_Step_Update($this->_getEnv());
		$steps = $this->_computeRequiredStepClasses($update, '0.3.3');

		$this->assertContains('Abp01_Installer_Step_Update_UpdateTo034', $steps);
		$this->assertNotContains('Abp01_Installer_Step_Update_UpdateTo033', $steps);
	}

	private function _executeStep(): void {
		$step = new Abp01_Installer_Step_Update_UpdateTo034($this->_getEnv());
		$this->assertTrue($step->execute());
		$this->assertNull($step->getLastError());
	}

	/**
	 * @return string[]
	 */
	private function _computeRequiredStepClasses(Abp01_Installer_Step_Update $update, string $installedVersion): array {
		$method = new ReflectionMethod($update, '_computeRequiredSteps');
		$steps = $method->invoke($update, $installedVersion);
		return array_map(fn ($step) => get_class($step), array_values($steps));
	}

	private function _findLookupId(string $category, string $label): int {
		global $wpdb;
		$table = $this->_getEnv()->getLookupTableName();
		return (int) $wpdb->get_var($wpdb->prepare(
			'SELECT ID FROM ' . $table . ' WHERE lookup_category = %s AND lookup_label = %s',
			$category,
			$label));
	}
}
