import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function createDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS repositories (
      full_name TEXT PRIMARY KEY,
      owner_login TEXT NOT NULL,
      owner_avatar TEXT,
      name TEXT NOT NULL,
      html_url TEXT NOT NULL,
      homepage TEXT,
      description TEXT,
      readme_excerpt TEXT,
      ai_summary_zh TEXT,
      ai_summary_source_hash TEXT,
      language TEXT,
      topics_json TEXT NOT NULL DEFAULT '[]',
      license_name TEXT,
      created_at TEXT,
      pushed_at TEXT,
      stars_latest INTEGER NOT NULL DEFAULT 0,
      forks_latest INTEGER NOT NULL DEFAULT 0,
      open_issues_latest INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL CHECK(category IN (
        'daily_growth',
        'mtd_growth',
        'sunday_monthly_rising',
        'sunday_global_top'
      )),
      snapshot_date TEXT NOT NULL,
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      data_source TEXT NOT NULL,
      trigger_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'success',
      summary_note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_snapshots_cat_date
      ON snapshots(category, snapshot_date DESC, id DESC);

    CREATE TABLE IF NOT EXISTS snapshot_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      snapshot_id INTEGER NOT NULL REFERENCES snapshots(id) ON DELETE CASCADE,
      repo_full_name TEXT NOT NULL REFERENCES repositories(full_name),
      rank INTEGER NOT NULL,
      prev_rank INTEGER,
      stars_total INTEGER NOT NULL,
      stars_delta INTEGER NOT NULL,
      forks_total INTEGER NOT NULL,
      metric_label TEXT NOT NULL,
      score REAL NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_snapshot_items_sid
      ON snapshot_items(snapshot_id, rank);

    CREATE INDEX IF NOT EXISTS idx_snapshot_items_repo
      ON snapshot_items(repo_full_name);

    CREATE TABLE IF NOT EXISTS repo_star_history (
      repo_full_name TEXT NOT NULL,
      recorded_date TEXT NOT NULL,
      stars INTEGER NOT NULL,
      forks INTEGER NOT NULL,
      PRIMARY KEY (repo_full_name, recorded_date)
    );

    CREATE TABLE IF NOT EXISTS job_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_type TEXT NOT NULL,
      trigger_type TEXT NOT NULL,
      status TEXT NOT NULL,
      message TEXT,
      duration_ms INTEGER,
      started_at TEXT NOT NULL,
      finished_at TEXT
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Migrate legacy Sunday-only default schedule to daily schedule
  db.exec(
    "UPDATE app_settings SET value = '30 9 * * *' WHERE key = 'sunday_cron' AND value = '30 9 * * 0';",
  );

  return db;
}
