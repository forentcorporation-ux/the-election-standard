import test from 'node:test';
import assert from 'node:assert/strict';
import { story, classify, seriesLine, points } from '../public/insight-story.js';
import { compareAreas } from '../public/insight-ui.js';
import { readFileSync } from 'node:fs';

const model = {
  year: 2024,
  place: 'Example',
  total: 1000,
  party: 'D',
  winner: 'A',
  runner: 'B',
  gap: 10,
  margin: 1,
  rows: [
    { party: 'D', name: 'A', votes: 480 },
    { party: 'R', name: 'B', votes: 470 },
    { party: 'O', name: 'C', votes: 50 },
  ],
};
test('close election and swing priorities respect exact thresholds and denominators', () => {
  assert.equal(classify({ ...model, swing: -15 }).feature, 'result');
  assert.equal(classify({ ...model, margin: 1.01, swing: -10 }).feature, 'swing');
  assert.equal(classify({ ...model, margin: 1.01, swing: -9.999 }).feature, 'result');
  assert.match(story(model), /48\.00%/);
  assert.match(story(model), /5\.00%/);
  assert.equal(points(0.0005), '<0.01 pp');
});
test('ties cannot set unique historical records and absent totals never create bars', () => {
  const history = [2012, 2016, 2020, 2024].map((year) => ({ ...model, year, url: '/example' }));
  const html = story({ ...model, history, total: 1000 });
  assert.doesNotMatch(html, /Vote high in series|Closest in series|NaN|Infinity/);
  assert.match(html, /#1 of 4/);
  assert.doesNotMatch(story({ ...model, total: 999 }), /is-candidate/);
  assert.equal(
    seriesLine(
      [
        { year: 2020, dr: null },
        { year: 2024, dr: 22 },
      ],
      'dr',
    ),
    '',
  );
});
test('embedded metadata and displayed values escape hostile candidate names', () => {
  const html = story({ ...model, winner: "O'Neil <script>x</script>" });
  assert.doesNotMatch(html, /<script>|O'Neil/);
  assert.match(html, /O&#39;Neil/);
});
test('area similarity requires three matching contests, adjacency requires an edge', () => {
  const values = [2016, 2020, 2024].map((y) => [y, 10, 'Test', 'test', null, 'type']);
  const lookup = {
    a: values,
    b: values.map((r) => [r[0], 13, ...r.slice(2)]),
    c: values.slice(1),
    d: values.map((r) => [...r.slice(0, 5), 'other']),
  };
  const geo = { a: ['A', 'M0 0L1 0L1 1Z'], b: ['B', 'M1 0L0 0L0 2Z'], c: ['C', 'M1 1L1 2L2 3Z'] };
  const { peers, neighbors } = compareAreas(lookup, geo, 'a', 2024);
  assert.deepEqual(
    peers.map((p) => p.diff),
    [3],
  );
  assert.deepEqual(
    neighbors.map((n) => n.key),
    ['b'],
  );
});
test('South Dakota Senate fragment uses the audited two-party shift and full timeline', () => {
  const d = JSON.parse(readFileSync('dist/data/state-insights/senate-2008-46.json'));
  assert.match(d.default, /24.82-point shift toward Democrats/);
  assert.match(d.default, /95,105 votes/);
  assert.match(d.default, /2002\/south-dakota/);
  assert.match(d.default, /14<\/b> by smallest winning margin/);
});

test('limited state results identify a tie without inferring winners or opponents', async () => {
  const { limitedStory } = await import('../public/insight-story.js');
  const r = { state: 'Demo', year: 2024, label: 'Governor', office: 'governor',
    denominator: 200, final: true, rows: [
      { name: 'One', votes: 100, party: 'D' },
      { name: 'Two', votes: 100, party: 'R' },
    ] };
  const html = limitedStory(r);
  assert.match(html, /Tied leaders/);
  assert.doesNotMatch(html, /Winning margin|wins by/);
  assert.equal(limitedStory({ ...r, final: false }), '');
  assert.equal(limitedStory({ ...r, denominator: 250 }), '');
  assert.match(limitedStory({ ...r, denominator: 100, rows: [r.rows[0]] }), /One positive tally/);
});
