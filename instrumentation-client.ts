import { startSentryAfterLoad } from '@/lib/observability/client-sentry'

// Sentry's options live in lib/observability/client-sentry.ts. Keep this file: withSentryConfig injects build
// values (such as the route manifest) into it.
startSentryAfterLoad()
