// Every relative markdown link in the repository must resolve to a file or folder inside it.
// Usage: node tools/check-links.mjs [root]   (exit 1 names each broken link)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SKIPPED = new Set(['.git', 'node_modules', 'coverage']);
const INLINE = /\]\(\s*(<[^>]*>|[^)\s]+)[^)]*\)/g;
const DEFINITION = /^ {0,3}\[(?!\^)[^\]]+\]:\s*(<[^>]*>|\S+)/g;
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

function markdownFiles(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    // A folder with its own .git is another checkout, not this repository.
    if (entry.isDirectory()) return SKIPPED.has(entry.name) || existsSync(path.join(full, '.git')) ? [] : markdownFiles(full);
    return entry.name.toLowerCase().endsWith('.md') ? [full] : [];
  });
}

// Link targets outside code fences and inline code, with their line numbers.
function links(text) {
  let fence = '';
  return text.split(/\r?\n/).flatMap((line, index) => {
    const mark = /^\s*(```|~~~)/.exec(line)?.[1];
    if (mark) fence = fence === '' ? mark : fence === mark ? '' : fence;
    if (mark || fence) return [];
    const prose = line.replace(/`[^`]*`/g, '');
    return [...prose.matchAll(INLINE), ...prose.matchAll(DEFINITION)].map((match) => ({
      line: index + 1,
      target: match[1].replace(/^<|>$/g, ''),
    }));
  });
}

function resolves(root, file, target) {
  const bare = decodeURI(target.split(/[?#]/)[0]);
  const resolved = bare.startsWith('/') ? path.join(root, bare) : path.resolve(path.dirname(file), bare);
  return !path.relative(root, resolved).startsWith('..') && existsSync(resolved);
}

export function checkLinks(root) {
  const files = markdownFiles(root);
  const broken = files.flatMap((file) =>
    links(readFileSync(file, 'utf8'))
      .filter(({ target }) => !EXTERNAL.test(target) && !resolves(root, file, target))
      .map(({ line, target }) => `${path.relative(root, file).split(path.sep).join('/')}:${line} -> ${target}`),
  );
  return { files: files.length, broken: broken.sort() };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const { files, broken } = checkLinks(root);
  // No markdown at all means the check looked in the wrong place, which must not pass.
  if (files === 0 || broken.length > 0) {
    console.error(`check-links: ${broken.length} broken link(s) in ${files} markdown file(s)\n${broken.join('\n')}`);
    process.exitCode = 1;
  } else {
    console.log(`check-links: every relative link resolves in ${files} markdown file(s)`);
  }
}
