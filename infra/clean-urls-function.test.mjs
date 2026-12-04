// Local tests for clean-urls-function.js: `node infra/clean-urls-function.test.mjs`.
// Runs the function source in a sandbox the way CloudFront calls it (handler(event)).
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('./clean-urls-function.js', import.meta.url), 'utf8');
const ctx = {};
vm.runInNewContext(src + '\nthis.handler = handler;', ctx);

function run(uri, { host = 'asankhyacapital.com', qs = {} } = {}) {
  return ctx.handler({ request: { method: 'GET', uri, headers: { host: { value: host } }, querystring: qs } });
}

const A = 'https://asankhyacapital.com';
const cases = [
  // [uri, options, expected]  expected: { redirect: url } or { uri: rewritten uri }
  ['/', {}, { uri: '/' }],
  ['/about', {}, { uri: '/about.html' }],
  ['/what-does-asankhya-mean', {}, { uri: '/what-does-asankhya-mean.html' }],
  ['/bharat-growth-fund', {}, { uri: '/bharat-growth-fund.html' }],
  ['/contact', {}, { uri: '/contact.html' }],
  ['/about.html', {}, { redirect: `${A}/about` }],
  ['/about/', {}, { redirect: `${A}/about` }],
  ['/about.html/', {}, { redirect: `${A}/about` }],
  ['/index.html', {}, { redirect: `${A}/` }],
  ['/index', {}, { redirect: `${A}/` }],
  ['/bharat-fund', {}, { redirect: `${A}/bharat-growth-fund` }],
  ['/bharat-fund/', {}, { redirect: `${A}/bharat-growth-fund` }],
  ['/bharat-fund.html', {}, { redirect: `${A}/bharat-growth-fund` }],
  ['/about.html', { qs: { utm_source: { value: 't' } } }, { redirect: `${A}/about?utm_source=t` }],
  ['/bharat-fund', { qs: { utm_source: { value: 'x' }, utm_medium: { value: 'y' } } },
    { redirect: `${A}/bharat-growth-fund?utm_source=x&utm_medium=y` }],
  ['/about/', { qs: { a: { value: '1', multiValue: [{ value: '1' }, { value: '2' }] }, flag: { value: '' } } },
    { redirect: `${A}/about?a=1&a=2&flag` }],
  ['/team', { host: 'www.asankhyacapital.com' }, { redirect: `${A}/team` }],
  ['/', { host: 'www.asankhyacapital.com' }, { redirect: `${A}/` }],
  ['/about.html', { host: 'WWW.asankhyacapital.com', qs: { utm_source: { value: 't' } } },
    { redirect: `${A}/about?utm_source=t` }],
  ['/assets/index-abc123.js', {}, { uri: '/assets/index-abc123.js' }],
  ['/assets/index-abc123.js', { host: 'www.asankhyacapital.com' }, { redirect: `${A}/assets/index-abc123.js` }],
  ['/media/mumbai-hero.mp4', {}, { uri: '/media/mumbai-hero.mp4' }],
  ['/team/someone.jpg', {}, { uri: '/team/someone.jpg' }],
  ['/sitemap.xml', {}, { uri: '/sitemap.xml' }],
  ['/robots.txt', {}, { uri: '/robots.txt' }],
  ['/favicon.ico', {}, { uri: '/favicon.ico' }],
  ['/does-not-exist', {}, { uri: '/does-not-exist.html' }],
  ['/team/', {}, { redirect: `${A}/team` }],
  // Before the custom domain is attached, tests go through the *.cloudfront.net host: no host redirect.
  ['/about', { host: 'd111111abcdef8.cloudfront.net' }, { uri: '/about.html' }],
];

let failed = 0;
for (const [uri, opts, want] of cases) {
  const res = run(uri, opts);
  let got;
  if (res.statusCode) {
    got = { redirect: res.headers.location.value, status: res.statusCode };
  } else {
    got = { uri: res.uri };
  }
  const ok = want.redirect ? got.status === 308 && got.redirect === want.redirect : got.uri === want.uri;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${opts.host ?? ''}${uri}${Object.keys(opts.qs ?? {}).length ? ' (+qs)' : ''}  ->  ${JSON.stringify(got)}`);
}
// The CloudFormation template inlines the same code; make sure the two copies haven't drifted.
const template = readFileSync(new URL('./website.yaml', import.meta.url), 'utf8');
const inlined = template
  .split('      FunctionCode: |\n')[1]
  .split('\n\n  SecurityHeadersPolicy:')[0]
  .split('\n')
  .map((line) => line.replace(/^ {8}/, ''))
  .join('\n');
const inSync = inlined.trim() === src.trim();
if (!inSync) failed++;
console.log(`${inSync ? 'PASS' : 'FAIL'}  infra/website.yaml FunctionCode matches clean-urls-function.js`);

console.log(failed ? `\n${failed} failed` : `\nall ${cases.length + 1} passed`);
process.exit(failed ? 1 : 0);
