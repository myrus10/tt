const fs = require("fs");
const path = require("path");
const mysql = require("../tt backend/node_modules/mysql2/promise");

const DB_HOST = process.env.DB_HOST || "localhost";
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "12345";

function splitSqlStatements(sql) {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

async function main() {
  const schemaPath = path.join(__dirname, "schema.sql");
  const schema = fs.readFileSync(schemaPath, "utf8");
  const connection = await mysql.createConnection({
    host: DB_HOST,
    user: DB_USER,
    password: DB_PASSWORD,
    multipleStatements: false
  });

  try {
    for (const statement of splitSqlStatements(schema)) {
      await connection.query(statement);
    }

    console.log("Database setup complete: timetable_db");
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error("Database setup failed:");
  console.error(error.message);
  process.exit(1);
});
