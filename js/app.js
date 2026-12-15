// StudySync app: menu, home, subjects, syllabus and notes, tasks, progress.
// Data is saved in the browser's localStorage, so it stays after a refresh.

const STORAGE_KEY = "studysync.data";

// ---------- Saving and loading ----------

function loadData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      // Older saves may not have these fields, so fill in empty defaults.
      parsed.subjects = (parsed.subjects || []).map((subject) => ({
        syllabus: "",
        notes: [],
        ...subject,
      }));
      parsed.tasks = parsed.tasks || [];
      return parsed;
    }
  } catch (error) {
    console.error("Could not read saved data:", error);
  }
  return { subjects: [], tasks: [] };
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

let data = loadData();
let currentSubjectId = null;

// ---------- Helpers ----------

function createId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Returns today's date as YYYY-MM-DD, using the device's local time.
function todayString() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function findSubject(subjectId) {
  return data.subjects.find((subject) => subject.id === subjectId);
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Returns a whole-number percentage, or 0 when there is nothing to count.
function percent(part, whole) {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

// A task is overdue if it isn't completed and its due date has passed.
function isOverdue(task) {
  return !task.completed && Boolean(task.dueDate) && task.dueDate < todayString();
}

function makeButton(label, onClick, extraClass = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `small-btn ${extraClass}`.trim();
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

// ---------- Elements ----------

const navButtons = document.querySelectorAll(".nav-btn");
const views = document.querySelectorAll(".view");
const menuToggle = document.getElementById("menu-toggle");
const sideMenu = document.getElementById("side-menu");
const menuBackdrop = document.getElementById("menu-backdrop");

const homeSummary = document.getElementById("home-summary");
const homeEmpty = document.getElementById("home-empty");
const homeSubjects = document.getElementById("home-subjects");

const subjectForm = document.getElementById("subject-form");
const subjectName = document.getElementById("subject-name");
const subjectColor = document.getElementById("subject-color");
const subjectList = document.getElementById("subject-list");

const taskForm = document.getElementById("task-form");
const taskTitle = document.getElementById("task-title");
const taskSubject = document.getElementById("task-subject");
const taskDue = document.getElementById("task-due");
const taskPriority = document.getElementById("task-priority");
const taskMessage = document.getElementById("task-message");
const taskList = document.getElementById("task-list");
const taskSearch = document.getElementById("task-search");
const taskFilter = document.getElementById("task-filter");

const detailTitle = document.getElementById("detail-title");
const backHome = document.getElementById("back-home");
const syllabusText = document.getElementById("syllabus-text");
const syllabusSave = document.getElementById("syllabus-save");
const syllabusMessage = document.getElementById("syllabus-message");
const noteForm = document.getElementById("note-form");
const noteTitle = document.getElementById("note-title");
const noteText = document.getElementById("note-text");
const noteList = document.getElementById("note-list");
const detailDelete = document.getElementById("detail-delete");

const overallFill = document.getElementById("overall-fill");
const overallText = document.getElementById("overall-text");
const progressSubjects = document.getElementById("progress-subjects");

// ---------- Navigation ----------

// Shows one screen and redraws it, so it always shows the latest data.
function showView(viewId) {
  views.forEach((view) => view.classList.toggle("active", view.id === viewId));
  navButtons.forEach((button) => button.classList.toggle("active", button.dataset.view === viewId));

  if (viewId === "view-home") renderHome();
  if (viewId === "view-subjects") renderSubjects();
  if (viewId === "view-tasks") {
    renderSubjectOptions();
    renderTasks();
  }
  if (viewId === "view-progress") renderProgress();
  if (viewId === "view-subject") renderSubjectDetail();

  window.scrollTo(0, 0);
}

// ---------- Side menu ----------

function setMenuOpen(isOpen) {
  sideMenu.classList.toggle("open", isOpen);
  menuBackdrop.classList.toggle("open", isOpen);
  menuToggle.setAttribute("aria-expanded", String(isOpen));
}

menuToggle.addEventListener("click", () => {
  setMenuOpen(!sideMenu.classList.contains("open"));
});

menuBackdrop.addEventListener("click", () => setMenuOpen(false));

navButtons.forEach((button) => {
  button.addEventListener("click", () => {
    showView(button.dataset.view);
    setMenuOpen(false);
  });
});

// ---------- Home ----------

// Shows a card for each subject. Tapping a card opens the subject page.
function renderHome() {
  const pendingCount = data.tasks.filter((task) => !task.completed).length;
  homeSummary.textContent = data.tasks.length === 0
    ? "No tasks yet."
    : `${pendingCount} pending task(s) across all subjects.`;

  homeSubjects.innerHTML = "";

  if (data.subjects.length === 0) {
    homeEmpty.hidden = false;
    return;
  }
  homeEmpty.hidden = true;

  data.subjects.forEach((subject) => {
    const subjectTasks = data.tasks.filter((task) => task.subjectId === subject.id);
    const pending = subjectTasks.filter((task) => !task.completed).length;

    const card = document.createElement("button");
    card.type = "button";
    card.className = "subject-card";
    card.style.borderTopColor = subject.color;

    const name = document.createElement("strong");
    name.textContent = subject.name;

    const tasksLine = document.createElement("div");
    tasksLine.className = "meta";
    tasksLine.textContent = `${pending} pending task(s)`;

    const notesLine = document.createElement("div");
    notesLine.className = "meta";
    notesLine.textContent = `${subject.notes.length} note(s)  •  ${subject.syllabus ? "Syllabus added" : "No syllabus yet"}`;

    card.append(name, tasksLine, notesLine);
    card.addEventListener("click", () => openSubject(subject.id));
    homeSubjects.appendChild(card);
  });
}

// ---------- Subjects ----------

function renderSubjectOptions() {
  const selected = taskSubject.value;
  taskSubject.innerHTML = "";

  const none = document.createElement("option");
  none.value = "";
  none.textContent = "No subject";
  taskSubject.appendChild(none);

  data.subjects.forEach((subject) => {
    const option = document.createElement("option");
    option.value = subject.id;
    option.textContent = subject.name;
    taskSubject.appendChild(option);
  });

  taskSubject.value = selected;
}

function renderSubjects() {
  subjectList.innerHTML = "";

  if (data.subjects.length === 0) {
    subjectList.innerHTML = '<li class="empty">No subjects yet. Add one above.</li>';
    return;
  }

  data.subjects.forEach((subject) => {
    const taskCount = data.tasks.filter((task) => task.subjectId === subject.id).length;

    const li = document.createElement("li");
    li.className = "item";

    const swatch = document.createElement("span");
    swatch.className = "swatch";
    swatch.style.background = subject.color;

    const body = document.createElement("div");
    body.className = "item-body";
    const title = document.createElement("strong");
    title.textContent = subject.name;
    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = `${taskCount} task(s)`;
    body.append(title, meta);

    const actions = document.createElement("div");
    actions.className = "item-actions";
    actions.append(
      makeButton("Open", () => openSubject(subject.id)),
      makeButton("Delete", () => deleteSubject(subject.id), "danger")
    );

    li.append(swatch, body, actions);
    subjectList.appendChild(li);
  });
}

subjectForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const name = subjectName.value.trim();
  if (!name) {
    return;
  }

  data.subjects.push({
    id: createId(),
    name: name,
    color: subjectColor.value,
    syllabus: "",
    notes: [],
  });
  saveData();
  subjectForm.reset();
  renderSubjectOptions();
  renderSubjects();
});

function deleteSubject(subjectId) {
  const subject = findSubject(subjectId);
  if (!subject) {
    return;
  }
  if (!confirm(`Delete "${subject.name}" with its syllabus and notes? Its tasks will stay, without a subject.`)) {
    return;
  }

  data.subjects = data.subjects.filter((item) => item.id !== subjectId);
  data.tasks.forEach((task) => {
    if (task.subjectId === subjectId) {
      task.subjectId = null;
    }
  });
  if (currentSubjectId === subjectId) {
    currentSubjectId = null;
  }

  saveData();
  showView("view-subjects");
}

// ---------- Subject page: syllabus and notes ----------

function openSubject(subjectId) {
  currentSubjectId = subjectId;
  showView("view-subject");
}

function renderSubjectDetail() {
  const subject = findSubject(currentSubjectId);
  if (!subject) {
    showView("view-home");
    return;
  }

  detailTitle.textContent = subject.name;
  detailTitle.style.color = subject.color;
  syllabusText.value = subject.syllabus;
  syllabusMessage.textContent = "";
  noteList.innerHTML = "";

  if (subject.notes.length === 0) {
    noteList.innerHTML = '<li class="empty">No notes yet. Add one above.</li>';
    return;
  }

  subject.notes.forEach((note) => {
    const li = document.createElement("li");
    li.className = "item";

    const body = document.createElement("div");
    body.className = "item-body";
    const title = document.createElement("strong");
    title.textContent = note.title;
    const noteBody = document.createElement("div");
    noteBody.className = "note-text";
    noteBody.textContent = note.text;
    const date = document.createElement("div");
    date.className = "meta";
    date.textContent = `Added ${note.createdAt}`;
    body.append(title, noteBody, date);

    const actions = document.createElement("div");
    actions.className = "item-actions";
    actions.append(
      makeButton("Edit", () => editNote(note.id)),
      makeButton("Delete", () => deleteNote(note.id), "danger")
    );

    li.append(body, actions);
    noteList.appendChild(li);
  });
}

backHome.addEventListener("click", () => showView("view-home"));

syllabusSave.addEventListener("click", () => {
  const subject = findSubject(currentSubjectId);
  if (!subject) {
    return;
  }
  subject.syllabus = syllabusText.value.trim();
  saveData();
  syllabusMessage.textContent = "Syllabus saved.";
});

noteForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const subject = findSubject(currentSubjectId);
  if (!subject) {
    return;
  }

  const title = noteTitle.value.trim();
  const text = noteText.value.trim();
  if (!title) {
    alert("Please enter a note title.");
    return;
  }

  subject.notes.push({ id: createId(), title: title, text: text, createdAt: todayString() });
  saveData();
  noteForm.reset();
  renderSubjectDetail();
});

function editNote(noteId) {
  const subject = findSubject(currentSubjectId);
  const note = subject ? subject.notes.find((item) => item.id === noteId) : null;
  if (!note) {
    return;
  }

  const newTitle = prompt("Edit note title:", note.title);
  if (newTitle === null || !newTitle.trim()) {
    return;
  }
  const newText = prompt("Edit note text:", note.text);
  if (newText === null) {
    return;
  }

  note.title = newTitle.trim();
  note.text = newText.trim();
  saveData();
  renderSubjectDetail();
}

function deleteNote(noteId) {
  const subject = findSubject(currentSubjectId);
  if (!subject || !confirm("Delete this note?")) {
    return;
  }
  subject.notes = subject.notes.filter((item) => item.id !== noteId);
  saveData();
  renderSubjectDetail();
}

detailDelete.addEventListener("click", () => {
  deleteSubject(currentSubjectId);
});

// ---------- Tasks ----------

taskForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const title = taskTitle.value.trim();
  if (!title) {
    taskMessage.textContent = "Please enter a task title.";
    return;
  }

  data.tasks.push({
    id: createId(),
    title: title,
    subjectId: taskSubject.value || null,
    dueDate: taskDue.value || null,
    priority: taskPriority.value,
    completed: false,
  });

  saveData();
  taskForm.reset();
  taskMessage.textContent = "Task added.";
  renderTasks();
});

// Applies the search box and filter, then sorts by due date.
function getVisibleTasks() {
  const search = taskSearch.value.trim().toLowerCase();
  const filter = taskFilter.value;
  const today = todayString();

  return data.tasks
    .filter((task) => {
      if (search && !task.title.toLowerCase().includes(search)) {
        return false;
      }
      if (filter === "pending") {
        return !task.completed;
      }
      if (filter === "completed") {
        return task.completed;
      }
      if (filter === "overdue") {
        return !task.completed && Boolean(task.dueDate) && task.dueDate < today;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.dueDate && b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (a.dueDate) {
        return -1;
      }
      if (b.dueDate) {
        return 1;
      }
      return 0;
    });
}

function renderTasks() {
  taskList.innerHTML = "";
  const tasks = getVisibleTasks();

  if (tasks.length === 0) {
    taskList.innerHTML = '<li class="empty">No tasks match. Add one above.</li>';
    return;
  }

  tasks.forEach((task) => {
    const li = document.createElement("li");
    let className = "item";
    if (task.completed) {
      className += " done";
    }
    if (isOverdue(task)) {
      className += " overdue";
    }
    li.className = className;

    const body = document.createElement("div");
    body.className = "item-body";
    const title = document.createElement("strong");
    title.textContent = task.title;

    const parts = [];
    const subject = task.subjectId ? findSubject(task.subjectId) : null;
    if (subject) {
      parts.push(subject.name);
    }
    parts.push(`Priority: ${capitalize(task.priority)}`);
    if (task.dueDate) {
      parts.push(`Due: ${task.dueDate}${isOverdue(task) ? " (overdue)" : ""}`);
    }

    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = parts.join("  •  ");
    body.append(title, meta);

    const actions = document.createElement("div");
    actions.className = "item-actions";
    actions.append(
      makeButton(task.completed ? "Undo" : "Done", () => toggleTask(task.id)),
      makeButton("Edit", () => editTask(task.id)),
      makeButton("Delete", () => deleteTask(task.id), "danger")
    );

    li.append(body, actions);
    taskList.appendChild(li);
  });
}

function toggleTask(taskId) {
  const task = data.tasks.find((item) => item.id === taskId);
  if (!task) {
    return;
  }
  task.completed = !task.completed;
  saveData();
  renderTasks();
}

function editTask(taskId) {
  const task = data.tasks.find((item) => item.id === taskId);
  if (!task) {
    return;
  }
  const newTitle = prompt("Edit task title:", task.title);
  if (newTitle === null || !newTitle.trim()) {
    return;
  }
  task.title = newTitle.trim();
  saveData();
  renderTasks();
}

function deleteTask(taskId) {
  if (!confirm("Delete this task?")) {
    return;
  }
  data.tasks = data.tasks.filter((item) => item.id !== taskId);
  saveData();
  renderTasks();
}

taskSearch.addEventListener("input", renderTasks);
taskFilter.addEventListener("change", renderTasks);

// ---------- Progress ----------

function renderProgress() {
  const total = data.tasks.length;
  const completed = data.tasks.filter((task) => task.completed).length;
  const pending = total - completed;
  const overdue = data.tasks.filter((task) => isOverdue(task)).length;

  document.getElementById("stat-total").textContent = total;
  document.getElementById("stat-completed").textContent = completed;
  document.getElementById("stat-pending").textContent = pending;
  document.getElementById("stat-overdue").textContent = overdue;

  if (total === 0) {
    overallFill.style.width = "0%";
    overallText.textContent = "Not started. Add tasks to track your progress.";
  } else {
    const overallPercent = percent(completed, total);
    overallFill.style.width = `${overallPercent}%`;
    overallText.textContent = `${overallPercent}% complete (${completed} of ${total} tasks)`;
  }

  progressSubjects.innerHTML = "";

  if (data.subjects.length === 0) {
    progressSubjects.innerHTML = '<li class="empty">Add subjects to see progress for each one.</li>';
    return;
  }

  data.subjects.forEach((subject) => {
    const subjectTasks = data.tasks.filter((task) => task.subjectId === subject.id);
    const subjectDone = subjectTasks.filter((task) => task.completed).length;
    const subjectPercent = percent(subjectDone, subjectTasks.length);

    const li = document.createElement("li");
    li.className = "item";

    const body = document.createElement("div");
    body.className = "item-body";

    const title = document.createElement("strong");
    title.textContent = subject.name;

    const bar = document.createElement("div");
    bar.className = "bar";
    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.width = `${subjectPercent}%`;
    fill.style.background = subject.color;
    bar.appendChild(fill);

    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = subjectTasks.length === 0
      ? "No tasks yet"
      : `${subjectPercent}% (${subjectDone} of ${subjectTasks.length} tasks)`;

    body.append(title, bar, meta);
    li.appendChild(body);
    progressSubjects.appendChild(li);
  });
}

// ---------- Startup animation ----------

const splash = document.getElementById("splash");
const splashLogo = document.getElementById("splash-logo");

setTimeout(() => splashLogo.classList.add("shrink"), 1400);
setTimeout(() => splash.classList.add("hide"), 2000);
setTimeout(() => splash.remove(), 2700);

// ---------- Start ----------

renderSubjectOptions();
renderHome();
renderSubjects();
renderTasks();
renderProgress();