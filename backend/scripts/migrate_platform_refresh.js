#!/usr/bin/env node
/**
 * migrate_platform_refresh.js — one-time data migration for the platform refresh.
 * ─────────────────────────────────────────────────────────────────────
 * Brings an existing Punjab database up to the schema the upgraded code reads,
 * WITHOUT deleting or rewriting any existing value. Every step is additive and
 * idempotent; re-running reports zero changes.
 *
 *   1. Requires a fresh full backup (scripts/backup_db_export.js) — refuses to
 *      apply otherwise. Pass --backup-dir to name one explicitly.
 *   2. backfill_vertical_cg.js  — stamps `vertical: 'cg'` (the Punjab host
 *      client) on every row that has none. MUST run before the new app starts:
 *      the read filter is { vertical: { $in: ['cg'] } } and an unstamped row is
 *      invisible to every page.
 *   3. backfill_vertical_cg.js --verify — fails the migration if any row is left.
 *   4. add_vertical_indexes.js  — compound {vertical, date} indexes (background,
 *      non-unique: never rejects or blocks existing rows).
 *
 * Not done here (no-ops on Punjab data, or need operator input):
 *   • migrate_neutral_sentiment / migrate-stance-vocabulary — Punjab rows already
 *     use 'neutral' and carry no legacy stance fields.
 *   • seed:constituencies / seed:policies / seed:sources / seed:tracking /
 *     seed:accounts — content seeds; run them (each has --dry-run) after review.
 *   • rag:indexes — Atlas vector indexes, optional.
 *
 *   node scripts/migrate_platform_refresh.js --dry-run     show what would change
 *   node scripts/migrate_platform_refresh.js               apply (needs a backup < 24 h old)
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const argv = process.argv.slice(2);
const DRY = argv.includes('--dry-run');
const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const MAX_BACKUP_AGE_H = 24;

const run = (script, args = []) => {
    console.log(`\n━━ node ${script} ${args.join(' ')}`);
    const r = spawnSync(process.execPath, [path.join(__dirname, script), ...args], { stdio: 'inherit', cwd: path.resolve(__dirname, '..') });
    if (r.status !== 0) {
        console.error(`\n✖ ${script} exited with ${r.status}. Stopping; nothing after this step ran.`);
        process.exit(r.status || 1);
    }
};

const findBackup = () => {
    const explicit = arg('--backup-dir');
    const dbName = String(process.env.DB_NAME || '').trim();
    const candidates = explicit ? [explicit] : (() => {
        const base = path.resolve(__dirname, '../../_backups');
        if (!fs.existsSync(base)) return [];
        return fs.readdirSync(base).filter((d) => d.startsWith('db_')).map((d) => path.join(base, d));
    })();
    const valid = candidates
        .map((dir) => { try { return { dir, m: JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')) }; } catch { return null; } })
        .filter((x) => x && x.m.finished_at && (!dbName || x.m.database === dbName))
        .sort((a, b) => new Date(b.m.finished_at) - new Date(a.m.finished_at));
    return valid[0] || null;
};

(() => {
    console.log(`Platform-refresh migration — database "${process.env.DB_NAME || '(from URI)'}"${DRY ? '   (DRY-RUN)' : ''}`);

    if (!DRY) {
        const b = findBackup();
        const ageH = b ? (Date.now() - new Date(b.m.finished_at).getTime()) / 36e5 : Infinity;
        if (!b || ageH > MAX_BACKUP_AGE_H) {
            console.error(`✖ No complete backup of this database newer than ${MAX_BACKUP_AGE_H} h was found.`
                + '\n  Run: node scripts/backup_db_export.js   (or pass --backup-dir <dir>)');
            process.exit(2);
        }
        const docs = Object.values(b.m.collections).reduce((s, c) => s + c.exported, 0);
        console.log(`✔ Backup: ${b.dir}\n  ${Object.keys(b.m.collections).length} collections, ${docs} documents, finished ${b.m.finished_at} (${ageH.toFixed(1)} h ago)`);
    }

    run('backfill_vertical_cg.js', DRY ? ['--dry-run'] : []);
    if (!DRY) run('backfill_vertical_cg.js', ['--verify']);
    run('add_vertical_indexes.js', DRY ? ['--dry-run'] : []);

    console.log(`\n✔ ${DRY ? 'Dry run complete — nothing was written.' : 'Migration complete.'}`);
})();
