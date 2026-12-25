import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
    testDir: './tests',
    testIgnore: 'live/**', // needs a real backend: pnpm test:tournament
    fullyParallel: true,
    retries: 0,
    reporter: 'list',
    use: {
        baseURL: 'http://localhost:5173',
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
        command: 'pnpm dev',
        // The tests mock the API; a running app must not answer what a test forgot
        env: { BACKEND_URL: 'http://127.0.0.1:1' },
        url: 'http://localhost:5173',
        reuseExistingServer: true,
        timeout: 30_000,
    },
})
