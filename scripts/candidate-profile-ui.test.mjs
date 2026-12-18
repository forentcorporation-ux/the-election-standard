import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../public/candidate-profile-ui.js', import.meta.url), 'utf8');
function simulate({reduced = false, supported = true, hash = ''} = {}) {
 const panels = ['biography', 'election-history', 'campaign-finance'].map(id => ({
  id, classes: new Set(), focused:false, matches() { return this.focused; },
  classList: {add(name) { panels.find(p => p.id === id).classes.add(name); }}
 }));
 let callback;
 const observed = new Set();
 class Observer {
  constructor(fn) { callback = fn; }
  observe(el) { observed.add(el); }
  unobserve(el) { observed.delete(el); }
 }
 const window = {matchMedia: () => ({matches:reduced})};
 if (supported) window.IntersectionObserver = Observer;
 runInNewContext(source,{
  window, IntersectionObserver:Observer, location:{hash},
  document:{querySelectorAll: selector => selector === '.candidate-page .candidate-panel' ? panels : []}
 });
 return {panels,observed,enter: (panel,isIntersecting=true) => callback([{target:panel,isIntersecting}])};
}

test('profile sections enter once when visible, never hide before scrolling', () => {
 const {panels,observed,enter} = simulate();
 assert.equal(observed.size,3);
 assert.ok(panels.every(p => p.classes.size === 0));
 enter(panels[0],false);
 assert.equal(panels[0].classes.size,0);
 enter(panels[0]);
 assert.ok(panels[0].classes.has('candidate-reveal'));
 assert.ok(!observed.has(panels[0]));
 assert.ok(observed.has(panels[1]));
});
test('reduced motion and unsupported browsers leave content static', () => {
 for (const opts of [{reduced:true},{supported:false}]) {
  const {panels,observed}=simulate(opts);
  assert.equal(observed.size,0);
  assert.ok(panels.every(p => p.classes.size === 0));
 }
});
test('focused or directly linked sections skip animation', () => {
 const {panels,observed,enter}=simulate({hash:'#campaign-finance'});
 panels[1].focused=true;
 enter(panels[1]); enter(panels[2]);
 assert.equal(panels[1].classes.size,0);
 assert.equal(panels[2].classes.size,0);
 assert.equal(observed.size,1);
});
