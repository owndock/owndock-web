import type { Page } from '@playwright/test'

export function capturePageDiagnostics(page: Page) {
  const failures: string[] = []

  page.on('console', (message) => {
    if (message.type() === 'warning' || message.type() === 'error') {
      const text = message.text()
      if (!isKnownBrowserEngineDiagnostic(text)) failures.push(`console.${message.type()}: ${text}`)
    }
  })
  page.on('pageerror', (error) => failures.push(`pageerror: ${error.message}`))

  return failures
}

function isKnownBrowserEngineDiagnostic(message: string) {
  return message.includes('This site appears to use a scroll-linked positioning effect.')
}
