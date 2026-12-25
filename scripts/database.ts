import mobile from '../src/data/mobile-results.json' with { type: 'json' }
import { profiles, protocol, measuredCount } from '../src/data/depth.ts'
import gpuGroups from '../src/data/gpu-groups.json' with { type: 'json' }
// Offline, deterministic SQLite export. Only checked-in public inputs can reach this script.
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs'
import assert from 'node:assert/strict'
import { parts, systemsVersion } from '../src/data/systems.ts'
import { modelIndex, modelSnapshot } from '../src/data/models.ts'
import { models } from '../src/engine/index.ts'
import { archive, external, sources } from '../src/data/records.ts'
import { entries } from '../src/data/index.ts'

mkdirSync('build', { recursive: true })
const temp = mkdtempSync('build/snapshot-')
try {
  const file = temp + '/SiliconFit.sqlite'
  const db = new DatabaseSync(file)
  try {
    db.exec(`
 PRAGMA user_version=3;
 PRAGMA foreign_keys=ON;
 BEGIN;
 CREATE TABLE provenance(collection TEXT PRIMARY KEY, metadata TEXT NOT NULL CHECK(json_valid(metadata))) STRICT;
 CREATE TABLE hardware(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, vendor TEXT, name TEXT NOT NULL, year INTEGER, segment TEXT,
 cpu TEXT, gpu TEXT, os TEXT, cores INTEGER, threads INTEGER, ram_gib REAL, vram_gib REAL, bandwidth_gbs REAL,
 tflops REAL, memory_type TEXT, architecture TEXT, socket TEXT, upstream_checked INTEGER, source TEXT NOT NULL UNIQUE) STRICT;
 CREATE INDEX hardware_kind ON hardware(kind,vendor,name COLLATE NOCASE);
 CREATE INDEX hardware_name ON hardware(name COLLATE NOCASE);
 CREATE TABLE models(id INTEGER PRIMARY KEY, registry TEXT, name TEXT, updated TEXT, revision TEXT,
 params REAL, licenses TEXT, gated INTEGER, capabilities TEXT, source TEXT NOT NULL UNIQUE, UNIQUE(registry,name)) STRICT;
 CREATE INDEX models_name ON models(name COLLATE NOCASE);
 CREATE TABLE variants(tag TEXT PRIMARY KEY, model_id INTEGER NOT NULL REFERENCES models(id), size_label TEXT,
 context_label TEXT, input TEXT, digest_prefix TEXT) STRICT;
 CREATE INDEX variants_parent ON variants(model_id);
 CREATE TABLE predictions(tag TEXT PRIMARY KEY REFERENCES variants(tag), digest TEXT NOT NULL, quant TEXT, weights_bytes INTEGER,
 context INTEGER, geometry TEXT NOT NULL CHECK(json_valid(geometry))) STRICT;
 CREATE TABLE phone_runs(id INTEGER PRIMARY KEY, source TEXT NOT NULL, protocol TEXT NOT NULL, device TEXT NOT NULL,
 os TEXT NOT NULL, requested_backend TEXT, model TEXT NOT NULL, quant TEXT, decode_tps REAL NOT NULL CHECK(decode_tps>0),
 details TEXT NOT NULL CHECK(json_valid(details))) STRICT;
 CREATE INDEX phone_device ON phone_runs(device,model,protocol);
 CREATE TABLE cuda_profiles(id INTEGER PRIMARY KEY, gpu TEXT NOT NULL, gpu_count INTEGER NOT NULL CHECK(gpu_count>0),
 cpu TEXT NOT NULL, ram_gib INTEGER NOT NULL, model TEXT NOT NULL, quant TEXT NOT NULL, cpu_experts INTEGER NOT NULL,
 details TEXT NOT NULL CHECK(json_valid(details))) STRICT;
 CREATE INDEX cuda_workload ON cuda_profiles(model,quant,gpu,gpu_count);
 CREATE TABLE cuda_depths(profile_id INTEGER NOT NULL REFERENCES cuda_profiles(id),depth INTEGER NOT NULL CHECK(depth>=0),
 prompt_tps REAL NOT NULL CHECK(prompt_tps>0),decode_tps REAL NOT NULL CHECK(decode_tps>0),
 prompt_sd REAL NOT NULL CHECK(prompt_sd>=0),decode_sd REAL NOT NULL CHECK(decode_sd>=0),PRIMARY KEY(profile_id,depth)) STRICT;
 CREATE TABLE gpu_summaries(gpu TEXT, backend TEXT, flash TEXT, thread INTEGER, first_month TEXT, last_month TEXT,
 reports INTEGER, contributors INTEGER CHECK(contributors>=2), median_tps REAL, mad_tps REAL,
 PRIMARY KEY (gpu,backend,flash,thread)) STRICT;
 CREATE TABLE measurements(id INTEGER PRIMARY KEY, collection TEXT NOT NULL REFERENCES provenance(collection), protocol TEXT,
 date TEXT, os TEXT, cpu TEXT, gpu TEXT, ram REAL, vram REAL, unit TEXT, backend TEXT, model TEXT, quant TEXT, context INTEGER,
 tokens_per_second REAL NOT NULL CHECK(tokens_per_second>0), details TEXT NOT NULL CHECK(json_valid(details))) STRICT;
 CREATE INDEX measurements_workload ON measurements(collection,protocol,model,quant,backend);
 `)
    const provenance = db.prepare('INSERT INTO provenance VALUES(?,?)')
    const info = {
      phone_runs: mobile.sources,
      cuda_profiles: protocol,
      hardware: {
        version: systemsVersion,
        credit: 'Data from TechAPI, filtered and normalized',
        source: 'https://github.com/GetTechAPI/TechAPI',
        license: 'CC BY-SA 4.0',
        terms: 'https://creativecommons.org/licenses/by-sa/4.0/',
      },
      models: modelSnapshot,
      siliconfit: sources,
      external,
      gpu_summaries: gpuGroups.metadata,
      community: { source: 'https://github.com/DissidentAI/SiliconFit/blob/main/data/README.md' },
    }
    for (const [name, data] of Object.entries(info)) provenance.run(name, JSON.stringify(data))
    const insert = db.prepare('INSERT INTO hardware VALUES(NULL,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    for (const p of parts)
      insert.run(
        ...[
          p.kind,
          p.vendor,
          p.name,
          p.year,
          p.segment,
          p.cpu,
          p.gpu,
          p.os,
          p.cores,
          p.threads,
          p.ram,
          p.vram,
          p.bandwidth,
          p.tflops,
          p.memoryType,
          p.architecture,
          p.socket,
          Number(!!p.verified),
          p.source,
        ].map((v) => v ?? null),
      )
    const add = db.prepare('INSERT INTO models VALUES(NULL,?,?,?,?,?,?,?,?,?)')
    const variant = db.prepare('INSERT INTO variants VALUES(?,?,?,?,?,?)')
    for (const m of modelIndex) {
      const { lastInsertRowid: id } = add.run(
        m.registry,
        m.name,
        m.updated ?? null,
        m.revision ?? null,
        m.params ?? null,
        m.licenses ? JSON.stringify(m.licenses) : null,
        m.gated === undefined ? null : Number(m.gated),
        JSON.stringify(m.capabilities),
        m.source,
      )
      for (const v of m.variants)
        variant.run(
          m.name + ':' + v.tag,
          id,
          v.size,
          v.context ?? null,
          v.input ?? null,
          v.digestPrefix,
        )
    }
    const pin = db.prepare('INSERT INTO predictions VALUES(?,?,?,?,?,?)')
    for (const m of models)
      pin.run(m.id, m.digest, m.quant, m.weightBytes, m.context, JSON.stringify(m))
    const measurement = db.prepare(
      'INSERT INTO measurements VALUES(NULL,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    )
    for (const group of ['siliconfit', 'external'] as const) {
      for (const r of archive(group))
        measurement.run(
          group,
          r.protocol,
          r.date,
          r.os,
          r.cpu,
          r.gpu,
          r.ram,
          r.vram,
          r.unit,
          r.backend,
          r.model,
          r.quant,
          r.context,
          r.tps,
          JSON.stringify(r),
        )
    }
    for (const r of entries)
      measurement.run(
        'community',
        r.protocol,
        r.date,
        r.os,
        r.cpu,
        r.gpu,
        r.ramGB,
        r.vramGB,
        'GiB',
        r.backend,
        r.model,
        r.quant,
        r.context,
        r.tps,
        JSON.stringify(r),
      )
    const phone = db.prepare('INSERT INTO phone_runs VALUES(NULL,?,?,?,?,?,?,?,?,?)')
    for (const r of mobile.rows)
      phone.run(
        r.source,
        r.protocol,
        r.device,
        r.os,
        r.backend,
        r.model,
        r.quant,
        r.tps,
        JSON.stringify(r),
      )
    const profile = db.prepare('INSERT INTO cuda_profiles VALUES(NULL,?,?,?,?,?,?,?,?)')
    const depth = db.prepare('INSERT INTO cuda_depths VALUES(?,?,?,?,?,?)')
    for (const { points, ...r } of profiles) {
      const { lastInsertRowid } = profile.run(
        r.gpu,
        r.count,
        r.cpu,
        r.ram,
        r.model,
        r.quant,
        r.cpuExperts,
        JSON.stringify(r),
      )
      for (const p of points) depth.run(lastInsertRowid, p.depth, p.promptTps, p.tps, p.promptSD, p.sd)
    }
    const summary = db.prepare('INSERT INTO gpu_summaries VALUES(?,?,?,?,?,?,?,?,?,?)')
    for (const g of gpuGroups.rows)
      summary.run(
        g.gpu,
        g.backend,
        g.flash,
        g.thread,
        g.first,
        g.last,
        g.reports,
        g.contributors,
        g.tps,
        g.mad,
      )
    db.exec('COMMIT')
    assert.equal(db.prepare('PRAGMA integrity_check').get()?.integrity_check, 'ok')
    assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0)
    assert.equal(
      db
        .prepare(
          'SELECT count(*) AS n FROM predictions JOIN variants USING(tag) WHERE substr(digest,1,12)=digest_prefix',
        )
        .get()?.n,
      models.length,
    )
    for (const [table, n] of Object.entries({
      phone_runs: mobile.rows.length,
      cuda_profiles: profiles.length,
      cuda_depths: measuredCount,
      hardware: parts.length,
      models: modelIndex.length,
      variants: modelSnapshot.ollama.includedTags,
      predictions: models.length,
      gpu_summaries: gpuGroups.rows.length,
      measurements: archive('siliconfit').length + archive('external').length + entries.length,
    })) {
      assert.equal(db.prepare('SELECT count(*) AS n FROM ' + table).get()?.n, n)
      console.log(table, n)
    }
  } finally {
    db.close()
  }
  renameSync(file, 'build/SiliconFit.sqlite')
} finally {
  rmSync(temp, { recursive: true })
}
