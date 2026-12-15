import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const INDEXES_PATH = path.resolve(__dirname, '..', 'firestore.indexes.json');

const REQUIRED_COMPOSITE_INDEXES = [
  {
    collectionGroup: 'launches',
    queryScope: 'COLLECTION',
    fields: [
      { fieldPath: 'published', order: 'ASCENDING' },
      { fieldPath: 'order', order: 'ASCENDING' },
    ],
  },
  {
    collectionGroup: 'bairros',
    queryScope: 'COLLECTION',
    fields: [
      { fieldPath: 'published', order: 'ASCENDING' },
      { fieldPath: 'order', order: 'ASCENDING' },
    ],
  },
];

describe('Firestore indexes configuration (firestore.indexes.json)', () => {
  it('parses as valid JSON with well-formed indexes and fieldOverrides', async () => {
    const raw = await readFile(INDEXES_PATH, 'utf8');
    const config = JSON.parse(raw);

    assert.equal(typeof config, 'object');
    assert.notEqual(config, null);
    assert.ok(Array.isArray(config.indexes), 'Expected "indexes" to be an array');
    assert.ok(config.indexes.length > 0, 'Expected "indexes" to be non-empty');
    assert.ok(Array.isArray(config.fieldOverrides), 'Expected "fieldOverrides" to be an array');

    for (const [indexPos, entry] of config.indexes.entries()) {
      assert.equal(
        typeof entry.collectionGroup,
        'string',
        `indexes[${indexPos}].collectionGroup must be a string`,
      );
      assert.ok(
        entry.collectionGroup.trim().length > 0,
        `indexes[${indexPos}].collectionGroup must be non-empty`,
      );
      assert.ok(
        entry.queryScope === 'COLLECTION' || entry.queryScope === 'COLLECTION_GROUP',
        `indexes[${indexPos}].queryScope must be COLLECTION or COLLECTION_GROUP`,
      );
      assert.ok(
        Array.isArray(entry.fields) && entry.fields.length >= 2,
        `indexes[${indexPos}].fields must contain at least 2 fields for a composite index`,
      );

      for (const [fieldPos, field] of entry.fields.entries()) {
        assert.equal(
          typeof field.fieldPath,
          'string',
          `indexes[${indexPos}].fields[${fieldPos}].fieldPath must be a string`,
        );
        assert.ok(
          field.fieldPath.trim().length > 0,
          `indexes[${indexPos}].fields[${fieldPos}].fieldPath must be non-empty`,
        );
        assert.ok(
          field.order === 'ASCENDING' ||
            field.order === 'DESCENDING' ||
            field.arrayConfig === 'CONTAINS',
          `indexes[${indexPos}].fields[${fieldPos}] must declare valid order or arrayConfig`,
        );
      }
    }
  });

  for (const required of REQUIRED_COMPOSITE_INDEXES) {
    it(`retains required composite index for ${required.collectionGroup} (published ASC, order ASC)`, async () => {
      const config = JSON.parse(await readFile(INDEXES_PATH, 'utf8'));
      const match = config.indexes.find(
        (entry) =>
          entry.collectionGroup === required.collectionGroup &&
          entry.queryScope === required.queryScope &&
          Array.isArray(entry.fields) &&
          entry.fields.length === required.fields.length &&
          entry.fields.every(
            (field, idx) =>
              field.fieldPath === required.fields[idx].fieldPath &&
              field.order === required.fields[idx].order,
          ),
      );

      assert.ok(
        match,
        `Missing required composite index for "${required.collectionGroup}" in firestore.indexes.json`,
      );
    });
  }
});
