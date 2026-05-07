# Timetable Database Setup

This project expects a local MySQL database named `timetable_db`.

The backend currently connects with these values in `tt backend/config/db.js`:

```txt
host: localhost
user: root
password: 12345
database: timetable_db
```

## Import Schema

From a terminal where MySQL is available:

```powershell
mysql -u root -p < database/schema.sql
```

When it asks for the password, enter:

```txt
12345
```

If you use MySQL Workbench, open `schema.sql`, select all, and execute it.

If the MySQL command is not available but your MySQL server is running, use the
Node setup script:

```powershell
node database/setup-mysql.js
```

## Excel Upload Columns

The app accepts either simple subject rows:

```txt
year, semester, subject, hours, type, faculty
```

or course-load rows:

```txt
semester, course, theory, practical, tutorial, faculty
```

Use `civil-subject-upload.xlsx` from this folder for the Civil department path.
