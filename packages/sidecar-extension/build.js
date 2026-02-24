/**
 * Cross-browser extension build script
 * Builds Chrome, Edge, and Firefox variants
 */

const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const SRC_DIR = path.join(__dirname, 'src')
const DIST_DIR = path.join(__dirname, 'dist')
const STORE_DIR = path.join(__dirname, 'store')

// Load version from single source of truth
let EXT_VERSION = '1.0.0'
try {
  const versionModule = require(path.join(SRC_DIR, 'version.js'))
  EXT_VERSION = versionModule.EXT_VERSION || EXT_VERSION
} catch {
  // Fallback to reading as text
  try {
    const versionFile = fs.readFileSync(path.join(SRC_DIR, 'version.js'), 'utf8')
    const match = versionFile.match(/EXT_VERSION\s*=\s*['"]([^'"]+)['"]/)
    if (match) EXT_VERSION = match[1]
  } catch {
    // Use default
  }
}

// Browser-specific manifest configs
const MANIFEST_BASE = {
  name: 'ExecutionOS Sidecar',
  version: EXT_VERSION,
  description: 'Assist execution next to the user; no credentials stored.',
  permissions: ['storage', 'activeTab', 'scripting', 'tabs'],
  host_permissions: ['<all_urls>'],
  background: { service_worker: 'src/background.js' },
  action: { default_title: 'ExecutionOS Sidecar' },
  content_scripts: [
    {
      matches: ['<all_urls>'],
      js: ['src/crypto.js', 'src/content.js'],
      run_at: 'document_idle',
    },
  ],
  web_accessible_resources: [
    { resources: ['src/assist-overlay.html'], matches: ['<all_urls>'] },
  ],
}

const CHROME_MANIFEST = {
  ...MANIFEST_BASE,
  manifest_version: 3,
  sidePanel: { default_path: 'src/panel.html' },
}

const EDGE_MANIFEST = {
  ...MANIFEST_BASE,
  manifest_version: 3,
  sidePanel: { default_path: 'src/panel.html' },
}

const FIREFOX_MANIFEST = {
  ...MANIFEST_BASE,
  manifest_version: 3,
  // Firefox supports MV3 but sidePanel may need fallback
  sidePanel: { default_path: 'src/panel.html' },
}

function copyDir(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true })
  }
  const entries = fs.readdirSync(src, { withFileTypes: true })
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name)
    const destPath = path.join(dest, entry.name)
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath)
    } else {
      fs.copyFileSync(srcPath, destPath)
    }
  }
}

function buildBrowser(browser, manifest) {
  const browserDir = path.join(DIST_DIR, browser)
  console.log(`Building ${browser}...`)

  // Clean and create dist directory
  if (fs.existsSync(browserDir)) {
    fs.rmSync(browserDir, { recursive: true, force: true })
  }
  fs.mkdirSync(browserDir, { recursive: true })

  // Copy source files
  copyDir(SRC_DIR, path.join(browserDir, 'src'))

  // Write manifest
  fs.writeFileSync(
    path.join(browserDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2)
  )

  console.log(`✓ Built ${browser} to ${browserDir}`)
}

function validateManifest(manifestPath) {
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    if (!manifest.manifest_version) {
      throw new Error('Missing manifest_version')
    }
    if (!manifest.name) {
      throw new Error('Missing name')
    }
    if (!manifest.background) {
      throw new Error('Missing background')
    }
    return true
  } catch (e) {
    console.error(`Invalid manifest at ${manifestPath}:`, e.message)
    return false
  }
}

function validateBuild() {
  console.log('Validating builds...')
  const browsers = ['chrome', 'edge', 'firefox']
  let allValid = true

  for (const browser of browsers) {
    const manifestPath = path.join(DIST_DIR, browser, 'manifest.json')
    const panelPath = path.join(DIST_DIR, browser, 'src', 'panel.html')
    const backgroundPath = path.join(DIST_DIR, browser, 'src', 'background.js')

    if (!fs.existsSync(manifestPath)) {
      console.error(`✗ ${browser}: manifest.json missing`)
      allValid = false
      continue
    }
    if (!fs.existsSync(panelPath)) {
      console.error(`✗ ${browser}: panel.html missing`)
      allValid = false
      continue
    }
    if (!fs.existsSync(backgroundPath)) {
      console.error(`✗ ${browser}: background.js missing`)
      allValid = false
      continue
    }
    if (!validateManifest(manifestPath)) {
      allValid = false
      continue
    }
    console.log(`✓ ${browser}: valid`)
  }

  return allValid
}

function packageForStore(browser) {
  const browserDir = path.join(DIST_DIR, browser)
  const zipPath = path.join(DIST_DIR, `${browser}.zip`)
  
  if (!fs.existsSync(browserDir)) {
    console.error(`✗ ${browser}: dist directory not found. Run build first.`)
    return false
  }
  
  try {
    // Create zip (using zip command, fallback to node-archiver if available)
    if (process.platform !== 'win32') {
      execSync(`cd ${browserDir} && zip -r ${zipPath} .`, { stdio: 'inherit' })
    } else {
      // Windows: use PowerShell Compress-Archive
      execSync(`powershell Compress-Archive -Path "${browserDir}\\*" -DestinationPath "${zipPath}" -Force`, { stdio: 'inherit' })
    }
    console.log(`✓ Packaged ${browser} to ${zipPath}`)
    return true
  } catch (e) {
    console.error(`✗ Failed to package ${browser}:`, e.message)
    return false
  }
}

// Export for use as module
if (require.main !== module) {
  module.exports = { buildBrowser, validateBuild, validateManifest, packageForStore }
}

// Main build
if (require.main === module) {
  const target = process.argv[2] // 'chrome', 'edge', 'firefox', or 'all'

  if (!fs.existsSync(DIST_DIR)) {
    fs.mkdirSync(DIST_DIR, { recursive: true })
  }

  if (target === 'chrome') {
    buildBrowser('chrome', CHROME_MANIFEST)
  } else if (target === 'edge') {
    buildBrowser('edge', EDGE_MANIFEST)
  } else if (target === 'firefox') {
    buildBrowser('firefox', FIREFOX_MANIFEST)
  } else {
    // Build all
    buildBrowser('chrome', CHROME_MANIFEST)
    buildBrowser('edge', EDGE_MANIFEST)
    buildBrowser('firefox', FIREFOX_MANIFEST)
  }

  // Validate
  if (!validateBuild()) {
    console.error('Build validation failed')
    process.exit(1)
  }

  // Package for store if requested
  if (process.argv[3] === '--package') {
    console.log('\nPackaging for store...')
    const browsers = target === 'all' ? ['chrome', 'edge', 'firefox'] : [target]
    let allPackaged = true
    for (const browser of browsers) {
      if (!packageForStore(browser)) {
        allPackaged = false
      }
    }
    if (!allPackaged) {
      console.error('Package failed')
      process.exit(1)
    }
  }

  console.log('Build complete')
}

// Exports handled above
