/* eslint-env node */
/* global document, innerWidth, window */
import fs from 'node:fs'
import assert from 'node:assert/strict'
const { buildSync } = await import(process.env.ESBUILD_MODULE || '../../fecot-managment/node_modules/esbuild/lib/main.js')
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || '../../fevoco-managment/node_modules/playwright/index.mjs')

const source = `
import React from 'react'
import { createRoot } from 'react-dom/client'
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime'
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime'
import { ServiceUnavailable } from './components/dashboard/service-unavailable'
import { SessionProvider } from './components/auth/session-context'
const cfg = window.__UNAVAILABLE_CFG__
createRoot(document.getElementById('root')).render(
  <AppRouterContext.Provider value={{ push() {}, replace() {}, refresh() {}, prefetch() {}, back() {}, forward() {} }}>
    <PathnameContext.Provider value="/service-indisponible">
      <SessionProvider user={null}>
        <ServiceUnavailable
          navigationDisplay={cfg.navigationDisplay}
          hasSession={cfg.hasSession}
          returnTo={cfg.returnTo}
          retry={cfg.withRetry ? () => { window.__RETRIED__ = true } : undefined}
        />
      </SessionProvider>
    </PathnameContext.Provider>
  </AppRouterContext.Provider>
)
`

const js = buildSync({
  stdin: { contents: source, loader: 'tsx', resolveDir: process.cwd() },
  bundle: true,
  write: false,
  platform: 'browser',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
  tsconfig: 'tsconfig.json',
}).outputFiles[0].text

function loadCss() {
  for (const dir of ['.next/static', '.next/dev/static']) {
    if (!fs.existsSync(dir)) continue
    const files = fs
      .readdirSync(dir, { recursive: true })
      .map((file) => String(file))
      .filter((file) => file.endsWith('.css') && !file.includes('login'))
    if (files.length) return files.map((file) => fs.readFileSync(`${dir}/${file}`, 'utf8')).join('\n')
  }
  return ''
}
const css = loadCss()

const browser = await chromium.launch()
fs.mkdirSync('docs/performance/auth', { recursive: true })
const results = []

try {
  for (const viewport of [
    { width: 1440, height: 900, desktop: true, shot: 'service-unavailable-1440.png' },
    { width: 390, height: 844, desktop: false, shot: 'service-unavailable-390.png' },
  ]) {
    // 1. Scénario avec session valide et menu confirmé (AUT-SPT)
    const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } })
    const errors = []
    let apiCalls = 0
    page.on('pageerror', (error) => { errors.push(error.message); console.error('PAGEERROR:', error.message) })
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname === '/unavailable.js') return route.fulfill({ contentType: 'application/javascript', body: js })
      if (decodeURIComponent(url.pathname) === '/Image 1.png' || url.pathname === '/_next/image') {
        return route.fulfill({ contentType: 'image/png', body: fs.readFileSync('public/Image 1.png') })
      }
      if (url.pathname.startsWith('/api/')) {
        apiCalls++
        return route.fulfill({ status: 503, json: { error: 'Indisponible' } })
      }
      if (url.hostname === 'unavailable.test') {
        const mode = url.searchParams.get('mode') || 'session'
        const cfg =
          mode === 'anonymous'
            ? { navigationDisplay: null, hasSession: false, returnTo: '/', withRetry: false }
            : mode === 'session-no-cookie'
              ? { navigationDisplay: null, hasSession: true, returnTo: '/athletes', withRetry: false }
              : mode === 'retry'
                ? { navigationDisplay: { readBlocks: ['AUT-SPT'], superAdmin: false }, hasSession: true, returnTo: '/', withRetry: true }
                : { navigationDisplay: { readBlocks: ['AUT-SPT'], superAdmin: false }, hasSession: true, returnTo: '/athletes?statut=ACTIF', withRetry: false }
        return route.fulfill({
          contentType: 'text/html',
          body: `<html lang="fr" class="dark"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>window.__UNAVAILABLE_CFG__=${JSON.stringify(cfg)}</script><script src="/unavailable.js"></script></body></html>`,
        })
      }
      return route.abort()
    })

    await page.goto('http://unavailable.test/service-indisponible?mode=session')
    await page.getByRole('heading', { name: 'Service indisponible', exact: true }).waitFor()
    await page.getByText('Service momentanément indisponible', { exact: true }).waitFor()
    await page.getByText(/Votre session n’a pas été supprimée/).waitFor()
    await page.getByRole('button', { name: 'Déconnexion', exact: true }).waitFor()
    const retryHref = await page.getByRole('link', { name: 'Réessayer', exact: true }).getAttribute('href')
    assert.equal(retryHref, '/athletes?statut=ACTIF')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    await page.screenshot({ path: `docs/performance/auth/${viewport.shot}`, fullPage: true, animations: 'disabled' })

    if (viewport.desktop) {
      await page.getByRole('link', { name: 'Athlètes', exact: true }).waitFor()
      await page.getByRole('link', { name: 'Tableau de bord', exact: true }).waitFor()
    } else {
      await page.getByRole('button', { name: 'Ouvrir la navigation principale', exact: true }).click()
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('link', { name: 'Athlètes', exact: true }).waitFor()
      await page.keyboard.press('Escape')
    }

    // 2. Scénario session valide existante sans cookie febadco_navigation : la navigation reste complète
    await page.goto('http://unavailable.test/service-indisponible?mode=session-no-cookie')
    await page.getByText('Service momentanément indisponible', { exact: true }).waitFor()
    if (viewport.desktop) {
      await page.getByRole('link', { name: 'Tableau de bord', exact: true }).waitFor()
      await page.getByRole('link', { name: 'Ligues', exact: true }).waitFor()
      await page.getByRole('link', { name: 'Athlètes', exact: true }).waitFor()
    } else {
      await page.getByRole('button', { name: 'Ouvrir la navigation principale', exact: true }).click()
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('link', { name: 'Athlètes', exact: true }).waitFor()
      await page.keyboard.press('Escape')
    }

    // 3. Scénario sans session : Tableau de bord uniquement + Revenir à la connexion
    await page.goto('http://unavailable.test/service-indisponible?mode=anonymous')
    await page.getByText('Service momentanément indisponible', { exact: true }).waitFor()
    await page.getByRole('link', { name: 'Revenir à la connexion', exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Déconnexion', exact: true }).count(), 0)
    if (viewport.desktop) {
      assert.equal(await page.getByRole('link', { name: 'Tableau de bord', exact: true }).count(), 1)
      assert.equal(await page.getByRole('link', { name: 'Athlètes', exact: true }).count(), 0)
      assert.equal(await page.getByRole('link', { name: 'Ligues', exact: true }).count(), 0)
    } else {
      await page.getByRole('button', { name: 'Ouvrir la navigation principale', exact: true }).click()
      const dialog = page.getByRole('dialog')
      assert.equal(await dialog.getByRole('link', { name: 'Tableau de bord', exact: true }).count(), 1)
      assert.equal(await dialog.getByRole('link', { name: 'Athlètes', exact: true }).count(), 0)
      await page.keyboard.press('Escape')
    }

    // 3. Scénario app/error.tsx avec callback retry
    await page.goto('http://unavailable.test/service-indisponible?mode=retry')
    await page.getByRole('button', { name: 'Réessayer', exact: true }).click()
    assert.equal(await page.evaluate(() => Boolean(window.__RETRIED__)), true)

    assert.equal(apiCalls, 0)
    assert.deepEqual(errors, [])
    results.push({ width: viewport.width, height: viewport.height, sessionNav: true, anonymousFallbackHomeOnly: true, retryCallback: true, apiCalls, overflow: false, errors: 0 })
    await page.close()
  }

  fs.writeFileSync('docs/performance/auth/service-unavailable-checks.json', JSON.stringify(results, null, 2) + '\n')
  console.log(JSON.stringify(results))
} finally {
  await browser.close()
}
