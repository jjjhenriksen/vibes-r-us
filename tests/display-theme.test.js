import test from 'node:test';
import assert from 'node:assert/strict';
import { MONTHLY_DISPLAY_THEMES, monthlyDisplayTheme } from '../shared/display-theme.js';

const months = ['fresh-build','sticker-valentine','slice-of-luck','poppy-circuit','prism-lab','tide-pool','mission-control','rubber-duck','workbench','halloween','christmas','christmas'];

test('monthly rotation matches the display’s local calendar in every month', () => {
  for (const year of [2026, 2027, 2028]) {
    for (const [month, theme] of months.entries()) {
      for (const day of [1, 15]) {
        const date = new Date(year, month, day, day === 1 ? 0 : 23, 59, 59);
        assert.equal(monthlyDisplayTheme(date), theme);
      }
    }
  }
  assert.deepEqual(MONTHLY_DISPLAY_THEMES, months);
});

test('Christmas runs from November 1 through December 31 in the display’s local time', () => {
  for (const year of [2026, 2027, 2028]) {
    for (const [month, day, hour, theme] of [[8,30,23,'workbench'],[9,1,0,'halloween'],[9,31,23,'halloween'],[10,1,0,'christmas'],[10,30,23,'christmas'],[11,1,0,'christmas'],[11,25,23,'christmas'],[11,26,0,'christmas'],[11,31,23,'christmas'],[12,1,0,'fresh-build']]) {
      assert.equal(monthlyDisplayTheme(new Date(year, month, day, hour, 59, 59)), theme);
    }
  }
});

test('month boundaries resolve at local midnight without a seasonal gap', () => {
  for (let month = 1; month < 12; month++) {
    const midnight = new Date(2027, month, 1);
    assert.equal(monthlyDisplayTheme(new Date(+midnight - 1)), months[month - 1]);
    assert.equal(monthlyDisplayTheme(midnight), months[month]);
  }
});
