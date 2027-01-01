import { bindings, defineConfig } from 'cf/config'

// Le contenu peut être lu dans D1 sans activer les accès d’édition.
const database = process.env.LP_V3_D1_ID
const editors = process.env.LP_V3_EDITOR_EMAILS
const editable = Boolean(database && process.env.LP_V3_KV_ID && process.env.LP_V3_ACCESS_TEAM &&
  process.env.LP_V3_ACCESS_AUD && editors)

export default defineConfig({
  worker: {
    name: 'louiseplantin-test-v3',
    entrypoint: './site/server/worker.js',
    compatibilityDate: '2026-12-31',
    workersDev: false,
    previewUrls: false,
    domains: ['test-v3.louiseplantin.fr'],
    observability: {
      enabled: true, headSamplingRate: 0.01, redactQueryString: true,
      traces: { enabled: true, headSamplingRate: 0.01 },
    },
    env: {
      DB: database ? bindings.d1({ name: 'louiseplantin-test-v3', id: database }) : undefined,
      ...(editable ? {
        MEDIA: bindings.kv({ id: process.env.LP_V3_KV_ID }),
        ...(process.env.LP_V3_CONTACT_FORM === '1' ? {
          CONTACT_LIMIT: bindings.rateLimit({ namespace: '12933', simple: { limit: 5, period: 60 } }),
        } : {}),
        ACCESS_TEAM: bindings.text(process.env.LP_V3_ACCESS_TEAM),
        ACCESS_AUD: bindings.text(process.env.LP_V3_ACCESS_AUD),
        EDITOR_EMAILS: bindings.text(editors!),
      } : {}),
    },
  },
})
