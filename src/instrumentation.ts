export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { configProblems } = await import("@/lib/setup");
  if (configProblems().length) return;
  const { start } = await import("@/lib/startup");
  void start();
}
