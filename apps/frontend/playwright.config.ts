import { defineConfig, devices } from '@playwright/test'

// Own port, so another project's dev server on 5173 is never tested by mistake
const URL = 'http://localhost:5273'

export default defineConfig({
    testDir: './tests',
    testIgnore: 'live/**', // needs a real backend: pnpm test:tournament
    fullyParallel: true,
    retries: 0,
    reporter: 'list',
    use: {
        baseURL: URL,
        trace: 'on-first-retry',
    },
    projects: [
        {
            name: 'mobile',
            use: { ...devices['iPhone 14'], viewport: { width: 390, height: 844 } },
        },
        {
            name: 'desktop',
            use: { viewport: { width: 1280, height: 800 } },
        },
    ],
    webServer: {
        command: 'pnpm dev --port 5273 --strictPort',
        // The tests mock the API; a running app must not answer what a test forgot
        env: { BACKEND_URL: 'http://127.0.0.1:1' },
        url: URL,
        reuseExistingServer: false,
        timeout: 30_000,
    },
})
