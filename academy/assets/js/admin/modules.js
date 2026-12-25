"use strict";

/* ==========================================================================
   ISSA Academy
   Modules Controller (Fast Batched Counts & Parallel Init)
   ========================================================================== */

import {
    db
} from "../core/firebase-config.js";

import {
    requireAdmin
} from "../core/auth-guard.js";

import {
    collection,
    getDocs,
    query,
    orderBy,
    where,
    deleteDoc,
    doc
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

/* ==========================================================================
   AUTH
   ========================================================================== */

await requireAdmin();

/* ==========================================================================
   DOM
   ========================================================================== */

const grid = document.getElementById("modulesGrid");
const template = document.getElementById("moduleCardTemplate");
const emptyState = document.getElementById("emptyState");
const searchInput = document.getElementById("searchInput");
const courseFilter = document.getElementById("courseFilter");
const loader = document.getElementById("pageLoader");
const toastContainer = document.getElementById("toastContainer");

/* ==========================================================================
   STATE
   ========================================================================== */

const state = {
    modules: [],
    filtered: [],
    courses: {},
    lessonCounts: new Map()
};

/* ==========================================================================
   INIT
   ========================================================================== */

init();

async function init() {
    showLoader();
    try {
        await Promise.all([
            loadCourses(),
            loadModules({ render: false })
        ]);
        renderModules();
    } finally {
        hideLoader();
    }
}

/* ==========================================================================
   LOAD COURSES
   ========================================================================== */

async function loadCourses() {
    const snapshot = await getDocs(
        query(collection(db, "courses"), orderBy("title"))
    );

    const options = ['<option value="">All Courses</option>'];
    const coursesMap = {};

    snapshot.forEach(docSnap => {
        const course = docSnap.data();
        coursesMap[docSnap.id] = course.title;
        options.push(`<option value="${docSnap.id}">${escapeHtml(course.title)}</option>`);
    });

    state.courses = coursesMap;
    if (courseFilter) {
        courseFilter.innerHTML = options.join("");
    }
}

/* ==========================================================================
   LOAD MODULES & BATCHED LESSON COUNTS
   ========================================================================== */

async function loadModules({ render = true } = {}) {
    state.modules = [];
    state.lessonCounts.clear();

    const [modulesSnap, lessonsSnap] = await Promise.all([
        getDocs(query(collection(db, "modules"), orderBy("order"))),
        getDocs(collection(db, "lessons"))
    ]);

    lessonsSnap.forEach(docSnap => {
        const mid = docSnap.data().moduleId;
        if (mid) {
            state.lessonCounts.set(mid, (state.lessonCounts.get(mid) || 0) + 1);
        }
    });

    modulesSnap.forEach(docSnap => {
        state.modules.push({
            id: docSnap.id,
            ...docSnap.data()
        });
    });

    state.filtered = [...state.modules];

    if (render) {
        renderModules();
    }
}

/* ==========================================================================
   RENDER
   ========================================================================== */

function renderModules() {
    if (!grid) return;
    grid.innerHTML = "";

    if (!state.filtered.length) {
        emptyState?.classList.remove("hidden");
        return;
    }

    emptyState?.classList.add("hidden");

    const fragment = document.createDocumentFragment();

    for (const module of state.filtered) {
        const card = template.content.cloneNode(true);

        card.querySelector(".module-title").textContent = module.title;
        card.querySelector(".module-order").textContent = `Module ${module.order}`;
        card.querySelector(".module-course").textContent = state.courses[module.courseId] || "-";
        card.querySelector(".module-description").textContent = module.description || "-";
        card.querySelector(".lesson-count").textContent = String(state.lessonCounts.get(module.id) || 0);

        card.querySelector(".btn-edit").addEventListener("click", () => {
            location.href = `edit-module.html?id=${encodeURIComponent(module.id)}`;
        });

        card.querySelector(".btn-delete").addEventListener("click", () => {
            deleteModule(module.id);
        });

        fragment.appendChild(card);
    }

    grid.appendChild(fragment);
}

/* ==========================================================================
   SEARCH & FILTER
   ========================================================================== */

if (searchInput) {
    searchInput.addEventListener("input", applyFilters);
}

if (courseFilter) {
    courseFilter.addEventListener("change", applyFilters);
}

function applyFilters() {
    const keyword = searchInput ? searchInput.value.trim().toLowerCase() : "";
    const selectedCourse = courseFilter ? courseFilter.value : "";

    state.filtered = state.modules.filter(module => {
        const matchKeyword = (module.title || "").toLowerCase().includes(keyword);
        const matchCourse = selectedCourse === "" || module.courseId === selectedCourse;
        return matchKeyword && matchCourse;
    });

    renderModules();
}

/* ==========================================================================
   DELETE MODULE
   ========================================================================== */

async function deleteModule(moduleId) {
    const confirmed = confirm(
        "Delete this module?\n\nAll lessons inside this module will also be deleted."
    );

    if (!confirmed) return;

    showLoader();

    try {
        const lessonSnapshot = await getDocs(
            query(collection(db, "lessons"), where("moduleId", "==", moduleId))
        );

        await Promise.all(lessonSnapshot.docs.map(lessonDoc => deleteDoc(lessonDoc.ref)));
        await deleteDoc(doc(db, "modules", moduleId));

        showToast("Module deleted successfully.");
        await loadModules({ render: true });
    } catch (error) {
        console.error(error);
        showToast(error.message, "error");
    } finally {
        hideLoader();
    }
}

/* ==========================================================================
   HELPERS
   ========================================================================== */

function escapeHtml(value) {
    const el = document.createElement("div");
    el.textContent = String(value ?? "");
    return el.innerHTML;
}

function showLoader() {
    if (loader) loader.classList.remove("hidden");
}

function hideLoader() {
    if (loader) loader.classList.add("hidden");
}

function showToast(message, type = "success") {
    if (!toastContainer) {
        alert(message);
        return;
    }

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add("show"));
    setTimeout(() => {
        toast.classList.remove("show");
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

async function refreshModules() {
    showLoader();
    try {
        await loadModules({ render: true });
    } finally {
        hideLoader();
    }
}