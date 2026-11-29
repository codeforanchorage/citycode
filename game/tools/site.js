/* Plat & Ballot. An addition to micropolisJS by Brendan Babb, November 2026.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details.
 *
 */

// Checks the built site in dist/ against what a plain static host needs, and reports its size. `npm run build`
// runs it after webpack. It fails the build if:
//
//   - a file name has a capital letter or a space in it (the hosts tell upper case from lower);
//   - a page, stylesheet or script would fetch anything from another site;
//   - an address starts at the root of the host, so that the site would break in a subfolder;
//   - a page or stylesheet points at a file that is not there;
//   - index.html or .nojekyll is missing.
//
//   node tools/site.js              check dist/
//   node tools/site.js --no-extras   also check that no extra town is anywhere in it

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '..', 'dist');
const wantNoExtras = process.argv.includes('--no-extras') || process.env.PLAT_EXTRAS === '0';

const problems = [];
const problem = (file, what) => problems.push(`${file}: ${what}`);

function listFiles(dir, prefix = '') {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const relative = prefix + entry.name;
    return entry.isDirectory() ? listFiles(path.join(dir, entry.name), relative + '/') : [relative];
  });
}

if (!fs.existsSync(dist)) {
  console.error('There is no dist/ folder. Run `npm run build` first.');
  process.exit(1);
}

const files = listFiles(dist);
const fileSet = new Set(files);
const read = file => fs.readFileSync(path.join(dist, file), 'utf8');

for (const needed of ['index.html', '.nojekyll'])
  if (!fileSet.has(needed)) problem(needed, 'missing from the built site');

for (const file of files)
  if (file !== file.toLowerCase() || /\s/.test(file)) problem(file, 'file names must be lowercase, with no spaces');

const isOffSite = address => /^([a-z][a-z0-9+.-]*:)?\/\//i.test(address);
const isInline = address => /^(data|blob|mailto|javascript):/i.test(address) || address.startsWith('#');

// An address that the browser will fetch as part of the page
function checkFetched(file, address) {
  if (isInline(address)) return;
  if (isOffSite(address)) return problem(file, `fetches from another site: ${address}`);
  checkLocal(file, address);
}

// An address inside the site, written in `file`
function checkLocal(file, address) {
  if (isInline(address) || isOffSite(address)) return;
  if (address.startsWith('/')) return problem(file, `address starts at the root of the host: ${address}`);

  const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), address.split(/[?#]/)[0]));
  if (target.startsWith('..')) return problem(file, `points outside the site: ${address}`);
  if (!fileSet.has(target)) problem(file, `points at a file that is not in the site: ${address}`);
}

for (const file of files.filter(f => f.endsWith('.html'))) {
  const html = read(file).replace(/<!--[\s\S]*?-->/g, '');

  for (const tag of html.match(/<[a-z][^>]*>/gi) || []) {
    const name = /^<([a-z0-9]+)/i.exec(tag)[1].toLowerCase();

    for (const attribute of tag.matchAll(/\s(src|href|action|poster|data)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      const address = attribute[2] ?? attribute[3] ?? attribute[4];

      // A link the player may choose to follow can lead anywhere. Everything else is fetched with the page.
      if (name === 'a' || name === 'area' || name === 'form') checkLocal(file, address);
      else checkFetched(file, address);
    }
  }

  for (const style of html.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) checkFetched(file, style[1]);
}

for (const file of files.filter(f => f.endsWith('.css'))) {
  const css = read(file).replace(/\/\*[\s\S]*?\*\//g, '');

  for (const found of css.matchAll(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)/gi)) checkFetched(file, found[1]);
  for (const found of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) checkFetched(file, found[1]);
}

// A script can build an address in ways no reader of its text can follow, so this is a coarse net: any address
// of another site written in the bundle is worth a look before it ships. XML namespaces are not fetched.
for (const file of files.filter(f => f.endsWith('.js'))) {
  const offSite = new Set((read(file).match(/https?:\/\/[^\s"'`<>)\\]+/g) || []).filter(a => !/^https?:\/\/www\.w3\.org\//.test(a)));
  for (const address of offSite) problem(file, `names another site: ${address}`);
}

// The extra towns are the ones in data/towns/extra, a folder that is not in the repository and may not exist
const extraFolder = path.resolve(here, '..', 'data', 'towns', 'extra');
const extraNames = !fs.existsSync(extraFolder) ? [] : fs.readdirSync(extraFolder).filter(f => f.endsWith('.json'))
  .flatMap(f => { const town = JSON.parse(fs.readFileSync(path.join(extraFolder, f), 'utf8')); return [town.id, town.name]; });
const namesExtra = text => extraNames.some(name => text.toLowerCase().includes(name.toLowerCase()));
const extraFiles = files.filter(f => /\.(html|js|css|json)$/.test(f)).filter(f => namesExtra(read(f)));
if (wantNoExtras)
  for (const file of extraFiles) problem(file, 'this build was to leave out the extra towns, but one is named here');

const bytes = file => fs.statSync(path.join(dist, file)).size;
const kb = n => `${(n / 1024).toFixed(0)} KB`;
const total = files.reduce((sum, file) => sum + bytes(file), 0);
const largest = files.map(file => [file, bytes(file)]).sort((a, b) => b[1] - a[1]).slice(0, 3);

console.log(`Built site: dist/, ${files.length} files, ${kb(total)} in all.`);
console.log(`Largest: ${largest.map(([file, size]) => `${file} ${kb(size)}`).join(', ')}.`);
console.log(extraFiles.length > 0 ? 'Extra towns are in this build.' : 'No extra towns are in this build.');

if (problems.length > 0) {
  console.error(`\nNot ready for a static host. ${problems.length} problem${problems.length === 1 ? '' : 's'}:`);
  for (const line of problems) console.error(`  ${line}`);
  process.exit(1);
}

console.log('OK: lowercase file names, relative addresses, nothing fetched from another site.');
