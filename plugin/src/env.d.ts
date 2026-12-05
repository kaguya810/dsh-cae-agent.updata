/**
 * env.d.ts — pull DSH's private service augmentations into the type program.
 *
 * DSH services extend the Cordis `Context` interface from inside their own
 * declaration files (`declare module '@deepseek-ai/cordis'`), so a service such
 * as `ctx.attachments` only typechecks when the package that owns it is part of
 * the program — even though this plugin never calls that package at runtime.
 *
 * These are type-only imports: they are erased at build time and contribute no
 * runtime dependency. The packages themselves are devDependencies pinned to the
 * exact versions bundled with the DSH host, so `npm install` alone is enough to
 * typecheck the plugin offline (the installed DSH app ships JS only, without
 * `.d.ts` files, which is why resolution previously fell back to implicit any).
 */
import type {} from '@deepseek-ai/dsh-attachment'
import type {} from '@deepseek-ai/dsh-tools'
