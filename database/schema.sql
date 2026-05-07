CREATE DATABASE IF NOT EXISTS timetable_db;
USE timetable_db;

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
  allowed_days VARCHAR(50) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_subjects_year_semester (year, semester)
);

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
);

CREATE TABLE IF NOT EXISTS branches (
  branch_id INT AUTO_INCREMENT PRIMARY KEY,
  branch_code VARCHAR(20) NOT NULL UNIQUE,
  branch_name VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS courses (
  course_id INT AUTO_INCREMENT PRIMARY KEY,
  course_name VARCHAR(255) NOT NULL,
  semester INT NOT NULL,
  branch_id INT NOT NULL,
  theory_hours INT NOT NULL DEFAULT 0,
  practical_hours INT NOT NULL DEFAULT 0,
  tutorial_hours INT NOT NULL DEFAULT 0,
  FOREIGN KEY (branch_id) REFERENCES branches(branch_id)
);

CREATE TABLE IF NOT EXISTS faculty (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NULL,
  department VARCHAR(100) NULL
);

CREATE TABLE IF NOT EXISTS faculty_subjects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  faculty_id INT NOT NULL,
  subject_name VARCHAR(255) NOT NULL,
  FOREIGN KEY (faculty_id) REFERENCES faculty(id),
  UNIQUE KEY uniq_faculty_subject (faculty_id, subject_name)
);

CREATE TABLE IF NOT EXISTS faculty_slots (
  id INT AUTO_INCREMENT PRIMARY KEY,
  faculty_id INT NOT NULL,
  year INT NOT NULL,
  semester INT NOT NULL,
  day VARCHAR(10) NOT NULL,
  time VARCHAR(20) NOT NULL,
  FOREIGN KEY (faculty_id) REFERENCES faculty(id),
  UNIQUE KEY uniq_faculty_time (faculty_id, day, time)
);

INSERT IGNORE INTO branches (branch_code, branch_name) VALUES
  ('CIVIL', 'Civil Engineering'),
  ('ECS', 'Electronics and Computer Science'),
  ('CSE', 'Computer Science Engineering'),
  ('IT', 'Information Technology');
