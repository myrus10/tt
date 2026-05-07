require('dotenv').config();
const mysql = require("mysql2");


const DB_HOST = process.env.DB_HOST || "localhost";
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "beastmode#08";

const DB_NAME = process.env.DB_NAME || "timetable_db";

const db = mysql.createPool({
  host: DB_HOST,
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME
});

async function addColumnIfMissing(table, column, definition) {
  const [rows] = await db.promise().query(
    `
      SELECT COLUMN_NAME
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?
    `,
    [DB_NAME, table, column]
  );

  if (!rows.length) {
    await db.promise().query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function initDatabase() {
  const adminConnection = await mysql.createConnection({
    host: DB_HOST,
    user: DB_USER,
    password: DB_PASSWORD
  }).promise();

  await adminConnection.query(`CREATE DATABASE IF NOT EXISTS ${DB_NAME}`);
  await adminConnection.end();

  await db.promise().query(`
    CREATE TABLE IF NOT EXISTS subjects (
      id INT AUTO_INCREMENT PRIMARY KEY,
      year INT NOT NULL,
      semester INT NOT NULL,
      subject VARCHAR(255) NOT NULL,
      hours_per_week INT NOT NULL,
      type VARCHAR(50) NOT NULL,
      faculty VARCHAR(255) NULL,
      is_major_minor TINYINT(1) NOT NULL DEFAULT 0,
      closes_day TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_subjects_year_semester (year, semester)
    )
  `);

  await addColumnIfMissing("subjects", "year", "INT NOT NULL DEFAULT 1");
  await addColumnIfMissing("subjects", "semester", "INT NOT NULL DEFAULT 1");
  await addColumnIfMissing("subjects", "subject", "VARCHAR(255) NOT NULL DEFAULT ''");
  await addColumnIfMissing("subjects", "hours_per_week", "INT NOT NULL DEFAULT 1");
  await addColumnIfMissing("subjects", "type", "VARCHAR(50) NOT NULL DEFAULT 'THEORY'");
  await addColumnIfMissing("subjects", "faculty", "VARCHAR(255) NULL");
  await addColumnIfMissing("subjects", "is_major_minor", "TINYINT(1) NOT NULL DEFAULT 0");
  await addColumnIfMissing("subjects", "closes_day", "TINYINT(1) NOT NULL DEFAULT 0");
  await addColumnIfMissing("subjects", "allowed_days", "VARCHAR(50) NULL");

  await db.promise().query(`
    CREATE TABLE IF NOT EXISTS timetable_slots (
      id INT AUTO_INCREMENT PRIMARY KEY,
      year INT NOT NULL,
      semester INT NOT NULL,
      day VARCHAR(10) NOT NULL,
      time VARCHAR(20) NOT NULL,
      subject VARCHAR(255) NOT NULL,
      faculty VARCHAR(255) NULL,
      room VARCHAR(100) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_timetable_year_semester (year, semester),
      UNIQUE KEY uniq_timetable_slot (year, semester, day, time)
    )
  `);

  await db.promise().query(`
    CREATE TABLE IF NOT EXISTS branches (
      branch_id INT AUTO_INCREMENT PRIMARY KEY,
      branch_code VARCHAR(20) NOT NULL UNIQUE,
      branch_name VARCHAR(100) NOT NULL
    )
  `);

  await db.promise().query(`
    INSERT IGNORE INTO branches (branch_code, branch_name) VALUES
      ('CIVIL', 'Civil Engineering'),
      ('ECS', 'Electronics and Computer Science'),
      ('CSE', 'Computer Science Engineering'),
      ('IT', 'Information Technology')
  `);

  console.log("MySQL database ready");
}

db.initDatabase = initDatabase;

module.exports = db;
