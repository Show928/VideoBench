'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = process.cwd();
const inputDir = path.join(root, 'docs', 'bench-results');
const outputDir = path.join(root, 'benchmark-score-extract');
fs.rmSync(outputDir, { recursive: true, force: true });
fs.mkdirSync(outputDir, { recursive: true });

function listFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : [full];
  });
}

const archives = fs.readdirSync(inputDir)
  .filter(name => /(?:Canva|Weilo)Result\.zip$/i.test(name))
  .sort();
if (archives.length < 2) {
  throw new Error('Expected the uploaded CanvaResult.zip and WeiloResult.zip archives.');
}

const inventory = [];
for (const archiveName of archives) {
  const archivePath = path.join(inputDir, archiveName);
  const label = /canva/i.test(archiveName) ? 'Canva' : /weilo/i.test(archiveName) ? 'Weilo' : 'Other';
  const destination = path.join(outputDir, label);
  fs.mkdirSync(destination, { recursive: true });
  const entries = execFileSync('unzip', ['-Z1', archivePath], { encoding: 'utf8' })
    .split(/\r?\n/).filter(Boolean);

  for (const entry of entries) {
    if (!/\.(?:json|csv|txt|md)$/i.test(entry) || entry.endsWith('/')) continue;
    const normalized = path.posix.normalize(entry);
    if (normalized.startsWith('../') || path.posix.isAbsolute(normalized)) {
      throw new Error('Unsafe archive path: ' + entry);
    }
    const target = path.resolve(destination, normalized);
    if (!target.startsWith(destination + path.sep)) throw new Error('Unsafe archive path: ' + entry);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const bytes = execFileSync('unzip', ['-p', archivePath, entry], { maxBuffer: 64 * 1024 * 1024 });
    fs.writeFileSync(target, bytes);
    inventory.push({
      product: label,
      archive: archiveName,
      entry,
      bytes: bytes.length,
      extractedPath: path.relative(outputDir, target).split(path.sep).join('/')
    });
  }
}

fs.writeFileSync(path.join(outputDir, 'inventory.json'), JSON.stringify({
  schema: 'VEBL-Uploaded-Benchmark-Score-Extraction-1.0',
  generatedAt: new Date().toISOString(),
  archives,
  files: inventory
}, null, 2));
console.log(JSON.stringify({ archives, extractedFiles: inventory.length, files: inventory }, null, 2));
