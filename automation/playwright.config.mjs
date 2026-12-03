// Runs the approved run's TypeScript specs with one Chromium worker.
import { defineConfig } from '@playwright/test';
import { isAbsolute, join } from 'node:path';

const { QA_AUTOMATION_DIR, QA_AUTOMATION_RESULTS } = process.env;
if (!QA_AUTOMATION_DIR || !isAbsolute(QA_AUTOMATION_DIR)
  || !QA_AUTOMATION_RESULTS || !isAbsolute(QA_AUTOMATION_RESULTS)) {
  throw new Error('Set QA_AUTOMATION_DIR and QA_AUTOMATION_RESULTS to absolute paths.');
}

export default defineConfig({
  testDir: QA_AUTOMATION_DIR,
  testMatch: '**/*.spec.ts',
  testIgnore: '**/test-output/**',
  outputDir: join(QA_AUTOMATION_DIR, 'test-output'),
  workers: 1,
  retries: 0,
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  use: {
    baseURL: 'https://practicesoftwaretesting.com',
    testIdAttribute: 'data-test',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  reporter: [['list'], ['json', { outputFile: QA_AUTOMATION_RESULTS }]],
});
