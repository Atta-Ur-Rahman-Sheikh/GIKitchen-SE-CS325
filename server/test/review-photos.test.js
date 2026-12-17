import test from 'node:test';
import assert from 'node:assert/strict';
import { isPhoto } from '../../client/src/lib/api.js';
import { config } from '../src/config.js';
import { reviewOut } from '../src/serialize.js';

test('reviews render hosted and local uploads as photos while keeping pixel sprites', () => {
  config.supabaseUrl = 'https://storage.example';
  config.supabaseKey = 'test-key';
  config.photoBucket = 'photos';

  const hosted = reviewOut({ photo: 'https://storage.example/storage/v1/object/public/photos/review.png' });
  assert.equal(hosted.photo, '/api/photos/review.png');
  assert.equal(isPhoto(hosted.photo), true);
  assert.equal(isPhoto('/uploads/review.png'), true);
  assert.equal(isPhoto('data:image/png;base64,AAAA'), true);
  assert.equal(isPhoto('https://example.com/review.png'), true);
  assert.equal(isPhoto(reviewOut({ photo: 'noodles' }).photo), false);
});
