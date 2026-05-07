const express = require("express");
const cors = require("cors");
const db = require("./config/db");

const app = express();

app.use(cors());
app.use(express.json());

const academicRoutes = require("./routes/academicRoutes");
app.use("/api", academicRoutes);

const PORT = process.env.PORT || 5001;

db.initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Database startup failed:");
    console.error(error.message);
    process.exit(1);
  });
