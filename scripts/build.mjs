// Hostinger membangun di host berisi puluhan CPU, tetapi batas proses akun (NPROC) rendah.
// Tanpa batas ini Next membuat terlalu banyak worker dan build berhenti. Pola sama dengan rtiinstitute.
import { spawnSync } from "node:child_process";

const cpus = process.env.NEXT_BUILD_CPUS || "1";
const env = {
  ...process.env,
  NEXT_BUILD_CPUS: cpus,
  TOKIO_WORKER_THREADS: process.env.TOKIO_WORKER_THREADS || cpus,
  RAYON_NUM_THREADS: process.env.RAYON_NUM_THREADS || cpus,
  UV_THREADPOOL_SIZE: process.env.UV_THREADPOOL_SIZE || "2",
  NEXT_TELEMETRY_DISABLED: "1",
  NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --require ./scripts/limit-build-cpus.cjs`.trim(),
};
const result = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"], { env, stdio: "inherit" });
process.exit(result.status ?? 1);
