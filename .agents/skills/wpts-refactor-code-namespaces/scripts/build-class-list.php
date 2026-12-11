<?php
declare(strict_types=1);
require_once __DIR__ . '/lib/class-list.php';

if ($argc < 2) {
	fwrite(STDERR, "Usage: php build-class-list.php <plugin-root> [output-file]\n");
	exit(1);
}

function wptsFindReplaceableSymbolsinDir(string $pluginRoot): array {
	$symbols = array();

	$libRoot = $pluginRoot . DIRECTORY_SEPARATOR . 'lib';
	$iterator = new RecursiveIteratorIterator(
		new RecursiveDirectoryIterator(
			$libRoot, 
			FilesystemIterator::SKIP_DOTS
		)
	);

	$injectables = wptsGetInjectableFilesSpecString($libRoot);

	foreach ($iterator as $file) {
		if (!$file->isFile() || strtolower($file->getExtension()) !== 'php') {
			continue;
		}

		$absolutePath = $file->getPathname();
		$relativePath = wptsComputeRelativePath($absolutePath, $pluginRoot);

		if (wptsShouldIgnorePath($relativePath)) {
			continue;
		}

		$contents = (string) file_get_contents($absolutePath);
		if (!preg_match('/^(?:(abstract|final)\s+)?(class|interface|trait)\s+(Abp01_[A-Za-z0-9_]+)/m', $contents, $match)) {
			continue;
		}

		$modifier = $match[1] ?? '';
		$kind = $match[2];
		$legacyName = $match[3];
		$nameParts = explode('_', substr($legacyName, strlen('Abp01_')));
		$newClass = 'WpTripSummary\\' . implode('\\', $nameParts);
		$issues = array();

		if ($kind === 'interface') {
			$issues[] = 'interface: migrate before implementations';
		} elseif ($modifier === 'abstract') {
			$issues[] = 'abstract base type: migrate before subclasses';
		}
		if (str_contains($injectables, $legacyName . '::class')) {
			$issues[] = 'dependency-injection participant';
		}

		$previous = $existing[$legacyName] ?? array();
		$symbols[$legacyName] = array(
			'newClass' => $newClass,
			'filePath' => $relativePath,
			'status' => $previous['status'] ?? 'pending',
			'potentialIssues' => array_values(array_unique(array_merge(
				$previous['potentialIssues'] ?? array(),
				$issues
			))),
			'_priority' => $kind === 'interface' ? 0 : ($modifier === 'abstract' ? 1 : 2),
		);
	}

	return $symbols;
}

$pluginRoot = wptsGetValidPluginRootOrExit($argv);
$outputFile = wptsGetClassListInventoryFilePath($argv);

$existing = wptsReadExistingClassListInventory($outputFile);
$symbols = wptsFindReplaceableSymbolsinDir($pluginRoot);

foreach ($existing as $legacyName => $previous) {
	if (!isset($symbols[$legacyName]) && ($previous['status'] ?? null) === 'complete') {
		$previous['_priority'] = 3;
		$symbols[$legacyName] = $previous;
	}
}

uasort($symbols, static function(array $left, array $right): int {
	return array($left['_priority'], 
			substr_count($left['filePath'], '/'), 
			$left['filePath'])
		<=> array($right['_priority'], 
			substr_count($right['filePath'], '/'), 
			$right['filePath']);
});

foreach ($symbols as &$symbol) {
	unset($symbol['_priority']);
}
unset($symbol);

if (!wptsWriteClassListInvenory($outputFile, $symbols)) {
	fwrite(STDERR, "Could not write class inventory.\n");
	exit(1);
}

printf("Wrote %d candidates to %s\n", 
	count($symbols), 
	$outputFile);
