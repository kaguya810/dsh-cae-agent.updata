#!/usr/bin/env node
/**
 * link-deps — link the ONE private DSH package that cannot come from npm.
 *
 * WHY ONLY @deepseek-ai/dsh-tools
 *   Every other private DSH package (cordis, schemastery, dsh-attachment,
 *   dsh-util-values) is self-contained: npm installs it, `tsc` gets its types,
 *   `node` runs it. dsh-tools is different — its runtime eagerly imports its own
 *   peers (@deepseek-ai/dsh-llm, dsh-agent, dsh-session, dsh-scope,
 *   dsh-system-prompt, dsh-user-approval) and declares them as peerDependencies,
 *   so npm never installs them. That closure does not terminate by hand; the DSH
 *   host install is the only complete tree. So dsh-tools resolves to the host.
 *
 * WHY THIS IS A SCRIPT
 *   npm owns node_modules and prunes anything it did not install, so the link
 *   cannot be committed. It runs from `postinstall` to be recreated right after
 *   npm reconciles the tree.
 *
 * TYPES COME FROM ELSEWHERE
 *   The host install ships JavaScript only (no lib/types/*.d.ts), so typecheck
 *   and build use the aliased devDependency `dsh-types-dsh-tools` via the
 *   `paths` block in tsconfig.json. This script is only needed to RUN the tests.
 *
 * Exit code: 0 on success or when a DSH install cannot be found in optional
 * mode (so `npm install` never fails on a machine without DSH). With
 * `--required`, a missing DSH install is a hard error.
 */
import { existsSync, lstatSync, mkdirSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PACKAGES = ['dsh-tools']

const scriptDir = dirname(fileURLToPath(import.meta.url))
const packageRoot = join(scriptDir, '..')
const scopeDir = join(packageRoot, 'node_modules', '@deepseek-ai')

const required = process.argv.includes('--required')

/** Directories that may contain a `@deepseek-ai` scope with the host packages. */
function candidateDshNodeModules() {
  const fromEnv = process.env.DSH_NODE_MODULES
  const localAppData = process.env.LOCALAPPDATA
  const appData = process.env.APPDATA
  return [
    fromEnv,
    localAppData && join(localAppData, 'Programs', 'DeepSeek Harness Desktop', 'resources', 'app.asar.unpacked', 'node_modules'),
    appData && join(appData, 'npm', 'node_modules', '@deepseek-ai', 'dsh', 'node_modules'),
  ].filter(Boolean)
}

function resolveDshNodeModules() {
  for (const candidate of candidateDshNodeModules()) {
    if (existsSync(join(candidate, '@deepseek-ai'))) return candidate
  }
  return undefined
}

const dsh = resolveDshNodeModules()

if (!dsh) {
  const message =
    'link-deps: could not locate a DSH install (no @deepseek-ai scope found).\n' +
    '  typecheck + build are unaffected; only RUNNING the tests needs it.\n' +
    '  Point at one explicitly with DSH_NODE_MODULES=<.../node_modules>.'
  if (required) {
    console.error(message)
    process.exit(1)
  }
  console.warn(message)
  process.exit(0)
}

mkdirSync(scopeDir, { recursive: true })

let failed = false
for (const name of PACKAGES) {
  const source = join(dsh, '@deepseek-ai', name)
  const link = join(scopeDir, name)

  if (!existsSync(source)) {
    console.error(`link-deps: missing in DSH install: ${source}`)
    failed = true
    continue
  }

  if (existsSync(link) || isDanglingLink(link)) {
    if (sameTarget(link, source)) {
      console.log(`link-deps: ok @deepseek-ai/${name}`)
      continue
    }
    const stat = lstatSafe(link)
    if (stat && !stat.isSymbolicLink()) {
      // npm installed this package for real; its peer closure will be incomplete.
      console.warn(`link-deps: replacing real directory with host link: @deepseek-ai/${name}`)
      rmSync(link, { recursive: true, force: true })
    } else {
      // Removes the link itself; never the DSH install it points at.
      rmSync(link, { force: true })
    }
  }

  // 'junction' is required on Windows (no admin/developer mode needed); it is
  // ignored on POSIX, where a directory symlink is created instead.
  symlinkSync(source, link, process.platform === 'win32' ? 'junction' : 'dir')
  console.log(`link-deps: linked @deepseek-ai/${name} -> ${source}`)
}

if (failed) process.exit(1)
console.log('link-deps: done')

function lstatSafe(path) {
  try {
    return lstatSync(path)
  } catch {
    return undefined
  }
}

/** True when `link` already resolves to `source` (junction targets compare equal). */
function sameTarget(link, source) {
  try {
    return realpathSync(link) === realpathSync(source)
  } catch {
    return false
  }
}

/** A link whose target no longer exists: existsSync() is false but the link is. */
function isDanglingLink(path) {
  const stat = lstatSafe(path)
  return Boolean(stat && stat.isSymbolicLink())
}
