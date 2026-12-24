// Opens a visible terminal already running one command: the AI's official installer or its own login, which the person
// watches and answers there. The command is always one of pc/doctor.mjs's, never text coming from a page.
const { spawn } = require('node:child_process');
const { homedir } = require('node:os');

// -EncodedCommand carries the command whole: no quoting between cmd, start and PowerShell. `start` takes the window's title
// only between quotes (without them it would open a program called MyBots), so the arguments go to cmd exactly as written.
const windows = command => ['cmd.exe', ['/d', '/c', 'start', '"MyBots"', 'powershell.exe', '-NoProfile', '-NoExit', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(command, 'utf16le').toString('base64')]];
const mac = command => ['osascript', ['-e', 'on run argv', '-e', 'tell application "Terminal" to do script (item 1 of argv)', '-e', 'tell application "Terminal" to activate', '-e', 'end run', command]];
const linux = command => {
  const script = ['sh', '-c', `${command}; exec "\${SHELL:-sh}"`];
  return [['x-terminal-emulator', ['-e', ...script]], ['gnome-terminal', ['--', ...script]], ['konsole', ['-e', ...script]], ['kitty', script], ['alacritty', ['-e', ...script]], ['foot', script], ['xterm', ['-e', ...script]]];
};
function candidates(command, platform = process.platform, statusFile) {
  if (platform === 'win32') {
    const marker = statusFile ? `$env:MYBOTS_CONNECT_STATUS='${statusFile.replaceAll("'", "''")}'; ` : '';
    return [windows(marker + command)];
  }
  const marker = statusFile ? `export MYBOTS_CONNECT_STATUS='${statusFile.replaceAll("'", "'\\''")}'; ` : '';
  return platform === 'darwin' ? [mac(marker + command)] : linux(marker + command);
}

/** True when a terminal opened; false when this system has none we know (the page then shows the command to copy). */
async function openTerminal(command, { env = process.env, platform = process.platform, run = spawn, statusFile } = {}) {
  for (const [program, args] of candidates(command, platform, statusFile)) {
    const opened = await new Promise(resolve => {
      try {
        // Always from the person's own folder: started together with Windows the app lives in System32, and from there Claude cannot open the browser.
        const child = run(program, args, { cwd: homedir(), env, detached: true, stdio: 'ignore', windowsHide: platform === 'win32', windowsVerbatimArguments: platform === 'win32' });
        child.once('error', () => resolve(false));
        if (platform === 'darwin') child.once('exit', code => resolve(code === 0));
        else child.once('spawn', () => { child.unref(); resolve(true); });
      } catch { resolve(false); }
    });
    if (opened) return true;
  }
  return false;
}
module.exports = { openTerminal, candidates };
