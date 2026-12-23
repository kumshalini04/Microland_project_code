const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const dataDirectory = path.resolve(__dirname, '../../data');
fs.mkdirSync(dataDirectory, { recursive: true });

const db = new Database(path.join(dataDirectory, 'festflow.db'));
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

module.exports = db;
