const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT"];
const PERIODS = [
  { time: "09:00-10:00", type: "CLASS", classIndex: 0 },
  { time: "10:00-11:00", type: "CLASS", classIndex: 1 },
  { time: "11:00-11:15", type: "BREAK", classIndex: null },
  { time: "11:15-12:15", type: "CLASS", classIndex: 2 },
  { time: "12:15-13:15", type: "CLASS", classIndex: 3 },
  { time: "13:15-14:00", type: "LUNCH", classIndex: null },
  { time: "14:00-15:00", type: "CLASS", classIndex: 4 },
  { time: "15:00-16:00", type: "CLASS", classIndex: 5 },
  { time: "16:00-17:00", type: "CLASS", classIndex: 6 }
];
const LAB_START_TIMES = new Set(["11:15-12:15", "14:00-15:00"]);

function generateEmptySlots() {
  const slots = [];

  for (const day of DAYS) {
    for (const period of PERIODS) {
      if (day === "SAT") continue;

      slots.push({
        day,
        time: period.time,
        type: period.type,
        classIndex: period.classIndex,
        subject: period.type === "BREAK" ? "BREAK" : period.type === "LUNCH" ? "LUNCH" : null,
        faculty: null
      });
    }
  }

  return slots;
}

function normalizeType(type, name) {
  const typeValue = String(type || "").trim().toUpperCase();
  const nameValue = String(name || "").trim().toUpperCase();

  if (typeValue.includes("PROJECT") || nameValue.includes("PROJECT")) return "PROJECT";
  if (typeValue.includes("LAB") || typeValue.includes("PRACTICAL") || nameValue.includes("LAB")) return "LAB";
  if (typeValue.includes("TUTORIAL") || nameValue.includes("TUTORIAL")) return "TUTORIAL";
  if (typeValue.includes("MAJOR") || typeValue.includes("MINOR") || nameValue.includes("MAJOR") || nameValue.includes("MINOR")) return "MAJOR_MINOR";

  return "THEORY";
}

function normalizeSubjects(subjects) {
  return subjects
    .map((subject, index) => {
      const subjectName = subject.name || subject.subject || "";
      const type = normalizeType(subject.type, subjectName);
      const nameValue = String(subjectName).toLowerCase();
      const allowedDays = subject.allowed_days
        ? String(subject.allowed_days).toUpperCase().split(/[,;\/\s]+/).filter((d) => ["MON", "TUE", "WED", "THU", "FRI", "SAT"].includes(d))
        : null;

      return {
        key: `${subjectName}::${subject.faculty || "NA"}::${index}`,
        name: subjectName,
        faculty: subject.faculty || null,
        hoursPerWeek: Number(subject.hoursPerWeek) || 0,
        type,
        isLab: type === "LAB",
        isProject: type === "PROJECT",
        isMajorMinor: Boolean(subject.is_major_minor) || type === "MAJOR_MINOR" || nameValue.includes("major") || nameValue.includes("minor"),
        closesDay: Boolean(subject.closes_day) || nameValue.includes("major") || nameValue.includes("minor"),
        allowedDays: allowedDays && allowedDays.length > 0 ? allowedDays : null
      };
    })
    .filter((subject) => subject.hoursPerWeek > 0);
}

function buildClassSlotsByDay(slots) {
  return DAYS.reduce((result, day) => {
    result[day] = slots
      .filter((slot) => slot.day === day && slot.type === "CLASS")
      .sort((left, right) => left.classIndex - right.classIndex);
    return result;
  }, {});
}

function createState() {
  return {
    assignments: new Map(),
    weeklyLabSubjects: new Set(),
    facultyBookings: new Set(),
    subjectDayCounts: new Map(),
    firstSlotCounts: new Map(),
    dayState: DAYS.reduce((result, day) => {
      result[day] = {
        teachingCount: 0,
        usedClassIndices: new Set(),
        hasLab: false,
        labCountPerSlot: {},
        labEndIndex: null,
        closingSubjectKey: null,
        closingStartIndex: null
      };
      return result;
    }, {})
  };
}

function getSubjectCountForDay(state, subjectKey, day) {
  return state.subjectDayCounts.get(subjectKey)?.get(day) || 0;
}

function incrementSubjectCount(state, subjectKey, day, delta) {
  const dayCounts = state.subjectDayCounts.get(subjectKey) || new Map();
  const nextValue = (dayCounts.get(day) || 0) + delta;

  if (nextValue <= 0) {
    dayCounts.delete(day);
  } else {
    dayCounts.set(day, nextValue);
  }

  if (dayCounts.size === 0) {
    state.subjectDayCounts.delete(subjectKey);
  } else {
    state.subjectDayCounts.set(subjectKey, dayCounts);
  }
}

function countGaps(indices) {
  if (!indices.length) return 0;
  const sorted = [...indices].sort((left, right) => left - right);
  return (sorted[sorted.length - 1] - sorted[0] + 1) - sorted.length;
}

function canUseFaculty(task, affectedSlots, state) {
  if (!task.faculty) return true;

  return affectedSlots.every((slot) => {
    return !state.facultyBookings.has(`${task.faculty}__${slot.day}__${slot.time}`);
  });
}

function canPlaceLab(task, startSlot, state, classSlotsByDay) {
  const daySlots = classSlotsByDay[startSlot.day];
  const dayState = state.dayState[startSlot.day];
  const startIndex = daySlots.findIndex((slot) => slot.time === startSlot.time);

  if (!LAB_START_TIMES.has(startSlot.time)) return null;
  if (startSlot.day === "SAT") return null;
  if (task.allowedDays && !task.allowedDays.includes(startSlot.day)) return null;
  if (task.closesDay && startSlot.time !== "14:00-15:00") return null;
  if (dayState.closingSubjectKey && dayState.closingSubjectKey !== task.subjectKey) return null;
  if (state.weeklyLabSubjects.has(task.subjectKey)) return null;
  if (getSubjectCountForDay(state, task.subjectKey, startSlot.day) > 0) return null;
  if (dayState.labCountPerSlot[startSlot.time]) return null;

  const first = daySlots[startIndex];
  const second = daySlots[startIndex + 1];

  if (!first || !second) return null;
  if (second.classIndex !== first.classIndex + 1) return null;
  if (state.assignments.has(`${first.day}__${first.time}`) || state.assignments.has(`${second.day}__${second.time}`)) return null;

  const hasLaterTeaching = [...dayState.usedClassIndices].some((classIndex) => classIndex > second.classIndex);
  if (hasLaterTeaching) return null;

  const affectedSlots = [first, second];
  if (!canUseFaculty(task, affectedSlots, state)) return null;

  return affectedSlots;
}

function canPlaceSingle(task, slot, state) {
  const dayState = state.dayState[slot.day];
  if (slot.day === "SAT") return false;
  if (task.allowedDays && !task.allowedDays.includes(slot.day)) return false;
  if (state.assignments.has(`${slot.day}__${slot.time}`)) return false;
  if (task.closesDay) {
    if (slot.classIndex < 4) return false;
    if (dayState.closingSubjectKey && dayState.closingSubjectKey !== task.subjectKey) return false;

    const laterFilledWithOtherSubject = [...state.assignments.entries()].some(([key, assignment]) => {
      const [day, time] = key.split("__");
      if (day !== slot.day) return false;
      const classSlot = state.dayState[slot.day].usedClassIndices;
      const match = [...classSlot].find((classIndex) => {
        return classIndex > slot.classIndex && assignment.subject !== task.subjectName;
      });
      return match !== undefined;
    });

    if (laterFilledWithOtherSubject) return false;
  } else if (
    dayState.closingSubjectKey &&
    dayState.closingStartIndex !== null &&
    slot.classIndex >= dayState.closingStartIndex
  ) {
    return false;
  }

  return canUseFaculty(task, [slot], state);
}

function getDayCapacity(day) {
  return day === "SAT" ? 0 : 7;
}

function placeTask(task, affectedSlots, state) {
  const day = affectedSlots[0].day;
  const dayState = state.dayState[day];

  for (const slot of affectedSlots) {
    state.assignments.set(`${slot.day}__${slot.time}`, {
      subject: task.subjectName,
      faculty: task.faculty,
      type: task.type
    });
    dayState.usedClassIndices.add(slot.classIndex);

    if (task.faculty) {
      state.facultyBookings.add(`${task.faculty}__${slot.day}__${slot.time}`);
    }
  }

  dayState.teachingCount += affectedSlots.length;
  incrementSubjectCount(state, task.subjectKey, day, affectedSlots.length);

  if (!task.isLab && affectedSlots.length === 1 && affectedSlots[0].classIndex === 0) {
    state.firstSlotCounts.set(
      task.subjectKey,
      (state.firstSlotCounts.get(task.subjectKey) || 0) + 1
    );
  }

  if (task.isLab) {
    dayState.hasLab = true;
    dayState.labEndIndex = affectedSlots[affectedSlots.length - 1].classIndex;
    state.weeklyLabSubjects.add(task.subjectKey);
    const startTime = affectedSlots[0].time;
    dayState.labCountPerSlot[startTime] = (dayState.labCountPerSlot[startTime] || 0) + 1;
  }

  if (task.closesDay) {
    dayState.closingSubjectKey = task.subjectKey;
    dayState.closingStartIndex =
      dayState.closingStartIndex === null
        ? affectedSlots[0].classIndex
        : Math.min(dayState.closingStartIndex, affectedSlots[0].classIndex);
  }
}

function unplaceTask(task, affectedSlots, state) {
  const day = affectedSlots[0].day;
  const dayState = state.dayState[day];

  for (const slot of affectedSlots) {
    state.assignments.delete(`${slot.day}__${slot.time}`);
    dayState.usedClassIndices.delete(slot.classIndex);

    if (task.faculty) {
      state.facultyBookings.delete(`${task.faculty}__${slot.day}__${slot.time}`);
    }
  }

  dayState.teachingCount -= affectedSlots.length;
  incrementSubjectCount(state, task.subjectKey, day, -affectedSlots.length);

  if (!task.isLab && affectedSlots.length === 1 && affectedSlots[0].classIndex === 0) {
    const nextCount = (state.firstSlotCounts.get(task.subjectKey) || 0) - 1;
    if (nextCount <= 0) {
      state.firstSlotCounts.delete(task.subjectKey);
    } else {
      state.firstSlotCounts.set(task.subjectKey, nextCount);
    }
  }

  if (task.isLab) {
    const startTime = affectedSlots[0].time;
    dayState.labCountPerSlot[startTime] = (dayState.labCountPerSlot[startTime] || 1) - 1;
    if (dayState.labCountPerSlot[startTime] <= 0) {
      delete dayState.labCountPerSlot[startTime];
    }
    if (Object.keys(dayState.labCountPerSlot).length === 0) {
      dayState.hasLab = false;
      dayState.labEndIndex = null;
    }
    state.weeklyLabSubjects.delete(task.subjectKey);
  }

  if (task.closesDay) {
    const remainingClosingAssignments = [...state.assignments.entries()]
      .filter(([key, assignment]) => {
        const [assignedDay] = key.split("__");
        return assignedDay === day && assignment.subject === task.subjectName;
      })
      .map(([key]) => {
        const [, time] = key.split("__");
        return PERIODS.find((period) => period.time === time)?.classIndex;
      })
      .filter((classIndex) => classIndex !== undefined && classIndex !== null);

    if (!remainingClosingAssignments.length) {
      dayState.closingSubjectKey = null;
      dayState.closingStartIndex = null;
    } else {
      dayState.closingStartIndex = Math.min(...remainingClosingAssignments);
    }
  }
}

function getLabScore(task, day, affectedSlots, state) {
  const dayState = state.dayState[day];
  const loadRatio = dayState.teachingCount / getDayCapacity(day);
  let score = 0;

  score += affectedSlots[0].time === "14:00-15:00" ? 18 : 12;
  score += dayState.teachingCount > 0 ? 6 : 0;
  score += task.isMajorMinor || task.closesDay ? 14 : 0;
  score -= affectedSlots[0].classIndex >= 4 && dayState.teachingCount === 0 ? 8 : 0;
  score -= loadRatio * 20;

  return score;
}

function placeLabs(tasks, state, classSlotsByDay, taskIndex = 0) {
  if (taskIndex >= tasks.length) return true;

  const task = tasks[taskIndex];
  const candidates = [];

  for (const day of DAYS) {
    for (const slot of classSlotsByDay[day]) {
      const affectedSlots = canPlaceLab(task, slot, state, classSlotsByDay);
      if (!affectedSlots) continue;
      candidates.push({
        affectedSlots,
        score: getLabScore(task, day, affectedSlots, state)
      });
    }
  }

  candidates.sort((left, right) => right.score - left.score);

  for (const candidate of candidates) {
    placeTask(task, candidate.affectedSlots, state);
    if (placeLabs(tasks, state, classSlotsByDay, taskIndex + 1)) {
      return true;
    }
    unplaceTask(task, candidate.affectedSlots, state);
  }

  return false;
}

function getSingleScore(task, slot, state) {
  const dayState = state.dayState[slot.day];
  const currentIndices = [...dayState.usedClassIndices];
  const nextIndices = [...currentIndices, slot.classIndex];
  const sameSubjectCount = getSubjectCountForDay(state, task.subjectKey, slot.day);
  const touchesExistingClass = currentIndices.includes(slot.classIndex - 1) || currentIndices.includes(slot.classIndex + 1);
  const loadRatio = dayState.teachingCount / getDayCapacity(slot.day);
  const firstSlotCount = state.firstSlotCounts.get(task.subjectKey) || 0;
  const nameValue = String(task.subjectName || "").toUpperCase();
  const isMorningStart = nameValue.includes("MOOC") || nameValue.includes("NPTEL");
  let score = 0;

  score -= countGaps(nextIndices) * 12;
  score -= slot.classIndex * (task.isMajorMinor || task.closesDay ? -6 : 3);
  score += currentIndices.length > 0 && touchesExistingClass ? 8 : 0;
  score += currentIndices.length === 0 && slot.classIndex <= 1 ? 5 : 0;
  score -= currentIndices.length === 0 && slot.classIndex >= 4 ? 8 : 0;
  score += sameSubjectCount === 0 ? 3 : -5;
  score -= loadRatio * 18;
  score -= dayState.teachingCount * 0.5;
  score += task.closesDay ? slot.classIndex * 10 : 0;
  score -= slot.classIndex === 0 ? firstSlotCount * 14 : 0;
  score += isMorningStart && slot.classIndex === 0 ? 500 : 0;
  score -= isMorningStart && slot.classIndex > 0 ? 500 : 0;

  return score;
}

function getProjectScore(task, slot, state) {
  const dayState = state.dayState[slot.day];
  const currentIndices = [...dayState.usedClassIndices];
  const nextIndices = [...currentIndices, slot.classIndex];
  const touchesExistingClass = currentIndices.includes(slot.classIndex - 1) || currentIndices.includes(slot.classIndex + 1);
  const loadRatio = dayState.teachingCount / getDayCapacity(slot.day);
  let score = 0;

  score -= countGaps(nextIndices) * 10;
  score += slot.classIndex * 8;
  score += currentIndices.length > 0 && touchesExistingClass ? 10 : 0;
  score += dayState.teachingCount > 0 ? 4 : -12;
  score -= loadRatio * 12;

  return score;
}

function fillSingles(tasks, state, classSlotsByDay) {
  const orderedTasks = [...tasks].sort((left, right) => {
    const leftName = String(left.subjectName || "").toUpperCase();
    const rightName = String(right.subjectName || "").toUpperCase();
    const leftMorning = leftName.includes("MOOC") || leftName.includes("NPTEL");
    const rightMorning = rightName.includes("MOOC") || rightName.includes("NPTEL");
    if (leftMorning !== rightMorning) return Number(rightMorning) - Number(leftMorning);
    if (left.closesDay !== right.closesDay) {
      return Number(right.closesDay) - Number(left.closesDay);
    }
    if (left.isMajorMinor !== right.isMajorMinor) {
      return Number(right.isMajorMinor) - Number(left.isMajorMinor);
    }
    return left.subjectName.localeCompare(right.subjectName);
  });

  for (const task of orderedTasks) {
    const candidates = [];

    for (const day of DAYS) {
      for (const slot of classSlotsByDay[day]) {
        if (!canPlaceSingle(task, slot, state)) continue;

        candidates.push({
          slot,
          score: getSingleScore(task, slot, state)
        });
      }
    }

    candidates.sort((left, right) => right.score - left.score);

    if (!candidates.length) {
      return false;
    }

    placeTask(task, [candidates[0].slot], state);
  }

  return true;
}

function fillProjects(tasks, state, classSlotsByDay) {
  const orderedTasks = [...tasks];

  for (const task of orderedTasks) {
    const candidates = [];

    for (const day of DAYS) {
      for (const slot of classSlotsByDay[day]) {
        if (!canPlaceSingle(task, slot, state)) continue;

        candidates.push({
          slot,
          score: getProjectScore(task, slot, state)
        });
      }
    }

    candidates.sort((left, right) => right.score - left.score);

    if (!candidates.length) {
      return false;
    }

    placeTask(task, [candidates[0].slot], state);
  }

  return true;
}

function mergeAssignmentsIntoSlots(slots, state) {
  return slots.map((slot) => {
    const assignment = state.assignments.get(`${slot.day}__${slot.time}`);

    if (!assignment) {
      return slot;
    }

    return {
      ...slot,
      type: assignment.type,
      subject: assignment.subject,
      faculty: assignment.faculty
    };
  });
}

function buildTasks(subjects) {
  const labs = [];
  const singles = [];
  const projects = [];

  for (const subject of subjects) {
    if (subject.isProject) {
      for (let index = 0; index < subject.hoursPerWeek; index += 1) {
        projects.push({
          subjectKey: subject.key,
          subjectName: subject.name,
          faculty: subject.faculty,
          type: subject.type,
          isLab: false,
          isProject: true,
          isMajorMinor: false,
          closesDay: false,
          allowedDays: subject.allowedDays
        });
      }
      continue;
    }

    if (subject.isLab) {
      if (subject.hoursPerWeek % 2 !== 0 || subject.hoursPerWeek > 2) {
        return null;
      }

      labs.push({
        subjectKey: subject.key,
        subjectName: subject.name,
        faculty: subject.faculty,
        type: subject.type,
        isLab: true,
        isMajorMinor: subject.isMajorMinor,
        closesDay: subject.closesDay,
        allowedDays: subject.allowedDays
      });
      continue;
    }

    for (let index = 0; index < subject.hoursPerWeek; index += 1) {
      singles.push({
        subjectKey: subject.key,
        subjectName: subject.name,
        faculty: subject.faculty,
        type: subject.type,
        isLab: false,
        isProject: false,
        isMajorMinor: subject.isMajorMinor,
        closesDay: subject.closesDay,
        allowedDays: subject.allowedDays
      });
    }
  }

  return { labs, singles, projects };
}

function generateTimetable(subjects, slots) {
  const normalizedSubjects = normalizeSubjects(subjects);
  const tasks = buildTasks(normalizedSubjects);

  if (!tasks) {
    return null;
  }

  const classSlotsByDay = buildClassSlotsByDay(slots);
  const state = createState();
  const labsPlaced = placeLabs(tasks.labs, state, classSlotsByDay);

  if (!labsPlaced) {
    return null;
  }

  const singlesPlaced = fillSingles(tasks.singles, state, classSlotsByDay);

  if (!singlesPlaced) {
    return null;
  }

  const projectsPlaced = fillProjects(tasks.projects, state, classSlotsByDay);

  if (!projectsPlaced) {
    return null;
  }

  return mergeAssignmentsIntoSlots(slots, state);
}

module.exports = {
  generateEmptySlots,
  generateTimetable
};
