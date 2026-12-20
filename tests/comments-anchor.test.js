// Anchor fallback check. Run: node tests/comments-anchor.test.js
const assert = require('node:assert');
const { squash, resolveAnchor } = require('../lib/comments.js');

const heads = ['Report', 'Cache', 'Fix', 'Queue', 'Fix'];
const page = (cacheFix) => squash(`Report Cache We picked Redis for the session cache. Fix ${cacheFix}
  Queue Redis also backs the queue. Fix Add a retry.`);
const comment = {
  quote: 'Raise the TTL',
  prefix: squash('We picked Redis for the session cache. Fix').slice(-32),
  suffix: squash('to ten minutes. Queue Redis also backs the queue.').slice(0, 32),
  headings: ['Fix', 'Cache', 'Report'],
};
const before = page('Raise the TTL to ten minutes.');

// Text unchanged, or only reflowed: stays on the quote.
assert.deepEqual(resolveAnchor(before, heads, comment),
  { type: 'quote', at: before.indexOf('RaisetheTTL') });

// Text changed: falls back to its own "Fix" heading, not the later one with the same name.
const after = page('Drop the cache.');
assert.deepEqual(resolveAnchor(after, heads, comment), { type: 'heading', index: 2 });

// Its heading is gone too: the next heading up takes it.
assert.deepEqual(resolveAnchor(after, ['Report', 'Cache', 'Queue'], comment), { type: 'heading', index: 1 });

// Nothing left to attach to.
assert.deepEqual(resolveAnchor(after, ['Other'], comment), { type: 'lost' });

// A short quote must not jump to the same word elsewhere once its sentence is rewritten.
const word = { quote: 'Redis', prefix: 'ReportCacheWepicked', suffix: 'forthesessioncache.FixRaisetheTT',
  headings: ['Cache', 'Report'] };
assert.equal(resolveAnchor(before, heads, word).type, 'quote');
const rewritten = before.replace('WepickedRedisforthesessioncache', 'Sessionsliveinmemory');
assert.ok(rewritten.includes('Redis'));
assert.deepEqual(resolveAnchor(rewritten, heads, word), { type: 'heading', index: 1 });

console.log('comments anchor: ok');
