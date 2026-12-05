/**
 * Compatibility shim. The console's control-plane store lives in
 * `src/stores/json-store.ts`; the audit evidence store is append-only.
 */
export { readDb, mutateDb, resetDb, dbPath } from "../stores/json-store";
