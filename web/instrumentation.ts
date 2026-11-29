// Runs once when the server starts. The Node-only part lives in its own file
// so it stays out of the Edge bundle.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./instrumentation-node');
  }
}
