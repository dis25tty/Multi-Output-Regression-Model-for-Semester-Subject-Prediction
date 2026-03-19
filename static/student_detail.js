const page = document.querySelector('.page-shell');
const rollNoFromRoute = page.dataset.rollNo || '';

const detailStatus = document.getElementById('detail-status');
const studentTitle = document.getElementById('student-title');
const studentMeta = document.getElementById('student-meta');
const statusBadge = document.getElementById('status-badge');
const notesContent = document.getElementById('notes-content');

const sem1Percent = document.getElementById('sem1-percent');
const sem2Percent = document.getElementById('sem2-percent');
const sem2Total = document.getElementById('sem2-total');
const deltaTotal = document.getElementById('delta-total');
const trendDirection = document.getElementById('trend-direction');
const entriesLogged = document.getElementById('entries-logged');

const latestSem1Grid = document.getElementById('latest-sem1-grid');
const latestPredGrid = document.getElementById('latest-pred-grid');
const recommendations = document.getElementById('recommendations');
const strongTopicsBlock = document.getElementById('strong-topics-block');
const weakTopicsBlock = document.getElementById('weak-topics-block');
const historyBody = document.getElementById('history-body');

const form = document.getElementById('entry-form');
const formRollNo = document.getElementById('form-roll-no');
const formTitle = document.getElementById('form-title');
const formState = document.getElementById('form-state');
const saveBtn = document.getElementById('save-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');
const subjectMatrix = document.getElementById('subject-matrix');

const SUBJECT_KEYS = ['math', 'science', 'english', 'social_science', 'computer_science', 'hindi'];
const SUBJECT_LABELS = {
  math: 'Mathematics',
  science: 'Science',
  english: 'English',
  social_science: 'Social Science',
  computer_science: 'Computer Science',
  hindi: 'Hindi',
};
const CBSE_TOPICS = {
  math: ['Number Systems', 'Polynomials', 'Linear Equations', 'Triangles', 'Coordinate Geometry', 'Trigonometry', 'Statistics', 'Probability'],
  science: ['Chemical Reactions', 'Acids Bases and Salts', 'Life Processes', 'Control and Coordination', 'Light and Optics', 'Electricity', 'Magnetic Effects', 'Environment'],
  english: ['Reading Comprehension', 'Grammar', 'Writing Skills', 'Tenses', 'Active Passive Voice', 'Reported Speech', 'Literature Prose', 'Literature Poetry'],
  social_science: ['Nationalism in Europe', 'Federalism', 'Gender Religion and Caste', 'Political Parties', 'Resources and Development', 'Agriculture', 'Manufacturing Industries', 'Lifelines of National Economy'],
  computer_science: ['Python Basics', 'Conditional Statements', 'Loops', 'Functions', 'Lists and Dictionaries', 'Strings', 'Database Concepts', 'SQL Queries'],
  hindi: ['Apathit Gadyansh', 'Vyakaran', 'Rachnatmak Lekhan', 'Padya', 'Gadya', 'Muhavare', 'Patra Lekhan', 'Anuchhed Lekhan'],
};
const SEM1_FIELDS = ['sem1_math', 'sem1_science', 'sem1_english', 'sem1_social_science', 'sem1_computer_science', 'sem1_hindi'];

let currentEditingRecordId = null;
let currentStudentPayload = null;
let predictionChart = null;
let weakTopicsChart = null;
let trendChart = null;

function setMessage(element, text, tone = 'info') {
  element.textContent = text;
  element.className = `ui-message ${tone}`;
  element.classList.remove('hidden');
}

function clearMessage(element) {
  element.textContent = '';
  element.classList.add('hidden');
}

function formatDate(value) {
  if (!value) return '--';
  return new Date(value.replace(' ', 'T')).toLocaleString();
}

function setFormMode(isEditing) {
  formTitle.textContent = isEditing ? 'Edit Semester Record' : 'Add Semester Record';
  saveBtn.textContent = isEditing ? 'Update Record' : 'Save Record';
  cancelEditBtn.classList.toggle('hidden', !isEditing);

  setMessage(
    formState,
    isEditing
      ? `Editing selected record for ${rollNoFromRoute}.`
      : `Enter current Sem 1 values to generate projected Sem 2 outcomes.`,
    'info',
  );
}

function setDefaultMarks() {
  form.elements.sem1_math.value = 74;
  form.elements.sem1_science.value = 72;
  form.elements.sem1_english.value = 76;
  form.elements.sem1_social_science.value = 70;
  form.elements.sem1_computer_science.value = 80;
  form.elements.sem1_hindi.value = 68;
}

function buildSubjectMatrix() {
  subjectMatrix.innerHTML = '';
  SUBJECT_KEYS.forEach((subject) => {
    const options = CBSE_TOPICS[subject].map((topic) => `<option value="${topic}">${topic}</option>`).join('');
    const card = document.createElement('section');
    card.className = 'subject-card';
    card.innerHTML = `
      <h3>${SUBJECT_LABELS[subject]}</h3>
      <label>
        Strong topics
        <select id="strong-${subject}" multiple>${options}</select>
      </label>
      <label>
        Weak topics
        <select id="weak-${subject}" multiple>${options}</select>
      </label>
    `;
    subjectMatrix.appendChild(card);
  });
}

function setSelectedOptions(selectElement, values) {
  const selected = new Set(values || []);
  [...selectElement.options].forEach((option) => {
    option.selected = selected.has(option.value);
  });
}

function clearTopicSelections() {
  SUBJECT_KEYS.forEach((subject) => {
    setSelectedOptions(document.getElementById(`strong-${subject}`), []);
    setSelectedOptions(document.getElementById(`weak-${subject}`), []);
  });
  form.elements.improvement_notes.value = '';
}

function fillSemesterFields(entry) {
  form.elements.sem1_math.value = entry.sem1.math.score;
  form.elements.sem1_science.value = entry.sem1.science.score;
  form.elements.sem1_english.value = entry.sem1.english.score;
  form.elements.sem1_social_science.value = entry.sem1.social_science.score;
  form.elements.sem1_computer_science.value = entry.sem1.computer_science.score;
  form.elements.sem1_hindi.value = entry.sem1.hindi.score;
}

function fillTopicSelections(entry) {
  const strong = entry.strong_topics_by_subject || {};
  const weak = entry.weak_topics_by_subject || {};
  SUBJECT_KEYS.forEach((subject) => {
    setSelectedOptions(document.getElementById(`strong-${subject}`), strong[subject] || []);
    setSelectedOptions(document.getElementById(`weak-${subject}`), weak[subject] || []);
  });
  form.elements.improvement_notes.value = entry.improvement_notes || '';
}

function collectTopicMap(prefix) {
  const map = {};
  SUBJECT_KEYS.forEach((subject) => {
    const select = document.getElementById(`${prefix}-${subject}`);
    map[subject] = [...select.selectedOptions].map((option) => option.value);
  });
  return map;
}

function renderSubjectScores(entry) {
  latestSem1Grid.innerHTML = '';
  latestPredGrid.innerHTML = '';

  SUBJECT_KEYS.forEach((subject) => {
    const sem1 = entry?.sem1?.[subject]?.score ?? '--';
    const pred = entry?.pred_sem2?.[subject]?.score ?? '--';
    const delta = typeof sem1 === 'number' && typeof pred === 'number' ? pred - sem1 : 0;

    const sem1Card = document.createElement('article');
    sem1Card.className = 'score-item';
    sem1Card.innerHTML = `<span>${SUBJECT_LABELS[subject]}</span><strong>${sem1}</strong>`;

    const predCard = document.createElement('article');
    predCard.className = `score-item ${delta < 0 ? 'risk' : 'safe'}`;
    predCard.innerHTML = `<span>${SUBJECT_LABELS[subject]}</span><strong>${pred}</strong><small>${delta >= 0 ? '+' : ''}${delta.toFixed(1)}</small>`;

    latestSem1Grid.appendChild(sem1Card);
    latestPredGrid.appendChild(predCard);
  });
}

function renderTopicBlocks(entry) {
  const strong = entry?.strong_topics_by_subject || {};
  const weak = entry?.weak_topics_by_subject || {};

  strongTopicsBlock.innerHTML = '';
  weakTopicsBlock.innerHTML = '';

  SUBJECT_KEYS.forEach((subject) => {
    const strongTopics = strong[subject] || [];
    const weakTopics = weak[subject] || [];

    const strongSection = document.createElement('section');
    strongSection.className = 'topic-subject';
    strongSection.innerHTML = `
      <h4>${SUBJECT_LABELS[subject]}</h4>
      <p>${strongTopics.length ? strongTopics.join(', ') : '--'}</p>
    `;

    const weakSection = document.createElement('section');
    weakSection.className = 'topic-subject';
    weakSection.innerHTML = `
      <h4>${SUBJECT_LABELS[subject]}</h4>
      <p>${weakTopics.length ? weakTopics.join(', ') : '--'}</p>
    `;

    strongTopicsBlock.appendChild(strongSection);
    weakTopicsBlock.appendChild(weakSection);
  });
}

function renderRecommendations(items) {
  recommendations.innerHTML = '';
  const values = items || [];
  if (!values.length) {
    recommendations.innerHTML = '<li class="muted-text">No recommendations yet.</li>';
    return;
  }

  values.forEach((item) => {
    const li = document.createElement('li');
    li.textContent = item;
    recommendations.appendChild(li);
  });
}

function renderHistory(history) {
  historyBody.innerHTML = '';

  if (!history.length) {
    const row = document.createElement('tr');
    row.innerHTML = '<td colspan="14">No records yet.</td>';
    historyBody.appendChild(row);
    return;
  }

  history.forEach((entry) => {
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${formatDate(entry.recorded_at)}</td>
      <td>${entry.sem1.math.score}</td>
      <td>${entry.sem1.science.score}</td>
      <td>${entry.sem1.english.score}</td>
      <td>${entry.sem1.social_science.score}</td>
      <td>${entry.sem1.computer_science.score}</td>
      <td>${entry.sem1.hindi.score}</td>
      <td>${entry.pred_sem2.math.score}</td>
      <td>${entry.pred_sem2.science.score}</td>
      <td>${entry.pred_sem2.english.score}</td>
      <td>${entry.pred_sem2.social_science.score}</td>
      <td>${entry.pred_sem2.computer_science.score}</td>
      <td>${entry.pred_sem2.hindi.score}</td>
      <td><button type="button" class="table-btn" data-record-id="${entry.id}">Edit</button></td>
    `;
    historyBody.appendChild(row);
  });

  historyBody.querySelectorAll('.table-btn').forEach((button) => {
    button.addEventListener('click', () => startEdit(Number(button.dataset.recordId)));
  });
}

function flattenWeakTopics(weakTopicsBySubject) {
  const rows = [];
  Object.entries(weakTopicsBySubject || {}).forEach(([subject, topics]) => {
    (topics || []).forEach((item) => {
      rows.push({ label: `${SUBJECT_LABELS[subject]}: ${item.topic}`, count: item.count });
    });
  });
  rows.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  return rows.slice(0, 10);
}

function renderCharts(analytics) {
  const predictionData = analytics.prediction_by_subject || [];
  const trendData = analytics.trend || [];

  if (predictionChart) predictionChart.destroy();
  predictionChart = new Chart(document.getElementById('student-prediction-chart'), {
    type: 'bar',
    data: {
      labels: predictionData.map((item) => item.label),
      datasets: [
        {
          label: 'Sem 1 (Actual)',
          data: predictionData.map((item) => item.sem1),
          backgroundColor: '#3d91ee',
          borderRadius: 8,
        },
        {
          label: 'Sem 2 (Projected)',
          data: predictionData.map((item) => item.pred_sem2),
          backgroundColor: '#ff9b61',
          borderRadius: 8,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      aspectRatio: 2.1,
      scales: { y: { beginAtZero: true, max: 100 } },
    },
  });

  const weakRows = flattenWeakTopics(analytics.weak_topics_by_subject || {});
  if (weakTopicsChart) weakTopicsChart.destroy();
  weakTopicsChart = new Chart(document.getElementById('student-weak-topics-chart'), {
    type: 'bar',
    data: {
      labels: weakRows.map((item) => item.label),
      datasets: [
        {
          label: 'Weak topic count',
          data: weakRows.map((item) => item.count),
          backgroundColor: '#6a86ff',
          borderRadius: 8,
        },
      ],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: true,
      aspectRatio: 2.2,
      scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
      plugins: { legend: { display: false } },
    },
  });

  if (trendChart) trendChart.destroy();
  trendChart = new Chart(document.getElementById('student-trend-chart'), {
    type: 'line',
    data: {
      labels: trendData.map((item) => formatDate(item.recorded_at)),
      datasets: [
        {
          label: 'Sem 1 Total',
          data: trendData.map((item) => item.sem1_total),
          borderColor: '#3d91ee',
          backgroundColor: 'rgba(61,145,238,0.15)',
          tension: 0.35,
          fill: false,
        },
        {
          label: 'Projected Sem 2 Total',
          data: trendData.map((item) => item.pred_sem2_total),
          borderColor: '#ff9b61',
          backgroundColor: 'rgba(255,155,97,0.15)',
          tension: 0.35,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      aspectRatio: 2.6,
      scales: { y: { beginAtZero: true } },
    },
  });
}

function renderStudentProfile(payload) {
  currentStudentPayload = payload;

  studentTitle.textContent = payload.student.name;
  studentMeta.textContent = `Roll ${payload.student.roll_no} • Created ${formatDate(payload.student.created_at)}`;

  sem1Percent.textContent = payload.summary ? `${payload.summary.sem1_percentage}%` : '--';
  sem2Percent.textContent = payload.summary ? `${payload.summary.pred_sem2_percentage}%` : '--';
  sem2Total.textContent = payload.summary ? payload.summary.pred_sem2_total : '--';
  deltaTotal.textContent = payload.summary ? payload.summary.predicted_delta_total : '--';
  trendDirection.textContent = payload.summary?.direction ?? '--';
  entriesLogged.textContent = payload.summary?.entries_logged ?? '0';

  const needsAttention = payload.summary?.direction === 'Needs attention';
  statusBadge.textContent = needsAttention ? 'Needs Attention' : 'Stable / Improving';
  statusBadge.className = `chip ${needsAttention ? 'chip-danger' : 'chip-success'}`;

  renderRecommendations(payload.recommendations);
  renderHistory(payload.history || []);
  renderSubjectScores(payload.latest_entry);
  renderTopicBlocks(payload.latest_entry);
  notesContent.textContent = payload.latest_entry?.improvement_notes || 'No notes added yet.';
}

function startEdit(recordId) {
  const entry = currentStudentPayload?.history?.find((item) => item.id === recordId);
  if (!entry) return;

  currentEditingRecordId = recordId;
  fillSemesterFields(entry);
  fillTopicSelections(entry);
  form.elements.name.value = currentStudentPayload.student.name || '';
  setFormMode(true);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function cancelEdit() {
  currentEditingRecordId = null;
  if (currentStudentPayload?.latest_entry) {
    fillSemesterFields(currentStudentPayload.latest_entry);
    fillTopicSelections(currentStudentPayload.latest_entry);
  } else {
    setDefaultMarks();
    clearTopicSelections();
  }
  setFormMode(false);
}

async function loadStudentData() {
  setMessage(detailStatus, 'Loading student profile...', 'info');

  const profileResponse = await fetch(`/api/students/${encodeURIComponent(rollNoFromRoute)}`);
  const profileData = await profileResponse.json().catch(() => ({}));
  if (!profileResponse.ok) {
    setMessage(detailStatus, profileData.error || 'Student not found.', 'error');
    studentTitle.textContent = 'Student not found';
    return;
  }

  const analyticsResponse = await fetch(`/api/students/${encodeURIComponent(rollNoFromRoute)}/analytics`);
  const analyticsData = await analyticsResponse.json().catch(() => ({}));

  formRollNo.value = profileData.student.roll_no;
  form.elements.name.value = profileData.student.name;
  renderStudentProfile(profileData);

  if (profileData.latest_entry) {
    fillSemesterFields(profileData.latest_entry);
    fillTopicSelections(profileData.latest_entry);
  } else {
    setDefaultMarks();
    clearTopicSelections();
  }

  if (analyticsResponse.ok) {
    renderCharts(analyticsData);
  }

  setFormMode(false);
  setMessage(detailStatus, 'Profile loaded.', 'success');
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const payload = {
    roll_no: String(form.elements.roll_no.value || '').trim(),
    name: String(form.elements.name.value || '').trim(),
    strong_topics_by_subject: collectTopicMap('strong'),
    weak_topics_by_subject: collectTopicMap('weak'),
    improvement_notes: String(form.elements.improvement_notes.value || '').trim(),
  };
  SEM1_FIELDS.forEach((field) => {
    payload[field] = Number(form.elements[field].value);
  });

  const endpoint = currentEditingRecordId
    ? `/api/students/records/${encodeURIComponent(currentEditingRecordId)}`
    : '/api/students/records';

  saveBtn.disabled = true;
  saveBtn.textContent = currentEditingRecordId ? 'Updating...' : 'Saving...';

  const response = await fetch(endpoint, {
    method: currentEditingRecordId ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));

  saveBtn.disabled = false;
  saveBtn.textContent = currentEditingRecordId ? 'Update Record' : 'Save Record';

  if (!response.ok) {
    setMessage(formState, data.error || 'Could not save record.', 'error');
    return;
  }

  currentEditingRecordId = null;
  renderStudentProfile(data);

  const analyticsResponse = await fetch(`/api/students/${encodeURIComponent(rollNoFromRoute)}/analytics`);
  const analyticsData = await analyticsResponse.json().catch(() => ({}));
  if (analyticsResponse.ok) {
    renderCharts(analyticsData);
  }

  setFormMode(false);
  setMessage(formState, 'Record saved successfully.', 'success');
  setMessage(detailStatus, 'Student profile updated.', 'success');
});

cancelEditBtn.addEventListener('click', cancelEdit);

buildSubjectMatrix();
setDefaultMarks();
clearTopicSelections();
loadStudentData();
