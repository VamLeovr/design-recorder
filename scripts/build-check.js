import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const TARGET_DIRS = ['electron', 'src', 'tests'];

function collectJavaScriptFiles(dirPath, bucket) {
  const entries = readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectJavaScriptFiles(fullPath, bucket);
      continue;
    }
    if (entry.isFile() && entry.name.endsWith('.js')) {
      bucket.push(fullPath);
    }
  }
}

function runSyntaxCheck(filePath) {
  const result = spawnSync(process.execPath, ['--check', filePath], {
    encoding: 'utf8'
  });
  if (result.status === 0) {
    return null;
  }
  return {
    file: relative(ROOT, filePath),
    stderr: result.stderr?.trim() || 'unknown syntax error'
  };
}

const sourceFiles = [];
for (const target of TARGET_DIRS) {
  const absTarget = join(ROOT, target);
  if (!statSync(absTarget, { throwIfNoEntry: false })) {
    continue;
  }
  collectJavaScriptFiles(absTarget, sourceFiles);
}

if (sourceFiles.length === 0) {
  console.log('build-check: no JavaScript files found');
  process.exit(0);
}

const failures = sourceFiles
  .map(runSyntaxCheck)
  .filter(Boolean);

if (failures.length > 0) {
  console.error(`build-check: ${failures.length} file(s) failed syntax validation`);
  for (const failure of failures) {
    console.error(`- ${failure.file}`);
    console.error(failure.stderr);
  }
  process.exit(1);
}

console.log(`build-check: syntax validated for ${sourceFiles.length} file(s)`);
