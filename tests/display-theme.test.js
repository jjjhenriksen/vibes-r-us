import test from 'node:test';
import assert from 'node:assert/strict';
import { effectiveDisplayTheme, isChristmasSeason, isHalloweenSeason, seasonalDisplayTheme } from '../shared/display-theme.js';

test('Christmas is mandatory November 1 through all of December 25, every local-calendar year', () => {
  for (const year of [2026, 2027, 2028]) {
    for (const [month, day, expected] of [[9,31,false],[10,1,true],[10,30,true],[11,1,true],[11,25,true],[11,26,false],[0,1,false]]) {
      for (const hour of [0, 23]) {
        const date = new Date(year, month, day, hour, 59, 59);
        assert.equal(isChristmasSeason(date), expected);
        assert.equal(effectiveDisplayTheme('standard', date), month === 9 ? 'halloween' : expected ? 'christmas' : 'standard');
        assert.equal(effectiveDisplayTheme('christmas', date), month === 9 ? 'halloween' : 'christmas');
      }
    }
  }
});

test('Halloween is October 1 through 31 annually and overrides off-season choices', () => {
  for (const year of [2026, 2027, 2028]) {
    for (const [month, day, hour, expected] of [[8,30,23,null],[9,1,0,'halloween'],[9,31,23,'halloween'],[10,1,0,'christmas'],[11,26,0,null]]) {
      const date = new Date(year,month,day,hour,59,59);
      assert.equal(isHalloweenSeason(date), expected === 'halloween');
      assert.equal(seasonalDisplayTheme(date), expected);
      for (const preference of ['standard','halloween','christmas']) assert.equal(effectiveDisplayTheme(preference,date),expected || preference);
    }
  }
});
