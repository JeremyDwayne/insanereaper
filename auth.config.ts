// Used only by the auth CLI, which writes better-auth's tables:
// pnpm exec auth generate --config auth.config.ts --output src/db/auth-schema.ts
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { emailOTP } from 'better-auth/plugins'
import { authOptions } from './src/auth/options.ts'

export const auth = betterAuth({
  ...authOptions,
  database: drizzleAdapter({}, { provider: 'sqlite' }),
  plugins: [emailOTP({ sendVerificationOTP: async () => {} })],
})
