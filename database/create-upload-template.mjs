import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const workbook = Workbook.create();
const sheet = workbook.worksheets.add("Subjects");
const guide = workbook.worksheets.add("Guide");

sheet.getRange("A1:F1").values = [[
  "year",
  "semester",
  "subject",
  "hours",
  "type",
  "faculty"
]];

sheet.getRange("A2:F11").values = [
  [2, 3, "Surveying", 4, "THEORY", "Prof. Patil"],
  [2, 3, "Surveying Lab", 2, "LAB", "Prof. Patil"],
  [2, 3, "Strength of Materials", 4, "THEORY", "Prof. Deshmukh"],
  [2, 3, "Strength of Materials Lab", 2, "LAB", "Prof. Deshmukh"],
  [2, 3, "Fluid Mechanics", 3, "THEORY", "Prof. Nair"],
  [2, 3, "Building Materials and Construction", 3, "THEORY", "Prof. Joshi"],
  [2, 3, "Engineering Geology", 3, "THEORY", "Prof. Kulkarni"],
  [2, 3, "Civil Engineering Drawing", 2, "TUTORIAL", "Prof. Shah"],
  [2, 3, "Environmental Studies", 2, "THEORY", "Prof. Rao"],
  [2, 3, "Civil Mini Project", 2, "PROJECT", "Prof. Fernandes"]
];

guide.getRange("A1:B1").values = [["Allowed type", "Meaning"]];
guide.getRange("A2:B6").values = [
  ["THEORY", "Single-period theory class"],
  ["LAB", "Two continuous periods"],
  ["TUTORIAL", "Single-period tutorial"],
  ["PROJECT", "Single-period project slots"],
  ["MAJOR_MINOR", "Placed toward end of day"]
];

sheet.getRange("A1:F1").format = {
  fill: "#163A5F",
  font: { bold: true, color: "#FFFFFF" }
};
guide.getRange("A1:B1").format = {
  fill: "#8D5B2C",
  font: { bold: true, color: "#FFFFFF" }
};
sheet.getRange("A:F").format.columnWidthPx = 155;
sheet.getRange("D:D").format.columnWidthPx = 80;
guide.getRange("A:B").format.columnWidthPx = 220;
sheet.freezePanes.freezeRows(1);
guide.freezePanes.freezeRows(1);
sheet.tables.add("A1:F11", true, "SubjectsUploadTable");
guide.tables.add("A1:B6", true, "SubjectTypeGuide");

const preview = await workbook.render({
  sheetName: "Subjects",
  autoCrop: "all",
  scale: 1,
  format: "png"
});
await fs.writeFile(
  path.join(__dirname, "civil-subject-upload-preview.png"),
  new Uint8Array(await preview.arrayBuffer())
);

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(path.join(__dirname, "civil-subject-upload.xlsx"));
