// Resets a user's password and revokes all their sessions and MCP keys (RF17).
// Usage: npm run reset-password -- <email>   (prod: node dist/scripts/reset-password.js <email>)
// The new password is read from stdin so it never lands in the shell history.
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { auth } from '../auth/auth.js';
import { prisma } from '../common/prisma/prisma.client.js';

async function readPassword(prompt: string): Promise<string> {
  if (!process.stdin.isTTY) {
    // Piped input (e.g. `echo pw | ...`): take the first line; closed stdin gives ''.
    let input = '';
    for await (const chunk of process.stdin) input += String(chunk);
    return input.split(/\r?\n/)[0] ?? '';
  }
  // Hide the typed characters: readline echoes through its output stream, so it
  // gets one that discards everything; the prompt is printed directly.
  const muted = new Writable({ write: (_chunk, _encoding, callback) => callback() });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: true });
  rl.on('SIGINT', () => {
    rl.close();
    process.stdout.write('\n');
    process.exit(130);
  });
  process.stdout.write(prompt);
  const answer = await rl.question('');
  rl.close();
  process.stdout.write('\n');
  return answer;
}

function fail(message: string) {
  console.error(message);
  process.exitCode = 1;
}

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    return fail('Usage: reset-password <email>');
  }

  const ctx = await auth.$context;
  const found = await ctx.internalAdapter.findUserByEmail(email, {
    includeAccounts: true,
  });
  if (!found?.accounts.some((account) => account.providerId === 'credential')) {
    return fail(`No email/password account for ${email}`);
  }

  const password = await readPassword('New password: ');
  const { minPasswordLength, maxPasswordLength } = ctx.password.config;
  if (password.length < minPasswordLength || password.length > maxPasswordLength) {
    return fail(
      `Password must be between ${minPasswordLength} and ${maxPasswordLength} characters`,
    );
  }

  // Keys first: if a later step fails, a stolen key is already gone.
  const { count: keys } = await prisma.mcpKey.deleteMany({
    where: { userId: found.user.id },
  });
  await ctx.internalAdapter.updatePassword(found.user.id, await ctx.password.hash(password));
  const { count } = await prisma.session.deleteMany({
    where: { userId: found.user.id },
  });
  console.log(`Password reset for ${email}; ${count} session(s) and ${keys} MCP key(s) revoked`);
}

main()
  .catch((error: unknown) => {
    console.error('Password reset failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
