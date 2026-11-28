import test from 'node:test';
import assert from 'node:assert/strict';
import { CHUNK, districtAt, landmarkAt, detourForChunk } from '../src/coastline.js';
import { addLandmark } from '../src/landmarks.js';

test('each stretch keeps a continuous marina and rocky cape; the lighthouse belongs to its own road', () => {
  for (const lap of [-3000, -4, -3, -2, -1, 0, 1, 2, 3, 4]) {
    const marina = [];
    const cape = [];

    for (let phase = 0; phase < 12; phase++) {
      const index = lap * 12 + phase;
      const area = landmarkAt(index);
      if (!area) continue;
      const parts = [];
      const boxes = [];
      const obstacles = [];
      const add = (key, x, y, z, w, h, d, color) => {
        assert.match(color, /^#[\da-f]{6}$/i);
        parts.push(key);
      };
      addLandmark(index, area, add, (...args) => boxes.push(args), [], obstacles);
      const district = districtAt(index * CHUNK + CHUNK / 2);
      if (area.kind === 'marina') {
        marina.push(phase);
        assert.equal(district, 'Яхтенная марина');
        assert.equal(parts.filter(key => key === 'yachtBody').length, 4);
        assert.equal(parts.filter(key => key === 'yachtSet').length, 2);
        assert.equal(parts.filter(key => key === 'yachtFurled').length, 2);
        assert.equal(boxes.length, 1);
      } else if (area.kind==='cape') {
        cape.push(phase);
        assert.equal(district, detourForChunk(index)?.kind==='lighthouse'?'Мыс Маячный':'Скалистый мыс');
        assert.ok(parts.includes('reef'));
        assert.ok(!parts.includes('beacon'));
      }
    }
    for (const area of [marina, cape]) {
      assert.ok(area.length >= 2);
      assert.equal(area.at(-1) - area[0] + 1, area.length);
    }
  }
});
