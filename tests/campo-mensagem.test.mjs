import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { phoneGuidance } = createRequire(import.meta.url)('../lib/codex-runner.cjs');

test('o campo de mensagem não limita as linhas no Android', () => {
  // `rows` becomes the maximum of lines on Android; scripts/emulator/telas.sh measures the real field.
  const source = readFileSync(new URL('../mobile/components/shared.js', import.meta.url), 'utf8');
  const field = source.slice(source.indexOf('const field = <TextInput'), source.indexOf('selectionColor', source.indexOf('const field = <TextInput')));
  assert.match(field, /multiline rows=\{Platform\.OS === 'web' \? 1 : undefined/);
  assert.doesNotMatch(field, /numberOfLines/);
});

test('com o controle do celular desligado, o bot diz onde ligar', () => {
  assert.match(phoneGuidance(false), /desligado.*perfil.*Controlar o celular.*Acesso/s); assert.match(phoneGuidance(false), /Não proponha adb/);
  assert.match(phoneGuidance(true), /phone_open_app/);
});
