import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {electionDateKey, refreshSchedule} from '../public/upcoming-elections.js';

test('schedule uses the election-day boundary and removes past entries without losing future entries', () => {
  assert.equal(electionDateKey(new Date('2026-12-13T04:59:00Z')), '2026-12-12');
  assert.equal(electionDateKey(new Date('2026-12-13T05:00:00Z')), '2026-12-13');
  const events = ['2026-12-12','2027-02-09','2027-04-27','2027-06-08','2027-06-15'].map(date => ({
    dataset:{electionDate:date}, hidden:false,
    classList:{toggle(name, value){this[name]=value;}},
  }));
  const button={}, empty={};
  const banner={querySelectorAll:()=>events, querySelector:selector=>selector==='[data-upcoming-toggle]'?button:empty};
  refreshSchedule(banner,'2026-12-13');
  assert.equal(events[0].hidden,true);
  assert.equal(events[1].classList['upcoming-extra'],false);
  assert.equal(events[4].classList['upcoming-extra'],true);
  assert.equal(button.hidden,false);
  refreshSchedule(banner,'2027-04-28');
  assert.equal(button.hidden,true);
  assert.equal(events[4].classList['upcoming-extra'],false);
  refreshSchedule(banner,'2028-01-01');
  assert.equal(empty.hidden,false);
  assert.ok(events.every(event=>event.hidden));
});

test('build renders crawlable sourced dates, excludes expired dates, and handles an exhausted schedule', () => {
  const code = `import sys; sys.path.insert(0,'scripts')
from datetime import date
from upcoming_elections import render_upcoming
print(render_upcoming(today=date(2027,4,28)))
print('---EMPTY---')
print(render_upcoming(today=date(2028,1,1)))`;
  const [schedule,empty] = execFileSync('python3',['-c',code],{encoding:'utf8'}).split('---EMPTY---');
  assert.doesNotMatch(schedule,/data-election-date="2027-02-09"/);
  assert.match(schedule,/data-election-date="2027-06-08"/);
  assert.match(schedule,/https:\/\/www\.nj\.gov/);
  assert.doesNotMatch(empty,/data-election-date=/);
  assert.match(empty,/More election dates will be added/);
  const homepage=readFileSync('dist/index.html','utf8');
  assert.match(homepage,/id="upcoming-heading"/);
  assert.match(homepage,/not a complete national calendar/);
  assert.match(homepage,/src="\/upcoming-elections.js/);
});
