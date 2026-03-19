const searchInput = document.getElementById('student-search');
const toggleAddStudentBtn = document.getElementById('toggle-add-student');
const addStudentPanel = document.getElementById('add-student-panel');
const addStudentForm = document.getElementById('add-student-form');
const createStudentBtn = document.getElementById('create-student-btn');
const addStudentStatus = document.getElementById('add-student-status');
const studentsStatus = document.getElementById('students-status');
const studentsCountChip = document.getElementById('students-count-chip');
const studentsLoading = document.getElementById('students-loading');
const studentsEmpty = document.getElementById('students-empty');
const studentsList = document.getElementById('students-list');
const addSubjectMatrix = document.getElementById('add-subject-matrix');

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

function buildSubjectMatrix() {
  addSubjectMatrix.innerHTML = '';
  SUBJECT_KEYS.forEach((subject) => {
    const options = CBSE_TOPICS[subject].map((topic) => `<option value="${topic}">${topic}</option>`).join('');
    const card = document.createElement('section');
    card.className = 'subject-card';
    card.innerHTML = `
      <h3>${SUBJECT_LABELS[subject]}</h3>
      <label>
        Strong topics
        <select id="add-strong-${subject}" multiple>${options}</select>
      </label>
      <label>
        Weak topics
        <select id="add-weak-${subject}" multiple>${options}</select>
      </label>
    `;
    addSubjectMatrix.appendChild(card);
  });
}

function collectTopicMap(prefix) {
  const map = {};
  SUBJECT_KEYS.forEach((subject) => {
    const select = document.getElementById(`add-${prefix}-${subject}`);
    map[subject] = [...select.selectedOptions].map((option) => option.value);
  });
  return map;
}

function renderStudents(students) {
  studentsList.innerHTML = '';
  studentsCountChip.textContent = `${students.length} student${students.length === 1 ? '' : 's'}`;

  studentsLoading.classList.add('hidden');

  if (!students.length) {
    studentsEmpty.classList.remove('hidden');
    return;
  }

  studentsEmpty.classList.add('hidden');

  students.forEach((student) => {
    const card = document.createElement('a');
    card.className = 'student-row-card';
    card.href = `/students/${encodeURIComponent(student.roll_no)}`;
    card.innerHTML = `
      <div>
        <h3>${student.name}</h3>
        <p class="muted-text">Roll No: ${student.roll_no || '--'}</p>
      </div>
      <div class="student-row-meta">
        <span class="chip">${student.entries_logged} entr${student.entries_logged === 1 ? 'y' : 'ies'}</span>
        <span class="muted-text">Updated: ${formatDate(student.last_recorded_at)}</span>
      </div>
    `;
    studentsList.appendChild(card);
  });
}

async function fetchStudents(query = '') {
  studentsLoading.classList.remove('hidden');
  studentsEmpty.classList.add('hidden');

  const response = await fetch(`/api/students?query=${encodeURIComponent(query)}`);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    studentsLoading.classList.add('hidden');
    setMessage(studentsStatus, data.error || 'Unable to load students right now.', 'error');
    return;
  }

  clearMessage(studentsStatus);
  renderStudents(data.students || []);
}

searchInput.addEventListener('input', () => {
  fetchStudents(searchInput.value);
});

toggleAddStudentBtn.addEventListener('click', () => {
  const isHidden = addStudentPanel.classList.toggle('hidden');
  toggleAddStudentBtn.textContent = isHidden ? 'Add Student' : 'Close Form';
  if (!isHidden) {
    addStudentForm.elements.roll_no.focus();
  }
});

addStudentForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage(addStudentStatus);

  const payload = {
    roll_no: String(addStudentForm.elements.roll_no.value || '').trim(),
    name: String(addStudentForm.elements.name.value || '').trim(),
    sem1_math: Number(addStudentForm.elements.sem1_math.value),
    sem1_science: Number(addStudentForm.elements.sem1_science.value),
    sem1_english: Number(addStudentForm.elements.sem1_english.value),
    sem1_social_science: Number(addStudentForm.elements.sem1_social_science.value),
    sem1_computer_science: Number(addStudentForm.elements.sem1_computer_science.value),
    sem1_hindi: Number(addStudentForm.elements.sem1_hindi.value),
    strong_topics_by_subject: collectTopicMap('strong'),
    weak_topics_by_subject: collectTopicMap('weak'),
    improvement_notes: String(addStudentForm.elements.improvement_notes.value || '').trim(),
  };

  if (!payload.roll_no || !payload.name) {
    setMessage(addStudentStatus, 'Roll number and name are required.', 'error');
    return;
  }

  createStudentBtn.disabled = true;
  createStudentBtn.textContent = 'Creating...';

  const response = await fetch('/api/students/records', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));

  createStudentBtn.disabled = false;
  createStudentBtn.textContent = 'Create and Open Profile';

  if (!response.ok) {
    setMessage(addStudentStatus, data.error || 'Could not create student profile.', 'error');
    return;
  }

  setMessage(addStudentStatus, 'Student created successfully. Opening profile...', 'success');
  setTimeout(() => {
    window.location.href = `/students/${encodeURIComponent(payload.roll_no)}`;
  }, 300);
});

buildSubjectMatrix();
fetchStudents();
