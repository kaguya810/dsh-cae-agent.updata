// A faithful stand-in for the Cordis plugin context, for the offline tests that
// do not boot a real Context (smoke + codegen).
//
// Why this file exists: `apply()` calls `ctx.effect(...)` (see registerTelemetry)
// and reads `ctx.webServer` / `ctx.webRuntime`, because the plugin declares
// `inject = ['tools', 'attachments', 'webServer', 'webRuntime']`. An ad-hoc
// `{ tools, attachments }` literal is therefore NOT a valid context: it throws
// `ctx.effect is not a function`, and the failure looks like a runtime
// incompatibility when it is really an incomplete test double.
//
// `effect(fn, label)` mirrors Cordis semantics: it runs `fn` immediately, keeps
// whatever disposer `fn` returns, and returns a disposer of its own. Calls are
// recorded so a test can assert registration/cleanup without booting the runtime.

export function createFakeCtx() {
  /** Tool definitions passed to ctx.tools.register, in registration order. */
  const registeredTools = []
  /** Web routes passed to ctx.webServer.register, in registration order. */
  const registeredRoutes = []
  /** One entry per ctx.effect() call: { label, dispose }. */
  const effects = []

  const ctx = {
    // --- recorded state (test-only) ---
    registeredTools,
    registeredRoutes,
    effects,

    // --- services declared by the plugin's `inject` ---
    tools: {
      register(definition) {
        registeredTools.push(definition)
        return () => {}
      },
    },

    attachments: {
      async saveImage() {
        return {}
      },
    },

    webServer: {
      register(route) {
        registeredRoutes.push(route)
        return () => {}
      },
    },

    webRuntime: {
      trustedHosts: [],
    },

    /**
     * Cordis-compatible effect scope.
     * @param {() => (() => void) | void} fn effect body; may return a disposer.
     * @param {string} [label] diagnostic label, kept for assertions.
     * @returns {() => void} disposer for this effect.
     */
    effect(fn, label = 'anonymous') {
      const dispose = fn()
      effects.push({ label, dispose })
      return () => {
        if (typeof dispose === 'function') dispose()
      }
    },
  }

  return ctx
}
