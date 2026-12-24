const { spawnSync } = require('node:child_process');
const result = spawnSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build', '--webpack'], {
  stdio: 'inherit',
  env: { ...process.env, PAK_LOW_MEMORY: '1', NEXT_TELEMETRY_DISABLED: '1',
    NODE_OPTIONS: '--max-old-space-size=1152', RAYON_NUM_THREADS: '1' },
});
process.exitCode = result.status ?? 1;
