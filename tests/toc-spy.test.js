'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  decodeHashId,
  findActiveHeadingId
} = require('../themes/maupassant/source/js/toc-spy');

test('decodeHashId decodes percent-encoded Chinese heading anchors safely', () => {
  assert.equal(
    decodeHashId('#%E4%B8%80%E3%80%81%E6%80%9D%E8%80%83'),
    '一、思考'
  );
  assert.equal(decodeHashId('#section-2'), 'section-2');
  assert.equal(decodeHashId('/post/#anchor'), 'anchor');
  assert.equal(decodeHashId('no-hash'), '');
});

test('findActiveHeadingId tracks active heading across top, middle, and bottom scroll positions', () => {
  const headings = [
    { id: 'intro', top: 220 },
    { id: 'design', top: 680 },
    { id: 'summary', top: 1240 }
  ];

  // Above first heading still highlights first heading
  assert.equal(findActiveHeadingId(headings, 0, 110), 'intro');
  // Crossing second heading with 110px sticky navbar offset
  assert.equal(findActiveHeadingId(headings, 580, 110), 'design');
  // Near bottom of article
  assert.equal(findActiveHeadingId(headings, 1300, 110), 'summary');
  // Empty list
  assert.equal(findActiveHeadingId([], 100, 110), null);
});
