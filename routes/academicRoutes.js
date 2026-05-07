const express = require("express");
const router = express.Router();
const upload = require("../middlewares/upload");

const {
  uploadSubjectsController,
  getSubjectsController,
  generateTimetableController,
  getTimetableController,
} = require("../controllers/academicController");

router.post(
  "/upload-subjects",
  (req, res, next) => {
    upload.single("file")(req, res, (error) => {
      if (error) {
        return res.status(400).json({ message: error.message });
      }

      next();
    });
  },
  uploadSubjectsController
);

router.get("/subjects", getSubjectsController);
router.post("/generate-timetable", generateTimetableController);
router.get("/timetable", getTimetableController);

module.exports = router;
