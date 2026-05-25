import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'
import { mkdirSync } from 'fs'
import { SCHEMA_SQL, DEFAULT_DATA_SQL } from './schema'

let _db: Database.Database | null = null

export function getDb(): Database.Database {
  if (_db) return _db

  const userDataPath = app.getPath('userData')
  mkdirSync(userDataPath, { recursive: true })

  const dbPath = join(userDataPath, 'jingmai-tool.db')
  _db = new Database(dbPath)

  _db.exec(SCHEMA_SQL)
  _db.exec(DEFAULT_DATA_SQL)

  return _db
}

export function closeDb(): void {
  _db?.close()
  _db = null
}
