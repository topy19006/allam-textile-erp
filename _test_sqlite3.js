const bs = require('better-sqlite3');
const db = new bs(':memory:');
const row = db.prepare('select 42 as n').get();
require('fs').writeFileSync('_sqlite_result.txt', 'OK: ' + JSON.stringify(row));
