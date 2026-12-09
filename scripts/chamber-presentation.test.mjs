import test from 'node:test';
import assert from 'node:assert/strict';
import {chamberPresentation} from '../public/chamber-presentation.js';

test('Both Georgia chamber scoreboards use the actual majority threshold',()=>{
 const house=chamberPresentation([80,100,0,0],{state:'GA'});
 assert.equal(house.total,180);assert.equal(house.center,91);
 assert.equal(house.status,'Republican majority');
 assert.equal(house.footer,'Republicans: 9 seats above the threshold');
 const senate=chamberPresentation([23,33,0,0],{state:'GA'});
 assert.equal(senate.center,29);assert.match(senate.footer,/4 seats above/);
});

test('Historical wins and nonpartisan or coalition chambers do not invent organizational control',()=>{
 const historical=chamberPresentation([10,20,0,0],{historical:true,size:60,state:'GA'});
 assert.equal(historical.center,30);assert.equal(historical.caption,'reported wins');
 assert.equal(historical.tone,'neutral');assert.match(historical.footer,/60 chamber seats/);
 const ne=chamberPresentation([0,0,49,0],{state:'NE'});
 assert.equal(ne.status,'Nonpartisan');assert.equal(ne.center,25);
 const ak=chamberPresentation([14,21,5,0],{state:'AK'});
 assert.equal(ak.status,'Party affiliation');assert.match(ak.footer,/coalition/);
 const tie=chamberPresentation([20,20,0,0],{state:'MN'});
 assert.equal(tie.status,'No party majority');assert.equal(tie.center,21);
});
