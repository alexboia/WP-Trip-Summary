<?php
declare(strict_types=1);
require_once __DIR__ . '/lib/class-list.php';

if ($argc < 2) {
	fwrite(STDERR, "Usage: php update-class-list.php <plugin-root> <in_progress|blocked|complete|pending> <legacy_class1>[,legacy_class2][...,legacy_classN] [output-file]\n");
	exit(1);
}

function wptsParseArgs() {
	
}