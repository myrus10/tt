const mysql = require("./tt backend/node_modules/mysql2/promise");

async function checkDb() {
  try {
    const connection = await mysql.createConnection({
      host: "localhost",
      user: "root",
      password: "12345",
      database: "timetable_db"
    });
    const [rows] = await connection.query("SHOW TABLES");
    console.log("Tables in timetable_db:");
    console.log(rows);
    await connection.end();
  } catch (err) {
    console.error("Error connecting to database:", err.message);
  }
}

checkDb();
