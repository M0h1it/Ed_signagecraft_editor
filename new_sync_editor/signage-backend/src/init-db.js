// Runs db.sql to create the database and tables.
// Usage: npm run init-db
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config();

(async () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'db.sql'), 'utf8');
  // Connect without a database selected, since db.sql creates it.
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  });
  try {
    await conn.query(sql);
    console.log('Database initialised successfully.');
  } catch (err) {
    console.error('Init failed:', err.message);
    process.exitCode = 1;
  } finally {
    await conn.end();
  }
})();
