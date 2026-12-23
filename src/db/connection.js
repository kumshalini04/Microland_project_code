const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const dataDirectory = path.resolve(__dirname, '../../data');
if (!process.env.FESTFLOW_DB) fs.mkdirSync(dataDirectory, { recursive: true });

const db = new DatabaseSync(process.env.FESTFLOW_DB || path.join(dataDirectory, 'festflow.db'));
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');

// Seed and registration callbacks use synchronous SQLite statements only.
db.transaction = (work) => (...args) => {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work(...args);
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction !== false) db.exec('ROLLBACK');
    throw error;
  }
};

module.exports = db;
