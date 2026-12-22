import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { fileParallelism: false, testTimeout: 20000, hookTimeout: 30000, env: {
    APP_SECRET: 'test-secret-test-secret-test-secret-123', PUBLIC_URL: 'http://localhost:8080',
    APP_TZ: 'Asia/Jakarta', DB_HOST: '127.0.0.1', DB_USER: 'itnexus', DB_PASSWORD: 'testpass',
    DB_NAME: process.env.TEST_DB || 'itnexus_test', BCRYPT_ROUNDS: '4' } },
});
