import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The browser's React Native (react-native-web) still has things the phone's no longer does: 0.94.52 used StyleSheet.absoluteFillObject,
// right in every preview and undefined on Android, where the top bar fell to the middle of the screen. The names are checked in the phone's own code.
const mobile = fileURLToPath(new URL('../mobile/', import.meta.url));
const files = (folder = mobile) => readdirSync(folder, { withFileTypes: true }).flatMap(item => ['node_modules', 'android', 'ios', 'dist', 'modules', 'assets'].includes(item.name) || item.name.startsWith('.') ? []
  : item.isDirectory() ? files(join(folder, item.name)) : item.name.endsWith('.js') ? [join(folder, item.name)] : []);
const native = file => readFileSync(join(mobile, 'node_modules/react-native', file), 'utf8');

test('tudo o que o app usa do React Native existe na versão do celular', () => {
  const root = native('index.js'), sheet = native('Libraries/StyleSheet/StyleSheetExports.js');
  const exported = new Set([...root.matchAll(/^\s*(?:get )?(\w+)(?:\(\)|:|,)/gm)].map(match => match[1]));
  const styles = new Set([...sheet.slice(sheet.indexOf('export default')).matchAll(/^ {2}(\w+)(?:,|:|\(|<)/gm)].map(match => match[1]));
  assert.ok(exported.has('Animated') && exported.has('Pressable') && styles.has('absoluteFill') && styles.has('create'), 'a leitura da lista do React Native funciona');
  const missing = [];
  for (const file of files()) {
    const code = readFileSync(file, 'utf8'), name = file.slice(mobile.length);
    for (const [, list] of code.matchAll(/import\s*\{([^}]+)\}\s*from\s*'react-native'/g))
      for (const item of list.split(',').map(part => part.trim().split(/\s+as\s+/)[0]).filter(Boolean)) if (!exported.has(item)) missing.push(`${name}: ${item}`);
    for (const [, member] of code.matchAll(/\bStyleSheet\.(\w+)/g)) if (!styles.has(member)) missing.push(`${name}: StyleSheet.${member}`);
  }
  assert.deepEqual(missing, []);
});
