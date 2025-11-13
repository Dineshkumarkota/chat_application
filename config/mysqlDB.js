const knex = require('knex');
const knexConfig = require('./config');

let dbInstance = null;
function getKnexInstance() {
  if (!dbInstance) {
    try {
      dbInstance = knex(knexConfig.db);
    } catch (err) {
      // rethrow with additional context
      throw new Error('Failed to initialize knex: ' + err.message);
    }
  }
  return dbInstance;
}

const db = getKnexInstance();

// helper to quickly verify connection (returns a Promise)
async function testConnection() {
  try {
    // perform a simple raw query that works across MySQL
    await db.raw('SELECT 1');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = Object.assign(db, { testConnection });