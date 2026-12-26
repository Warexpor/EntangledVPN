import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const electronDir = path.join(root, 'node_modules', 'electron')
const binName = process.platform === 'win32' ? 'electron.exe' : 'electron'
const binPath = path.join(electronDir, 'dist', binName)

if (fs.existsSync(binPath)) {
  console.log(`electron binary ok: ${binPath}`)
  process.exit(0)
}

if (process.platform === 'linux') {
  const r = spawnSync('bash', [path.join(__dirname, 'ensure-electron.sh')], { stdio: 'inherit' })
  process.exit(r.status ?? 0)
}

const installScript = path.join(electronDir, 'install.js')
if (fs.existsSync(installScript)) {
  console.log('electron binary missing; running electron/install.js ...')
  const r = spawnSync(process.execPath, [installScript], { cwd: electronDir, stdio: 'inherit' })
  if (r.status === 0 && fs.existsSync(binPath)) {
    console.log(`installed ${binPath}`)
    process.exit(0)
  }
  process.exit(r.status ?? 1)
}
