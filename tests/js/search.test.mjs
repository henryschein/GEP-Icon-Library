// Unit tests for script/search.js.  Run: node --test tests/js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const S = require('../../script/search.js');

const items = [
    { id: 'Dental_Handpieces', type: 'pictograph' },
    { id: 'Dental_Tooth-Paste', type: 'pictograph' },
    { id: 'Product-Categories_X-Ray', type: 'pictograph' },
    { id: 'Business_Credit-Card-Payments', type: 'pictograph' },
    { id: 'Business_Global', type: 'pictograph' },
    { id: 'Medical_Surgical-Gloves', type: 'pictograph' },
    { id: 'Product-Categories_Disposable-Essentials', type: 'pictograph' },
    { id: 'tabler-arrow-left', type: 'tabler' },
    { id: 'tabler-arrow-left-filled', type: 'tabler' },
    { id: 'tabler-archery-arrow', type: 'tabler' },
];
const tags = {
    'Dental_Handpieces': { tags: ['handpiece', 'turbine'], categories: ['dental'] },
    'Business_Global': { tags: ['globe', 'world'], categories: ['business'] },
    'Medical_Surgical-Gloves': { tags: ['gloves', 'ppe'], categories: ['medical'] },
};
const ai = {
    'Dental_Tooth-Paste': { description: 'Toothpaste tube', tags: ['toothpaste', 'oral hygiene', 'cleaning'], synonyms: [] },
    'Product-Categories_Disposable-Essentials': { description: 'Disposable glove', tags: ['glove', 'single use'], synonyms: [], categories: ['product'] },
};
const synonyms = [['drill', 'handpiece', 'turbine'], ['money', 'payment', 'finance']];
const idx = S.createIndex(items, { tags, ai, synonyms });
const ids = (q, type) => {
    const allowed = type ? Uint8Array.from(items, i => (i.type === type ? 1 : 0)) : null;
    return S.search(idx, q, allowed).hits.map(h => items[h.i].id);
};

test('words splits ids, hyphens and camelCase', () => {
    assert.deepEqual(S.words('Product-Categories_X-Ray'), ['product', 'categories', 'x', 'ray']);
    assert.deepEqual(S.words('BonePlate'), ['bone', 'plate']);
});

test('stemming folds simple plurals and verb forms', () => {
    assert.equal(S.stem('gloves'), 'glove');
    assert.equal(S.stem('batteries'), 'battery');
    assert.equal(S.stem('cleaning'), 'clean');
    assert.equal(S.stem('glass'), 'glass');
});

test('synonyms: "drill" finds the handpiece', () => {
    assert.ok(ids('drill').includes('Dental_Handpieces'));
});

test('AI descriptions and tags make assets findable', () => {
    assert.equal(ids('tooth cleaning')[0], 'Dental_Tooth-Paste');
});

test('joined words: "xray" finds X-Ray', () => {
    assert.ok(ids('xray').includes('Product-Categories_X-Ray'));
});

test('typos are forgiven, but only when the word matches nothing as typed', () => {
    const r = S.search(idx, 'handpeice', null);
    assert.equal(items[r.hits[0].i].id, 'Dental_Handpieces');
    assert.deepEqual(r.fuzzy, ['handpeice']);
    // "gloves" matches real gloves, so "globe" must not appear through typo matching.
    assert.ok(!ids('gloves').includes('Business_Global'));
});

test('every word must match; otherwise results matching some words are offered', () => {
    assert.deepEqual(ids('surgical gloves'), ['Medical_Surgical-Gloves']);
    const r = S.search(idx, 'gloves zebra', null);
    assert.equal(r.mode, 'any');
    assert.ok(r.hits.length > 0);
});

test('-word excludes and "quotes" require a phrase', () => {
    assert.ok(!ids('glove -surgical').includes('Medical_Surgical-Gloves'));
    assert.deepEqual(ids('"oral hygiene"'), ['Dental_Tooth-Paste']);
});

test('names that match the query rank first, shorter names before longer ones', () => {
    assert.deepEqual(ids('arrow left', 'tabler').slice(0, 2), ['tabler-arrow-left', 'tabler-arrow-left-filled']);
});

test('the allowed mask limits results to one set', () => {
    assert.ok(ids('arrow', 'pictograph').length === 0);
    assert.ok(ids('arrow', 'tabler').length === 3);
});

test('did-you-mean suggests a known word when nothing matches', () => {
    const r = S.search(idx, 'zebra', null);
    assert.equal(r.hits.length, 0);
    const r2 = S.search(idx, 'globex', null);
    assert.ok(r2.hits.length > 0 || r2.suggestion);
});

test('empty query browses everything in scope, in library order', () => {
    const r = S.search(idx, '', Uint8Array.from(items, i => (i.type === 'tabler' ? 1 : 0)));
    assert.equal(r.mode, 'browse');
    assert.deepEqual(r.hits.map(h => items[h.i].id), ['tabler-arrow-left', 'tabler-arrow-left-filled', 'tabler-archery-arrow']);
});

test('related tags exclude the words already searched', () => {
    const r = S.search(idx, 'glove', null);
    const rel = S.relatedTags(idx, r.hits, r.terms);
    assert.ok(!rel.some(t => /glove/.test(t)));
});
