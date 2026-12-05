import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { FACE_COLORS, HUES } from '../lib/mimo.mjs';

// The phone draws each bot as the mascot in its color (redesign, stage 1): every color a bot can have needs every pose.
const POSES = ['parado', 'trabalhando', 'pensando', 'dormindo', 'acenando', 'comemorando'];
test('o bichinho existe em todas as cores dos bots e em todas as poses', () => {
  const table = readFileSync(new URL('../mobile/assets/mascot/index.js', import.meta.url), 'utf8');
  for (const hex of [...FACE_COLORS.map(([value]) => value), ...Object.values(HUES)]) {
    const key = hex.slice(1).toLowerCase();
    for (const pose of POSES) {
      assert.ok(existsSync(new URL(`../mobile/assets/mascot/${key}-${pose}.webp`, import.meta.url)), `${key}-${pose}.webp`);
      assert.ok(table.includes(`require('./${key}-${pose}.webp')`), `${key}-${pose} na tabela`);
    }
  }
  const head = JSON.parse(table.match(/export const HEAD = (\{.*\});/)[1]);
  for (const pose of POSES) assert.ok(head[pose].every(value => value > 0 && value < 1), `cabeça de ${pose}`);
});
