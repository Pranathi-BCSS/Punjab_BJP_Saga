#!/usr/bin/env node
/**
 * backup_db_export.js — READ-ONLY full export of the configured database.
 *
 * Writes every collection (documents as canonical Extended JSON, one per line,
 * so ObjectIds, Dates and Decimals round-trip exactly) plus each collection's
 * index definitions to:
 *
 *     <repo>/_backups/db_<DB_NAME>_<timestamp>/<collection>.jsonl
 *     <repo>/_backups/db_<DB_NAME>_<timestamp>/<collection>.indexes.json
 *     <repo>/_backups/db_<DB_NAME>_<timestamp>/manifest.json   (counts + checksums)
 *
 * Nothing is written to the database. Use it before any migration:
 *
 *     node scripts/backup_db_export.js
 *     node scripts/backup_db_export.js --out "D:/backups"     (other folder)
 *
 * Restore one collection (inserts into an EMPTY collection; never overwrites):
 *
 *     node scripts/backup_db_export.js --restore <dir> --collection <name>
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');
const mongoose = require('mongoose');
const { EJSON } = require('bson');

const argv = process.argv.slice(2);
const arg = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };

async function connect() {
    const dbName = process.env.DB_NAME ? String(process.env.DB_NAME).trim() : undefined;
    await mongoose.connect(process.env.MONGODB_URI, dbName ? { dbName } : undefined);
    return mongoose.connection.db;
}

async function exportAll() {
    const db = await connect();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const base = arg('--out') || path.resolve(__dirname, '../../_backups');
    const dir = path.join(base, `db_${db.databaseName}_${stamp}`);
    fs.mkdirSync(dir, { recursive: true });
    console.log(`Exporting database "${db.databaseName}" → ${dir}`);

    const manifest = { database: db.databaseName, started_at: new Date().toISOString(), collections: {} };
    const collections = (await db.listCollections({}, { nameOnly: true }).toArray())
        .map((c) => c.name).filter((n) => !n.startsWith('system.')).sort();

    for (const name of collections) {
        const col = db.collection(name);
        const file = path.join(dir, `${name}.jsonl`);
        const out = fs.createWriteStream(file, { encoding: 'utf8' });
        const hash = crypto.createHash('sha256');
        let n = 0;
        for await (const doc of col.find({}, { batchSize: 1000 })) {
            const line = `${EJSON.stringify(doc, { relaxed: false })}\n`;
            hash.update(line);
            if (!out.write(line)) await new Promise((r) => out.once('drain', r));
            n += 1;
        }
        await new Promise((r) => out.end(r));
        const indexes = await col.indexes().catch(() => []);
        fs.writeFileSync(path.join(dir, `${name}.indexes.json`), JSON.stringify(indexes, null, 2));
        const expected = await col.estimatedDocumentCount();
        manifest.collections[name] = { exported: n, estimated_count_at_end: expected, sha256: hash.digest('hex') };
        console.log(`  ${name.padEnd(36)} ${String(n).padStart(9)} docs`);
    }
    manifest.finished_at = new Date().toISOString();
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
    const total = Object.values(manifest.collections).reduce((s, c) => s + c.exported, 0);
    console.log(`Done: ${collections.length} collections, ${total} documents.`);
}

async function restoreOne() {
    const dir = arg('--restore');
    const name = arg('--collection');
    if (!dir || !name) throw new Error('--restore <dir> --collection <name> required');
    const db = await connect();
    const col = db.collection(name);
    if ((await col.estimatedDocumentCount()) > 0) {
        throw new Error(`Collection "${name}" is not empty; refusing to restore over existing data.`);
    }
    const rl = readline.createInterface({ input: fs.createReadStream(path.join(dir, `${name}.jsonl`), 'utf8') });
    let batch = []; let n = 0;
    for await (const line of rl) {
        if (!line.trim()) continue;
        batch.push(EJSON.parse(line, { relaxed: false }));
        if (batch.length === 1000) { await col.insertMany(batch, { ordered: false }); n += batch.length; batch = []; }
    }
    if (batch.length) { await col.insertMany(batch, { ordered: false }); n += batch.length; }
    console.log(`Restored ${n} documents into "${name}".`);
}

(argv.includes('--restore') ? restoreOne() : exportAll())
    .then(() => mongoose.disconnect())
    .catch(async (e) => { console.error('FAILED:', e.message); await mongoose.disconnect().catch(() => {}); process.exit(1); });
