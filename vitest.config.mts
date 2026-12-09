import { defineConfig } from 'vitest/config';

// Used by `ng test` (angular.json → test.options.runnerConfig).
// Worker threads start inside the existing Node process. The default "forks" pool spawns a new
// process, and on a memory-constrained machine that cold start can exceed Vitest's fixed
// 60-second worker start limit, so no tests run at all.
// The test files run one after another in a single worker: starting one worker per file at the
// same time exceeded that limit on this machine as soon as there were two spec files.
export default defineConfig({
  test: {
    pool: 'threads',
    fileParallelism: false,
    maxWorkers: 1,
  },
});
