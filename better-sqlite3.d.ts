/** Stub for optional native dep (packages/mirror-worker, packages/runtime-node). */
declare module 'better-sqlite3' {
  class Database {
    constructor(filename: string, options?: object)
    prepare(sql: string): unknown
    exec(sql: string): this
    close(): this
  }
  namespace Database {
    type Database = Database
  }
  export = Database
}
