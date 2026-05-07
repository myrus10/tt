const db = require("../config/db");
const XLSX = require("xlsx");
const { generateEmptySlots, generateTimetable } = require("../services/slotEngine");

function romanToNumber(roman) {
  if (!roman || /^\d+$/.test(roman)) return roman;
  const map = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 };
  const val = map[String(roman).toUpperCase().trim()];
  return val !== undefined ? val : null;
}

function inferYearFromSemester(semester) {
  const numericSemester = romanToNumber(semester) || Number(semester);
  if (!numericSemester) return null;
  return Math.ceil(numericSemester / 2);
}

function normalizeUploadRows(rows) {
  const values = [];

  for (const row of rows) {
    const rawSemester = row.semester;
    const semester = Number(romanToNumber(rawSemester) || rawSemester);
    const year = Number(row.year) || inferYearFromSemester(rawSemester);
    const faculty = row.faculty || null;
    const allowedDaysRaw = row.allowed_days || row.allowedDays || row.days || null;
    const allowedDays = allowedDaysRaw ? String(allowedDaysRaw).replace(/THUR/g, "THU").replace(/THURS/g, "THU").toUpperCase() : null;

    if (row.subject && row.hours && row.type) {
      values.push([
        year,
        semester,
        row.subject,
        Number(row.hours),
        row.type,
        faculty,
        allowedDays
      ]);
      continue;
    }

    if (!row.course) continue;

    const derivedEntries = [
      { subject: row.course, hours: Number(row.theory), type: "THEORY" },
      { subject: `${row.course} Lab`, hours: Number(row.practical), type: "LAB" },
      { subject: `${row.course} Tutorial`, hours: Number(row.tutorial), type: "TUTORIAL" }
    ];

    for (const entry of derivedEntries) {
      if (!entry.hours) continue;

      values.push([
        year,
        semester,
        entry.subject,
        entry.hours,
        entry.type,
        faculty,
        allowedDays
      ]);
    }
  }

  return values.filter(([year, semester, subject, hours]) => {
    return year && semester && subject && Number.isFinite(hours) && hours > 0;
  });
}

const uploadSubjectsController = (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet);

    if (!rows.length) {
      return res.status(400).json({ message: "Excel file empty" });
    }

    const values = normalizeUploadRows(rows);

    if (!values.length) {
      return res.status(400).json({
        message: "Excel columns did not match the expected format"
      });
    }

    const year = values[0][0];
    const semester = values[0][1];
    const sql = `
      INSERT INTO subjects
      (year, semester, subject, hours_per_week, type, faculty, allowed_days)
      VALUES ?
    `;

    db.query("DELETE FROM subjects WHERE year = ? AND semester = ?", [year, semester], (deleteError) => {
      if (deleteError) {
        console.error("DELETE ERROR:", deleteError);
        return res.status(500).json({
          message: deleteError.sqlMessage || deleteError.message || "Failed to replace old subjects"
        });
      }

      db.query(sql, [values], (insertError, result) => {
        if (insertError) {
          console.error("INSERT ERROR:", insertError);
          return res.status(500).json({
            message: insertError.sqlMessage || insertError.message || "Insert failed"
          });
        }

        res.json({
          success: true,
          uploaded: result.affectedRows
        });
      });
    });
  } catch (err) {
    console.error("UPLOAD ERROR:", err);
    res.status(500).json({ message: "Upload crashed" });
  }
};

const getSubjectsController = (req, res) => {
  const { year, semester } = req.query;

  if (!year || !semester) {
    return res.status(400).json({ message: "year & semester required" });
  }

  const sql = `
    SELECT subject, hours_per_week AS hoursPerWeek, type, faculty, allowed_days AS allowedDays
    FROM subjects
    WHERE year = ? AND semester = ?
  `;

  db.query(sql, [year, semester], (err, rows) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Fetch failed" });
    }

    res.json({ success: true, subjects: rows });
  });
};

const generateTimetableController = (req, res) => {
  const { year, semester } = req.body;

  if (!year || !semester) {
    return res.status(400).json({ message: "year & semester required" });
  }

  const subjectSql = `
    SELECT subject, hours_per_week AS hoursPerWeek, type, faculty, is_major_minor, closes_day, allowed_days
    FROM subjects
    WHERE year = ? AND semester = ?
  `;

  db.query(subjectSql, [year, semester], (err, subjects) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Subject fetch failed" });
    }

    if (!subjects.length) {
      return res.status(400).json({ message: "No subjects found" });
    }

    const timetable = generateTimetable(subjects, generateEmptySlots());

    if (!timetable) {
      return res.status(400).json({
        message: "Could not generate a timetable with the current constraints"
      });
    }

    const rowsToInsert = timetable
      .filter((slot) => slot.subject && slot.subject !== "BREAK" && slot.subject !== "LUNCH")
      .map((slot) => [year, semester, slot.day, slot.time, slot.subject, slot.faculty || null]);

    db.query("DELETE FROM timetable_slots WHERE year = ? AND semester = ?", [year, semester], (deleteError) => {
      if (deleteError) {
        console.error("DELETE ERROR:", deleteError);
        return res.status(500).json({ message: "Failed to replace old timetable" });
      }

      db.query(
        `INSERT INTO timetable_slots (year, semester, day, time, subject, faculty) VALUES ?`,
        [rowsToInsert],
        (insertError, result) => {
          if (insertError) {
            console.error("INSERT ERROR:", insertError);
            return res.status(500).json({ message: "Insert failed" });
          }

          res.json({ success: true, inserted: result.affectedRows });
        }
      );
    });
  });
};

const getTimetableController = (req, res) => {
  const { year, semester } = req.query;
  const sql = `
    SELECT day, time, subject, faculty
    FROM timetable_slots
    WHERE year = ? AND semester = ?
    ORDER BY FIELD(day,'MON','TUE','WED','THU','FRI','SAT'), time
  `;

  db.query(sql, [year, semester], (err, rows) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Fetch failed" });
    }

    res.json({ success: true, slots: rows });
  });
};

module.exports = {
  uploadSubjectsController,
  getSubjectsController,
  generateTimetableController,
  getTimetableController
};
