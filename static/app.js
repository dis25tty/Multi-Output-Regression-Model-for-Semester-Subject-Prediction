const fetchForm = document.getElementById("fetch-form");
const fetchRollNo = document.getElementById("fetch-roll-no");
const fetchMessage = document.getElementById("fetch-message");
const form = document.getElementById("entry-form");
const formRollNo = document.getElementById("form-roll-no");
const formKicker = document.getElementById("form-kicker");
const formTitle = document.getElementById("form-title");
const formState = document.getElementById("form-state");
const saveBtn = document.getElementById("save-btn");
const cancelEditBtn = document.getElementById("cancel-edit-btn");
const searchInput = document.getElementById("student-search");
const studentList = document.getElementById("student-list");
const studentCount = document.getElementById("student-count");
const detailEmpty = document.getElementById("detail-empty");
const detailContent = document.getElementById("detail-content");
const detailName = document.getElementById("detail-name");
const detailRoll = document.getElementById("detail-roll");
const detailCreated = document.getElementById("detail-created");
const sem1Percent = document.getElementById("sem1-percent");
const sem2Percent = document.getElementById("sem2-percent");
const sem2Total = document.getElementById("sem2-total");
const deltaTotal = document.getElementById("delta-total");
const trendDirection = document.getElementById("trend-direction");
const entriesLogged = document.getElementById("entries-logged");
const recommendations = document.getElementById("recommendations");
const historyBody = document.getElementById("history-body");
const subjectMatrix = document.getElementById("subject-matrix");
const latestTopicProfile = document.getElementById("latest-topic-profile");
const latestImprovementNotes = document.getElementById("latest-improvement-notes");

const SUBJECT_KEYS = [
  "math",
  "science",
  "english",
  "social_science",
  "computer_science",
  "hindi",
];

const SUBJECT_LABELS = {
  math: "Mathematics",
  science: "Science",
  english: "English",
  social_science: "Social Science",
  computer_science: "Computer Science",
  hindi: "Hindi",
};

const CBSE_TOPICS = {
  math: [
    "Number Systems",
    "Polynomials",
    "Linear Equations",
    "Triangles",
    "Coordinate Geometry",
    "Trigonometry",
    "Statistics",
    "Probability",
  ],
  science: [
    "Chemical Reactions",
    "Acids Bases and Salts",
    "Life Processes",
    "Control and Coordination",
    "Light and Optics",
    "Electricity",
    "Magnetic Effects",
    "Environment",
  ],
  english: [
    "Reading Comprehension",
    "Grammar",
    "Writing Skills",
    "Tenses",
    "Active Passive Voice",
    "Reported Speech",
    "Literature Prose",
    "Literature Poetry",
  ],
  social_science: [
    "Nationalism in Europe",
    "Federalism",
    "Gender Religion and Caste",
    "Political Parties",
    "Resources and Development",
    "Agriculture",
    "Manufacturing Industries",
    "Lifelines of National Economy",
  ],
  computer_science: [
    "Python Basics",
    "Conditional Statements",
    "Loops",
    "Functions",
    "Lists and Dictionaries",
    "Strings",
    "Database Concepts",
    "SQL Queries",
  ],
  hindi: [
    "Apathit Gadyansh",
    "Vyakaran",
    "Rachnatmak Lekhan",
    "Padya",
    "Gadya",
    "Muhavare",
    "Patra Lekhan",
    "Anuchhed Lekhan",
  ],
};

const SEM1_FIELDS = [
  "sem1_math",
  "sem1_science",
  "sem1_english",
  "sem1_social_science",
  "sem1_computer_science",
  "sem1_hindi",
];

let selectedRollNo = "";
let currentEditingRecordId = null;
let currentStudentPayload = null;

function formatDate(value) {
  if (!value) {
    return "--";
  }
  return new Date(value.replace(" ", "T")).toLocaleString();
}

function setFetchMessage(text, isError = false) {
  fetchMessage.textContent = text;
  fetchMessage.classList.toggle("error-text", isError);
}

function setFormMode(isEditing) {
  formKicker.textContent = isEditing ? "Edit Entry" : "New Entry";
  formTitle.textContent = isEditing ? "Edit semester sheet" : "Add semester sheet";
  saveBtn.textContent = isEditing ? "Update semester record" : "Save semester record";
  cancelEditBtn.classList.toggle("hidden", !isEditing);

  if (isEditing) {
    formState.textContent = `Editing selected semester record for ${selectedRollNo}.`;
    return;
  }
  if (selectedRollNo) {
    formState.textContent = `Ready to add Sem 1 marks for ${selectedRollNo}.`;
    return;
  }
  formState.textContent = "Fetch a roll number to start.";
}

function setDefaultMarks() {
  form.elements.sem1_math.value = 74;
  form.elements.sem1_science.value = 72;
  form.elements.sem1_english.value = 76;
  form.elements.sem1_social_science.value = 70;
  form.elements.sem1_computer_science.value = 80;
  form.elements.sem1_hindi.value = 68;
}

function clearTopicSelections() {
  SUBJECT_KEYS.forEach((subject) => {
    const strongSelect = document.getElementById(`strong-${subject}`);
    const weakSelect = document.getElementById(`weak-${subject}`);
    [...strongSelect.options].forEach((option) => {
      option.selected = false;
    });
    [...weakSelect.options].forEach((option) => {
      option.selected = false;
    });
  });
  form.elements.improvement_notes.value = "";
}

function setSelectedOptions(selectElement, values) {
  const selected = new Set(values || []);
  [...selectElement.options].forEach((option) => {
    option.selected = selected.has(option.value);
  });
}

function fillTopicSelections(entry) {
  const strongTopics = entry.strong_topics_by_subject || {};
  const weakTopics = entry.weak_topics_by_subject || {};
  SUBJECT_KEYS.forEach((subject) => {
    setSelectedOptions(document.getElementById(`strong-${subject}`), strongTopics[subject] || []);
    setSelectedOptions(document.getElementById(`weak-${subject}`), weakTopics[subject] || []);
  });
  form.elements.improvement_notes.value = entry.improvement_notes || "";
}

function fillSemesterFields(entry) {
  form.elements.sem1_math.value = entry.sem1.math.score;
  form.elements.sem1_science.value = entry.sem1.science.score;
  form.elements.sem1_english.value = entry.sem1.english.score;
  form.elements.sem1_social_science.value = entry.sem1.social_science.score;
  form.elements.sem1_computer_science.value = entry.sem1.computer_science.score;
  form.elements.sem1_hindi.value = entry.sem1.hindi.score;
}

function prepareFormForNewRoll(rollNo) {
  selectedRollNo = rollNo;
  currentStudentPayload = null;
  currentEditingRecordId = null;
  formRollNo.value = rollNo;
  form.elements.name.value = "";
  setDefaultMarks();
  clearTopicSelections();
  setFormMode(false);
}

function prepareFormFromStudentPayload(payload) {
  selectedRollNo = payload.student.roll_no || "";
  currentStudentPayload = payload;
  currentEditingRecordId = null;
  formRollNo.value = payload.student.roll_no || "";
  form.elements.name.value = payload.student.name || "";

  if (payload.latest_entry) {
    fillSemesterFields(payload.latest_entry);
    fillTopicSelections(payload.latest_entry);
  } else {
    setDefaultMarks();
    clearTopicSelections();
  }
  setFormMode(false);
}

function createCell(text) {
  const td = document.createElement("td");
  td.textContent = text;
  return td;
}

function formatTopicList(topics) {
  if (!topics || !topics.length) {
    return "--";
  }
  return topics.join(", ");
}

function renderTopicProfile(entry) {
  latestTopicProfile.innerHTML = "";
  if (!entry) {
    latestTopicProfile.innerHTML = '<p class="detail-meta">No topic insights yet.</p>';
    latestImprovementNotes.textContent = "";
    return;
  }

  SUBJECT_KEYS.forEach((subject) => {
    const card = document.createElement("article");
    card.className = "topic-card";
    card.innerHTML = `
      <h4>${SUBJECT_LABELS[subject]}</h4>
      <p><strong>Strong:</strong> ${formatTopicList(entry.strong_topics_by_subject?.[subject])}</p>
      <p><strong>Weak:</strong> ${formatTopicList(entry.weak_topics_by_subject?.[subject])}</p>
    `;
    latestTopicProfile.appendChild(card);
  });

  latestImprovementNotes.textContent = entry.improvement_notes
    ? `Improvement notes: ${entry.improvement_notes}`
    : "Improvement notes: --";
}

function renderStudents(students) {
  studentCount.textContent = students.length;
  studentList.innerHTML = "";
  if (!students.length) {
    studentList.innerHTML = '<div class="empty-state">No students found yet.</div>';
    return;
  }

  students.forEach((student) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "student-card";
    if (student.roll_no === selectedRollNo) {
      button.classList.add("active");
    }
    button.dataset.rollNo = student.roll_no;
    button.innerHTML = `
      <strong>${student.name}</strong>
      <span>${student.roll_no || "No roll number"}</span>
      <span>${student.entries_logged} entr${student.entries_logged === 1 ? "y" : "ies"}</span>
    `;
    button.addEventListener("click", () => loadStudent(student.roll_no));
    studentList.appendChild(button);
  });
}

function renderStudentDetail(payload) {
  detailEmpty.classList.add("hidden");
  detailContent.classList.remove("hidden");

  detailName.textContent = payload.student.name;
  detailRoll.textContent = payload.student.roll_no || "--";
  detailCreated.textContent = `Profile created ${formatDate(payload.student.created_at)}`;

  sem1Percent.textContent = payload.summary ? `${payload.summary.sem1_percentage}%` : "--";
  sem2Percent.textContent = payload.summary ? `${payload.summary.pred_sem2_percentage}%` : "--";
  sem2Total.textContent = payload.summary ? payload.summary.pred_sem2_total : "--";
  deltaTotal.textContent = payload.summary ? payload.summary.predicted_delta_total : "--";
  trendDirection.textContent = payload.summary?.direction ?? "--";
  entriesLogged.textContent = payload.summary?.entries_logged ?? "0";

  recommendations.innerHTML = "";
  (payload.recommendations || []).forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    recommendations.appendChild(li);
  });

  renderTopicProfile(payload.latest_entry);

  historyBody.innerHTML = "";
  payload.history.forEach((entry) => {
    const row = document.createElement("tr");
    row.appendChild(createCell(formatDate(entry.recorded_at)));
    row.appendChild(createCell(entry.sem1.math.score));
    row.appendChild(createCell(entry.sem1.science.score));
    row.appendChild(createCell(entry.sem1.english.score));
    row.appendChild(createCell(entry.sem1.social_science.score));
    row.appendChild(createCell(entry.sem1.computer_science.score));
    row.appendChild(createCell(entry.sem1.hindi.score));
    row.appendChild(createCell(entry.pred_sem2.math.score));
    row.appendChild(createCell(entry.pred_sem2.science.score));
    row.appendChild(createCell(entry.pred_sem2.english.score));
    row.appendChild(createCell(entry.pred_sem2.social_science.score));
    row.appendChild(createCell(entry.pred_sem2.computer_science.score));
    row.appendChild(createCell(entry.pred_sem2.hindi.score));

    const actionCell = document.createElement("td");
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "table-btn";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => startEdit(entry.id));
    actionCell.appendChild(editButton);
    row.appendChild(actionCell);
    historyBody.appendChild(row);
  });
}

function startEdit(recordId) {
  if (!currentStudentPayload?.history?.length) {
    return;
  }
  const entry = currentStudentPayload.history.find((item) => item.id === recordId);
  if (!entry) {
    return;
  }

  currentEditingRecordId = recordId;
  fillSemesterFields(entry);
  fillTopicSelections(entry);
  form.elements.name.value = currentStudentPayload.student.name || "";
  form.elements.roll_no.value = currentStudentPayload.student.roll_no || "";
  setFormMode(true);
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

function cancelEdit() {
  currentEditingRecordId = null;
  if (currentStudentPayload) {
    prepareFormFromStudentPayload(currentStudentPayload);
    return;
  }
  if (selectedRollNo) {
    prepareFormForNewRoll(selectedRollNo);
    return;
  }
  setDefaultMarks();
  clearTopicSelections();
  setFormMode(false);
}

function getSelectedOptions(selectElement) {
  return [...selectElement.selectedOptions].map((option) => option.value);
}

function collectTopicMap(prefix) {
  const output = {};
  SUBJECT_KEYS.forEach((subject) => {
    output[subject] = getSelectedOptions(document.getElementById(`${prefix}-${subject}`));
  });
  return output;
}

function buildSubjectMatrix() {
  subjectMatrix.innerHTML = "";
  SUBJECT_KEYS.forEach((subject) => {
    const wrapper = document.createElement("section");
    wrapper.className = "subject-card";

    const topicOptions = CBSE_TOPICS[subject]
      .map((topic) => `<option value="${topic}">${topic}</option>`)
      .join("");

    wrapper.innerHTML = `
      <h3>${SUBJECT_LABELS[subject]}</h3>
      <label>
        Strong chapters/topics
        <select id="strong-${subject}" multiple>${topicOptions}</select>
      </label>
      <label>
        Weak chapters/topics
        <select id="weak-${subject}" multiple>${topicOptions}</select>
      </label>
    `;
    subjectMatrix.appendChild(wrapper);
  });
}

async function fetchStudents(query = "") {
  const response = await fetch(`/api/students?query=${encodeURIComponent(query)}`);
  const data = await response.json();
  renderStudents(data.students || []);
}

async function loadStudent(rollNo) {
  if (!rollNo) {
    return;
  }
  const response = await fetch(`/api/students/${encodeURIComponent(rollNo)}`);
  const data = await response.json();
  if (!response.ok) {
    window.alert(data.error || "Unable to load student.");
    return;
  }

  fetchRollNo.value = rollNo;
  renderStudentDetail(data);
  prepareFormFromStudentPayload(data);
  setFetchMessage(`Loaded ${data.student.name} (${data.student.roll_no}).`);
  await fetchStudents(searchInput.value);
}

fetchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const rollNo = fetchRollNo.value.trim();
  if (!rollNo) {
    setFetchMessage("Roll number is required.", true);
    return;
  }

  const response = await fetch(`/api/students/${encodeURIComponent(rollNo)}`);
  const data = await response.json().catch(() => ({}));
  if (response.status === 404) {
    detailContent.classList.add("hidden");
    detailEmpty.classList.remove("hidden");
    detailEmpty.textContent = `No records found for ${rollNo}. Add first semester sheet to create profile.`;
    prepareFormForNewRoll(rollNo);
    setFetchMessage(`Roll number ${rollNo} not found. Enter name and save first record.`);
    await fetchStudents(searchInput.value);
    return;
  }

  if (!response.ok) {
    window.alert(data.error || "Failed to fetch student.");
    return;
  }

  renderStudentDetail(data);
  prepareFormFromStudentPayload(data);
  setFetchMessage(`Loaded ${data.student.name} (${data.student.roll_no}).`);
  await fetchStudents(searchInput.value);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    roll_no: String(form.elements.roll_no.value || "").trim(),
    name: String(form.elements.name.value || "").trim(),
    strong_topics_by_subject: collectTopicMap("strong"),
    weak_topics_by_subject: collectTopicMap("weak"),
    improvement_notes: String(form.elements.improvement_notes.value || "").trim(),
  };

  SEM1_FIELDS.forEach((field) => {
    payload[field] = Number(form.elements[field].value);
  });

  if (!payload.roll_no) {
    window.alert("Fetch a roll number first.");
    return;
  }

  const isEditing = currentEditingRecordId !== null;
  const endpoint = isEditing
    ? `/api/students/records/${encodeURIComponent(currentEditingRecordId)}`
    : "/api/students/records";
  const response = await fetch(endpoint, {
    method: isEditing ? "PUT" : "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  if (!response.ok) {
    window.alert(data.error || "Could not save semester record.");
    return;
  }

  renderStudentDetail(data);
  prepareFormFromStudentPayload(data);
  setFetchMessage(isEditing ? "Semester record updated." : "Semester record saved.");
  await fetchStudents(searchInput.value);
});

cancelEditBtn.addEventListener("click", () => {
  cancelEdit();
});

searchInput.addEventListener("input", () => {
  fetchStudents(searchInput.value);
});

buildSubjectMatrix();
setDefaultMarks();
clearTopicSelections();
setFormMode(false);
setFetchMessage("Enter a roll number to fetch or create a student profile.");
fetchStudents();
