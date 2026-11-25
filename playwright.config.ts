import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir:'./tests/e2e',
  fullyParallel:false,
  workers:1,
  timeout:35000,
  use:{baseURL:'http://127.0.0.1:4175',trace:'retain-on-failure',screenshot:'only-on-failure',acceptDownloads:true},
  webServer:{command:'node --experimental-strip-types scripts/test-web.ts',url:'http://127.0.0.1:4175',timeout:30000,reuseExistingServer:false},
  projects:[
    {name:'chromium',use:{...devices['Desktop Chrome'],channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined}},
    {name:'edge',use:{...devices['Desktop Edge'],channel:'msedge'},testMatch:/compat\.spec\.ts/},
    {name:'firefox',use:{...devices['Desktop Firefox']},testMatch:/compat\.spec\.ts/},
    {name:'webkit',use:{...devices['Desktop Safari']},testMatch:/compat\.spec\.ts/},
    {name:'mobile',use:{...devices['Pixel 7'],channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined},testMatch:/mobile\.spec\.ts/},
  ],
})
