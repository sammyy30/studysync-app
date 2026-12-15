// StudySync app: navigation, subjects, and tasks.
// Data is saved in the browser's localStorage, so it stays after a refresh.

const STORAGE_KEY = "studysync.data";

// ---------- Saving and loading ----------

function loadData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      return JSON.parse(saved);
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

// ---------- Helpers ----------

// Creates a simple unique ID for each subject and task.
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

// A task is overdue if it isn't completed and its due date has passed.
function isOverdue(task) {
  return !task.completed && Boolean(task.dueDate) && task.dueDate < todayString();
}

// Creates a small button with a click handler.
function makeButton(label, onClick, extraClass = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `small-btn ${extraClass}`.trim();
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

// ---------- Navigation ----------

const navButtons = document.querySelectorAll(".nav-btn");
const views = document.querySelectorAll(".view");

function showView(viewId) {
  views.forEach((view) => view.classList.toggle("active", view.id === viewId));
  navButtons.forEach((button) => button.classList.toggle("active", button.dataset.view === viewId));
}

navButtons.forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.view));
});

// ---------- Subjects ----------

const subjectForm = document.getElementById("subject-form");
const subjectName = document.getElementById("subject-name");
const subjectColor = document.getElementById("subject-color");
const subjectList = document.getElementById("subject-list");
const taskSubject = document.getElementById("task-subject");

// Rebuilds the subject dropdown in the task form.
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

// Shows each subject with its color, task count, and a delete button.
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
    actions.append(makeButton("Delete", () => deleteSubject(subject.id), "danger"));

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

  data.subjects.push({ id: createId(), name: name, color: subjectColor.value });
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
  if (!confirm(`Delete "${subject.name}"? Its tasks will stay, without a subject.`)) {
    return;
  }

  data.subjects = data.subjects.filter((item) => item.id !== subjectId);
  data.tasks.forEach((task) => {
    if (task.subjectId === subjectId) {
      task.subjectId = null;
    }
  });

  saveData();
  renderSubjectOptions();
  renderSubjects();
  renderTasks();
}

// ---------- Tasks ----------

const taskForm = document.getElementById("task-form");
const taskTitle = document.getElementById("task-title");
const taskDue = document.getElementById("task-due");
const taskPriority = document.getElementById("task-priority");
const taskMessage = document.getElementById("task-message");
const taskList = document.getElementById("task-list");
const taskSearch = document.getElementById("task-search");
const taskFilter = document.getElementById("task-filter");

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
      // Tasks with a due date come first, earliest first. Undated tasks go last.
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

// Shows the filtered tasks, each with its subject, priority, due date, and buttons.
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
  if (newTitle === null) {
    return; // The user pressed Cancel.
  }
  const trimmed = newTitle.trim();
  if (!trimmed) {
    return;
  }
  task.title = trimmed;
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

// ---------- Start ----------

renderSubjectOptions();
renderSubjects();
renderTasks();

// ---------- Progress ----------

const overallFill = document.getElementById("overall-fill");
const overallText = document.getElementById("overall-text");
const progressSubjects = document.getElementById("progress-subjects");

// Returns a whole-number percentage. Returns 0 when there is nothing to count,
// so we never divide by zero.
function percent(part, whole) {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

// Fills in the stat cards, the overall bar, and one bar per subject.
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

// Refresh the progress numbers each time the Progress screen is opened.
navButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.view === "view-progress") {
      renderProgress();
    }
  });
});

// ---------- Side menu ----------

const menuToggle = document.getElementById("menu-toggle");
const sideMenu = document.getElementById("side-menu");
const menuBackdrop = document.getElementById("menu-backdrop");

// Opens or closes the side menu and the dark background behind it.
function setMenuOpen(isOpen) {
  sideMenu.classList.toggle("open", isOpen);
  menuBackdrop.classList.toggle("open", isOpen);
  menuToggle.setAttribute("aria-expanded", String(isOpen));
}

menuToggle.addEventListener("click", () => {
  setMenuOpen(!sideMenu.classList.contains("open"));
});

// Tapping the dark area closes the menu.
menuBackdrop.addEventListener("click", () => setMenuOpen(false));

// Choosing a screen closes the menu, so the screen is visible.
navButtons.forEach((button) => {
  button.addEventListener("click", () => setMenuOpen(false));
});

// ---------- Startup animation ----------

const splash = document.getElementById("splash");
const splashLogo = document.getElementById("splash-logo");

// Timeline:
// 0.0s  logo grows into the center (CSS)
// 1.4s  logo shrinks into the app icon position
// 2.0s  the whole splash screen fades out, revealing the app
// 2.7s  splash is removed from the page
setTimeout(() => splashLogo.classList.add("shrink"), 1400);
setTimeout(() => splash.classList.add("hide"), 2000);
setTimeout(() => splash.remove(), 2700);