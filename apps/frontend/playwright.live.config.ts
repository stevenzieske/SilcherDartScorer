import { defineConfig } from '@playwright/test'

export default defineConfig({
    testDir: './tests/live',
    reporter: 'list',
    use: { baseURL: process.env.APP_URL, trace: 'retain-on-failure', actionTimeout: 15_000 },
})
