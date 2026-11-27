// Operator only, read-only: which Sanad schema versions a database has, and whether 010/011 are really in place.
// Prints version numbers, yes/no checks and the demo profile's fictional number only — never a name or the connection string.
//   SANAD_ADMIN_DATABASE_URL=… node scripts/sanad-migrations-status.mjs
import pg from 'pg';
const client = new pg.Client({ connectionString: process.env.SANAD_ADMIN_DATABASE_URL, connectionTimeoutMillis: 8000, statement_timeout: 15000 });
try {
  await client.connect();
  const versions = (await client.query("select version from sanad.schema_migrations order by version")).rows.map(r => r.version);
  const checks = (await client.query(`select
    to_regprocedure('sanad.bootstrap_v9(uuid,text)') is not null as m010_bootstrap,
    coalesce((select prosrc like '%''checkin'',''adherence'',''adverse''%' from pg_proc where oid=to_regprocedure('sanad.set_share(uuid,text,uuid,integer,boolean,text)')),false) as m011_daily_sharing`)).rows[0];
  // The demo profile's number is fictional by schema (+447700900xxx); nothing else from the profile is read.
  const demoPhones = (await client.query("select phone from sanad.profiles where enabled and phone ~ '^[+]447700900[0-9]{3}$' order by created_at")).rows.map(r => r.phone);
  const ok = versions.includes(10) && versions.includes(11) && checks.m010_bootstrap && checks.m011_daily_sharing;
  console.log(JSON.stringify({ versions, ...checks, demoPhones, ready: ok }));
  if (process.argv[2]) (await import('node:fs')).writeFileSync(process.argv[2], demoPhones.join(' '));
  if (!ok) process.exitCode = 1;
} catch (error) {
  console.error(`FAIL: ${error.code ?? 'UNAVAILABLE'}`);
  process.exitCode = 1;
} finally { await client.end().catch(() => {}); }
