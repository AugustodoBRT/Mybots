import { homedir } from 'node:os';
import { localStatus } from './server.mjs';
import { findChrome } from './chrome.mjs';
import { aiBinary } from '../lib/ai-runtimes.mjs';
import cli from '../lib/cli-bin.cjs';
import aiErrors from '../lib/ai-errors.cjs';

export const AGY_LOGIN_NOTE = 'Na janela preta que abriu, aperte Enter. Depois entre na sua conta Google na página do navegador. Quando aqui aparecer Pronto, pode fechar a janela preta.';

const shellQuote = value => "'" + String(value).replaceAll("'", "'\\''") + "'";
const psQuote = value => "'" + String(value).replaceAll("'", "''") + "'";

export function assistants(platform = process.platform) {
  const windows = platform === 'win32';
  return [
    { key: 'codex', name: 'ChatGPT', program: 'Codex', install: windows ? "$env:CODEX_NON_INTERACTIVE='1'; irm https://chatgpt.com/codex/install.ps1 | iex" : 'script=$(curl -fsSL https://chatgpt.com/codex/install.sh) && printf "%s\\n" "$script" | CODEX_NON_INTERACTIVE=1 sh', login: 'codex login', link: 'https://github.com/openai/codex' },
    { key: 'claude', name: 'Claude', program: 'Claude Code', install: windows ? 'irm https://claude.ai/install.ps1 | iex' : 'script=$(curl -fsSL https://claude.ai/install.sh) && printf "%s\\n" "$script" | bash', login: 'claude auth login', link: 'https://claude.com/claude-code' },
    { key: 'agy', name: 'Gemini', program: 'Antigravity', install: windows ? 'irm https://antigravity.google/cli/install.ps1 | iex' : 'script=$(curl -fsSL https://antigravity.google/cli/install.sh) && printf "%s\\n" "$script" | bash', login: 'agy', link: 'https://antigravity.google/docs/getting-started', loginNote: AGY_LOGIN_NOTE },
    { key: 'opencode', name: 'opencode', install: windows ? 'npm.cmd install -g opencode-ai' : 'npm install -g opencode-ai', login: 'opencode auth login', loginNote: 'Na janela que abriu, escolha o serviço da sua conta e siga as instruções para entrar.', link: 'https://opencode.ai' }
  ];
}

export const AIS = assistants();

export function connectCommand(item, { platform = process.platform, binary = item.key, folders = [] } = {}) {
  const install = `O MyBots está instalando o ${item.name}. Não feche esta janela.`;
  const login = item.loginNote || 'Agora entre na sua conta na página que abriu no navegador.';
  const ready = 'Tudo certo. Pode fechar esta janela.';
  const installError = `Não consegui instalar ${item.name}. Volte ao MyBots e toque em Tentar de novo.`;
  const loginError = 'A conexão da conta não foi concluída. Volte ao MyBots e toque em Tentar de novo.';
  const args = item.login.split(' ').slice(1).join(' ');
  const verify = { codex: 'login status', claude: 'auth status', agy: 'models' }[item.key];
  if (platform === 'win32') {
    // `pastas`: where the installers put the programs. The new window does not know them, neither right after installing nor on a second try.
    const installer = psQuote("$ErrorActionPreference = 'Stop'; " + item.install + "; if (-not $? -or $LASTEXITCODE) { exit 1 }");
    const find = /[\\/]/.test(binary) ? `$program = ${psQuote(binary)}` : `
      $program = Get-Command -Name ${psQuote(binary + '.exe')}, ${psQuote(binary + '.cmd')} -CommandType Application -ErrorAction SilentlyContinue |
        Where-Object { $_.Source -notmatch '\\\\WindowsApps\\\\' } | Select-Object -First 1 -ExpandProperty Source`;
    return `
function etapa($state, $text) {
  if ($env:MYBOTS_CONNECT_STATUS) { [IO.File]::WriteAllText($env:MYBOTS_CONNECT_STATUS, $state) }
  Write-Host $text
}
function pastas { $env:Path = (@($env:Path, [Environment]::GetEnvironmentVariable('Path', 'User')) + @(${folders.map(psQuote).join(', ')})) -join ';' }
$ErrorActionPreference = 'Stop'
try {
  pastas
  ${find}
  if (${item.available ? '$false' : '$true'} -and -not $program) {
    etapa installing ${psQuote(install)}
    $LASTEXITCODE = 0
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ${installer}
    if (-not $? -or $LASTEXITCODE -ne 0) { throw 'install' }
    pastas
    ${find}
  }
  if (-not $program -or -not (Test-Path -LiteralPath $program)) { throw 'install' }
} catch { etapa installFailed ${psQuote(installError)}; return }
try {
  etapa login ${psQuote(login)}
  $ErrorActionPreference = 'Continue'
  $LASTEXITCODE = 0
  & $program ${args}
  if (-not $? -or $LASTEXITCODE -ne 0) { throw 'login' }
  ${verify ? `& $program ${verify} 2>&1 | Out-Null; if ($LASTEXITCODE -ne 0) { throw 'login' }` : ''}
  etapa ready ${psQuote(ready)}
} catch { etapa loginFailed ${psQuote(loginError)} }
`.trim();
  }
  return `sh -c ${shellQuote(`
step() {
  if [ -n "$MYBOTS_CONNECT_STATUS" ]; then printf '%s' "$1" > "$MYBOTS_CONNECT_STATUS"; fi
  printf '%s\\n' "$2"
}
PATH="$PATH:\${CODEX_INSTALL_DIR:-$HOME/.local/bin}:$HOME/.local/bin:$HOME/.agy/bin"
export PATH
if ! command -v ${shellQuote(binary)} >/dev/null 2>&1; then
  ${item.available ? `step installFailed ${shellQuote(installError)}; exit 1` : `
  step installing ${shellQuote(install)}
  if ! ( ${item.install} ) || ! command -v ${shellQuote(binary)} >/dev/null 2>&1; then
    step installFailed ${shellQuote(installError)}
    exit 1
  fi`}
fi
step login ${shellQuote(login)}
if ${shellQuote(binary)} ${args}${verify ? ` && ${shellQuote(binary)} ${verify} >/dev/null 2>&1` : ''}; then
  step ready ${shellQuote(ready)}
else
  step loginFailed ${shellQuote(loginError)}
  exit 1
fi`.trim())}`;
}

export { findChrome };

export async function doctor() {
  const [{ connections }, online] = await Promise.all([localStatus({ details: false }), aiErrors.online()]);
  return {
    online,
    platform: process.platform, home: homedir(),
    ais: AIS.map(item => {
      const state = connections[item.key];
      const binary = aiBinary(item.key);
      const windows = process.platform === 'win32';
      const located = windows && cli.locateCommand(binary);
      const row = { ...item, ...state };
      const command = connectCommand(row, { binary: located || (row.available ? binary : item.key), folders: windows ? cli.knownFolders(process.env).slice(0, 5) : [] });
      return { ...row, command };
    }),
    chrome: findChrome()
  };
}
