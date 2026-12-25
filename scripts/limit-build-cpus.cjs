/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const os = require("node:os");

const maxCpus = Math.max(1, Number.parseInt(process.env.NEXT_BUILD_CPUS || "1", 10) || 1);
const originalCpus = os.cpus.bind(os);

os.cpus = function limitedCpus() {
  const cpus = originalCpus();
  return cpus.length > maxCpus ? cpus.slice(0, maxCpus) : cpus;
};

if (typeof os.availableParallelism === "function") {
  const originalAvailable = os.availableParallelism.bind(os);
  os.availableParallelism = function limitedAvailableParallelism() {
    return Math.min(originalAvailable(), maxCpus);
  };
}
