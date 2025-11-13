// Read environment variables and coerce/normalize where appropriate
const dbPortRaw = process.env.dbPort;
const dbPort = dbPortRaw ? Number(dbPortRaw) : undefined;
const dbHost = process.env.dbHost;
const dbName = process.env.dbName;
const dbUser = process.env.dbUser;
// trim any accidental whitespace around the password
const dbPassword = (process.env.dbPassword || '').toString().trim();




module.exports = {
  db: {
    client: "mysql2",
    connection: {
      host: dbHost,
      // only include port if defined and a valid number
      ...(dbPort ? { port: dbPort } : {}),
      user: dbUser,
      password: dbPassword,
      database: dbName,
    },
    debug: false,
    migrations: {
      tableName: "knex_migrations",
      directory: "./src/migrations",
    },
  },
};
