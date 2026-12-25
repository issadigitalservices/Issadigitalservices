"use strict";

/* ==========================================================================
   ISSA Academy
   My Courses (Fast Batch-Loaded, Bundle-Aware & Stale-While-Revalidate)
   ========================================================================== */

import {
    auth,
    db
} from "../core/firebase-config.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";

import {
    collection,
    query,
    where,
    getDocs
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

import {
    resolveStudentCourseAccess,
    getCourseCached
} from "../core/bundle-access.js";

/* ==========================================================================
   DOM & CACHE CONFIG
   ========================================================================== */

const coursesGrid = document.getElementById("coursesGrid");
const emptyState = document.getElementById("emptyState");
const logoutBtn = document.getElementById("logoutBtn");
const loader = document.getElementById("pageLoader");
const toastContainer = document.getElementById("toastContainer");

const COURSES_CACHE_TTL_MS = 60 * 1000;

function readCoursesCache(studentId) {
    try {
        const raw = sessionStorage.getItem(`issa_my_courses_${studentId}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || Date.now() - parsed.ts > COURSES_CACHE_TTL_MS) return null;
        return typeof parsed.cardsHtml === "string" ? parsed.cardsHtml : null;
    } catch {
        return null;
    }
}

function writeCoursesCache(studentId, cardsHtml) {
    try {
        sessionStorage.setItem(
            `issa_my_courses_${studentId}`,
            JSON.stringify({ ts: Date.now(), cardsHtml })
        );
    } catch {
        // Ignore storage quota or private-mode errors
    }
}

/* ==========================================================================
   AUTH
   ========================================================================== */

onAuthStateChanged(
    auth,
    async user => {
        if (!user) {
            location.replace("login.html");
            return;
        }

        const cachedHtml = readCoursesCache(user.uid);
        if (cachedHtml) {
            emptyState?.classList.add("hidden");
            if (coursesGrid) coursesGrid.innerHTML = cachedHtml;
        } else {
            showLoader();
        }

        try {
            await loadCourses(user.uid, { background: Boolean(cachedHtml) });
        } catch (error) {
            console.error("Failed to load courses:", error);
            if (!cachedHtml) {
                showToast("Unable to load your courses.", "error");
            }
        } finally {
            hideLoader();
        }
    }
);

/* ==========================================================================
   LOAD COURSES (BATCHED COUNTS + BUNDLE FILTERING)
   ========================================================================== */

async function loadCourses(studentId, { background = false } = {}) {
    if (!coursesGrid) return;

    const access = await resolveStudentCourseAccess(studentId);
    const directEnrollments = access.directEnrollments;
    const grantedByBundle = access.grantedByBundle;
    const bundleCourseIds = access.bundleCourseIds ?? new Set();

    if (directEnrollments.size === 0 && grantedByBundle.size === 0) {
        if (!background) coursesGrid.innerHTML = "";
        emptyState?.classList.remove("hidden");
        writeCoursesCache(studentId, "");
        return;
    }

    emptyState?.classList.add("hidden");

    const entries = [];

    for (const [courseId, enrollment] of directEnrollments.entries()) {
        if (bundleCourseIds.has(courseId)) continue;
        entries.push({
            courseId,
            enrollment,
            bundleInfo: null
        });
    }

    for (const [childCourseId, bundleInfo] of grantedByBundle.entries()) {
        if (directEnrollments.has(childCourseId) || bundleCourseIds.has(childCourseId)) continue;
        entries.push({
            courseId: childCourseId,
            enrollment: bundleInfo.enrollment,
            bundleInfo
        });
    }

    if (entries.length === 0) {
        if (!background) coursesGrid.innerHTML = "";
        emptyState?.classList.remove("hidden");
        writeCoursesCache(studentId, "");
        return;
    }

    const courses = await Promise.all(
        entries.map(entry => getCourseCached(entry.courseId))
    );

    const visibleEntries = entries
        .map((entry, idx) => ({ entry, course: courses[idx] }))
        .filter(({ course }) => course && !course.isBundle);

    if (visibleEntries.length === 0) {
        if (!background) coursesGrid.innerHTML = "";
        emptyState?.classList.remove("hidden");
        writeCoursesCache(studentId, "");
        return;
    }

    const lessonCounts = new Map();
    const completedCounts = new Map();

    try {
        const [allLessonsSnap, completedProgressSnap] = await Promise.all([
            getDocs(collection(db, "lessons")),
            getDocs(
                query(
                    collection(db, "lessonProgress"),
                    where("studentId", "==", studentId),
                    where("completed", "==", true)
                )
            )
        ]);

        allLessonsSnap.forEach(docSnap => {
            const cid = docSnap.data().courseId;
            if (cid) lessonCounts.set(cid, (lessonCounts.get(cid) || 0) + 1);
        });

        completedProgressSnap.forEach(docSnap => {
            const cid = docSnap.data().courseId;
            if (cid) completedCounts.set(cid, (completedCounts.get(cid) || 0) + 1);
        });
    } catch (batchError) {
        console.warn("Bulk count query fallback:", batchError);
        await Promise.all(
            visibleEntries.map(async ({ entry }) => {
                const [lessonsSnap, completedSnap] = await Promise.all([
                    getDocs(query(collection(db, "lessons"), where("courseId", "==", entry.courseId))),
                    getDocs(
                        query(
                            collection(db, "lessonProgress"),
                            where("studentId", "==", studentId),
                            where("courseId", "==", entry.courseId),
                            where("completed", "==", true)
                        )
                    )
                ]);
                lessonCounts.set(entry.courseId, lessonsSnap.size);
                completedCounts.set(entry.courseId, completedSnap.size);
            })
        );
    }

    const cardsHtml = visibleEntries.map(({ entry, course }, index) => {
        const { courseId, enrollment, bundleInfo } = entry;

        const totalLessons = lessonCounts.get(courseId) || 0;
        const completedLessons = completedCounts.get(courseId) || 0;
        const progress = totalLessons > 0
            ? Math.round((completedLessons / totalLessons) * 100)
            : 0;

        const buttonText = progress === 100 ? "Review" : "Continue";

        let expiryText = "Lifetime Access";
        if (enrollment?.expiresAt) {
            const expiryDateObj = enrollment.expiresAt.toDate();
            const formattedDate = expiryDateObj.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric"
            });
            expiryText = `Expires: ${formattedDate}`;
        }

        const badgeHtml = bundleInfo
            ? `<span class="badge preview" style="display:inline-block;margin-bottom:6px;">Included in ${escapeHtml(bundleInfo.bundleTitle)}</span>`
            : "";

        const thumbSrc = course.thumbnail
            ? (course.thumbnail.startsWith("http")
                ? course.thumbnail
                : "../" + course.thumbnail.replace(/^[.\/]+/, ""))
            : "../assets/images/excel-course.jpg";

        const loadingAttr = index < 4 ? "eager" : "lazy";

        return `
            <article class="course-card">
                <img
                    src="${thumbSrc}"
                    alt="${escapeHtml(course.title)}"
                    loading="${loadingAttr}"
                    decoding="async"
                    onerror="this.src='../assets/images/course-placeholder.jpg'">

                <div class="course-content">
                    ${badgeHtml}
                    <h3>${escapeHtml(course.title)}</h3>

                    <p>${escapeHtml(course.description || "")}</p>

                    <div class="course-expiry" style="font-size: 0.85rem; color: #6b7280; margin-bottom: 10px; display: flex; align-items: center; gap: 6px;">
                        <i class="fa-regular fa-clock"></i>
                        <span>${expiryText}</span>
                    </div>

                    <div class="progress">
                        <div
                            class="progress-bar"
                            style="width:${progress}%">
                        </div>
                    </div>

                    <div class="course-footer">
                        <span class="progress-text">${progress}% Complete</span>

                        <a
                            href="course.html?id=${encodeURIComponent(courseId)}"
                            class="primary-btn btn-sm">
                            ${buttonText}
                        </a>
                    </div>
                </div>
            </article>
        `;
    });

    const finalHtml = cardsHtml.join("");
    coursesGrid.innerHTML = finalHtml;
    writeCoursesCache(studentId, finalHtml);
}

/* ==========================================================================
   LOGOUT
   ========================================================================== */

if (logoutBtn) {
    logoutBtn.addEventListener(
        "click",
        async event => {
            event.preventDefault();
            const uid = auth.currentUser?.uid;
            if (uid) {
                try {
                    sessionStorage.removeItem(`issa_my_courses_${uid}`);
                } catch {
                    // Ignore
                }
            }
            await signOut(auth);
            location.href = "login.html";
        }
    );
}

/* ==========================================================================
   LOADER & HELPERS
   ========================================================================== */

function showLoader() {
    if (loader) loader.classList.remove("hidden");
}

function hideLoader() {
    if (loader) loader.classList.add("hidden");
}

function escapeHtml(value) {
    const el = document.createElement("div");
    el.textContent = String(value ?? "");
    return el.innerHTML;
}

function showToast(message, type = "success") {
    if (!toastContainer) return;
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;

    toastContainer.appendChild(toast);

    requestAnimationFrame(() => {
        toast.classList.add("show");
    });

    setTimeout(() => {
        toast.classList.remove("show");
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}