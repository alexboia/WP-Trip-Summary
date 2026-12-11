<?php
declare(strict_types=1);

const WPTS_CLASS_LIST_STATUS_IN_PROGRESS = 'in_progress';
const WPTS_CLASS_LIST_STATUS_PENDING = 'pending';
const WPTS_CLASS_LIST_STATUS_COMPLETED = 'complete';
const WPTS_CLASS_LIST_STATUS_BLOCKED = 'blocked';

function wptsGetValidPluginRootOrExit(array $argv): string {
	$pluginRoot = realpath($argv[1]);
	if ($pluginRoot === false || !is_dir($pluginRoot . DIRECTORY_SEPARATOR . 'lib')) {
		fwrite(STDERR, "The supplied path is not a WPTS plugin root.\n");
		exit(1);
	}
	return $pluginRoot;
}

function _wptsArgIndex(array $argv, int $position): int {
	if ($position >= 0) {
		$index = $position;
	} else {
		$index = count($argv + $position);
	}

	return $index;
}

function wptsGetClassListInventoryFilePath(array $argv, int $position = 2): string {
	$index = _wptsArgIndex($argv, $position);
	return $argv[$index] ?? dirname(__DIR__) 
		. DIRECTORY_SEPARATOR 
		. 'class-list.json';
}

/**
 * @return string[]
 */
function wptsGetClassesToUpdate(array $argv, int $position = 3, string $sep = ','): array {
	$index = _wptsArgIndex($argv, $position);
	$classesString = $argv[$index] ?? "";
	
	if (empty($classesString)) {
		return array();
	}

	$classes = explode($sep, $classesString);

	return array_filter($classes, 
		fn ($className) 
			=> !empty($className));
}

function wptsGetClassStatusToSet(array $argv, int $position = 2, string $default = WPTS_CLASS_LIST_STATUS_COMPLETED) {
	static $allowedStatues = [
		WPTS_CLASS_LIST_STATUS_PENDING, 
		WPTS_CLASS_LIST_STATUS_COMPLETED,
		WPTS_CLASS_LIST_STATUS_IN_PROGRESS,
		WPTS_CLASS_LIST_STATUS_BLOCKED
	];

	$index = _wptsArgIndex($argv, $position);
	$status = $argv[$index] ?? "";

	if (empty($default) || !in_array($default, $allowedStatues, true)) {
		$default = WPTS_CLASS_LIST_STATUS_PENDING;
	}

	if (empty($status) || !in_array($status, $allowedStatues, true)) {
		$status = $default;
	}

	return $status;
}

function wptsReadExistingClassListInventory(string $outputFile): array {
	$existing = is_file($outputFile)
		? json_decode((string) file_get_contents($outputFile), true)
		: array();
	
	$existing = is_array($existing) 
		? $existing 
		: array();

	return $existing;
}

function wptsWriteClassListInvenory(string $outputFile, array $symbols): bool {
	$json = json_encode($symbols, 
		JSON_PRETTY_PRINT 
			| JSON_UNESCAPED_SLASHES);

	if ($json === false 
		|| file_put_contents($outputFile, $json . PHP_EOL) === false) {
		return false;
	} else {
		return true;
	}
}

function wptsGetInjectableFilesSpecString(string $libRoot): string {
	$injectablesFile = $libRoot . DIRECTORY_SEPARATOR 
		. 'pluginModules' 
		. DIRECTORY_SEPARATOR 
		. 'PluginModuleHost.php';

	$injectables = is_file($injectablesFile) 
		? (string) file_get_contents($injectablesFile) 
		: '';	

	return $injectables;
}

function wptsComputeRelativePath(string $absolutePath, string $pluginRoot): string {
	return str_replace('\\', 
		'/', 
		substr($absolutePath, 
			strlen($pluginRoot) + 1)
	);
}

function wptsShouldIgnorePath(string $relativePath): bool {
	$ignorePaths = array(
		'lib/3rdParty/'
	);

	foreach ($ignorePaths as $ignorePath) {
		if (str_starts_with($relativePath, $ignorePath)) {
			return true;
		}
	}

	return false;
}
