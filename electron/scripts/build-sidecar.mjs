import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const sidecarDir = path.join(root, 'sidecar')

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts })
  if (r.error) throw r.error
  if (r.status !== 0) process.exit(r.status ?? 1)
}

function goEnv(name) {
  if (process.env[name]) return process.env[name]
  const r = spawnSync('go', ['env', name], { encoding: 'utf8' })
  if (r.error || r.status !== 0) {
    throw new Error(`failed to resolve ${name} via go env: ${r.error?.message || r.stderr}`)
  }
  return r.stdout.trim()
}

function argValue(prefix) {
  const hit = process.argv.find((a) => a.startsWith(prefix))
  return hit ? hit.slice(prefix.length) : ''
}

const goos = argValue('--os=') || goEnv('GOOS')
const goarch = argValue('--arch=') || goEnv('GOARCH')
const outName = goos === 'windows' ? 'entangled-sidecar.exe' : 'entangled-sidecar'

console.log(`Building sidecar (${goos}/${goarch}) -> ${outName}`)
run('go', ['build', '-trimpath', '-ldflags=-s -w', '-o', outName, '.'], {
  cwd: sidecarDir,
  env: { ...process.env, CGO_ENABLED: '0', GOOS: goos, GOARCH: goarch },
})
console.log(`OK ${path.join(sidecarDir, outName)}`)

if (goos === 'linux' && process.platform === 'linux') {
  const outPath = path.join(sidecarDir, outName)
  const cap = spawnSync('setcap', ['cap_net_admin,cap_net_raw+ep', outPath], { stdio: 'ignore' })
  if (cap.status === 0) {
    console.log(`setcap: cap_net_admin,cap_net_raw on ${outPath}`)
  } else {
    const pk = spawnSync('pkexec', ['setcap', 'cap_net_admin,cap_net_raw+ep', outPath], { stdio: 'inherit' })
    if (pk.status !== 0) {
      console.log(`setcap skipped — run: sudo setcap cap_net_admin,cap_net_raw+ep ${outPath}`)
    }
  }
}
