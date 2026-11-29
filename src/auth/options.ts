import type { BetterAuthOptions } from 'better-auth'

/** Options shared by the app and the better-auth CLI, which generates the auth tables from them. */
export const authOptions = {
  appName: 'Insane Reaper',
  // Sign-in is by emailed code only. These plugin routes also send email, and nothing here uses them.
  disabledPaths: ['/email-otp/request-password-reset', '/forget-password/email-otp'],
  rateLimit: {
    enabled: true,
    storage: 'database',
    customRules: {
      '/email-otp/send-verification-otp': { window: 600, max: 5 },
      '/sign-in/email-otp': { window: 600, max: 10 },
    },
  },
  // `isAdmin` opens /admin. It is set by hand in D1, and better-auth refuses it from sign-up and update-user.
  user: { additionalFields: { isAdmin: { type: 'boolean', defaultValue: false, input: false } } },
  // Sessions last 90 days and renew once a day while in use, so regular players stay signed in.
  session: { expiresIn: 90 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
  advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
} satisfies BetterAuthOptions

/** Sign-in codes and links expire after 15 minutes. */
export const SIGN_IN_SECONDS = 15 * 60
