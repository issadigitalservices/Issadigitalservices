"use strict";

/* ==========================================================================
   ISSA Academy
   Student Lesson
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
    doc,
    getDoc,
    getDocs,
    getCountFromServer,
    updateDoc,
    addDoc,
    collection,
    query,
    where,
    orderBy,
    limit,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

/* ==========================================================================
   DOM
   ========================================================================== */

const lessonTitle = document.getElementById("lessonTitle");
const headerModuleTitle = document.getElementById("moduleTitle");
const lessonVideo = document.getElementById("lessonVideo");
const lessonDescription = document.getElementById("lessonDescription");
const downloadBtn = document.getElementById("downloadBtn");
const previousLesson = document.getElementById("previousLesson");
const nextLesson = document.getElementById("nextLesson");
const logoutBtn = document.getElementById("logoutBtn");
const loader = document.getElementById("pageLoader");
const toastContainer = document.getElementById("toastContainer");
const progressPercent = document.getElementById("progressPercent");
const progressBar = document.getElementById("progressBar");
const lessonNumber = document.getElementById("lessonNumber");
const lessonStatus = document.getElementById("lessonStatus");
const lessonStatusText = document.getElementById("lessonStatusText");

/* ==========================================================================
   URL
   ========================================================================== */

const params = new URLSearchParams(location.search);
const lessonId = params.get("id");

/* ==========================================================================
   GLOBALS
   ========================================================================== */

let studentId = null;
let lessonData = null;
let enrollmentId = null;
let enrollmentData = null;
let lessons = [];
let currentIndex = -1;
let isCompleted = false;
let watchMarked = false;
let player = null;
let moduleExamRequired = false;
let courseModules = [];
let currentModuleIndex = -1;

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

        studentId = user.uid;
                showLoader();

        try {
            await loadLesson();
        } catch (error) {
            console.error("Lesson loading failed:", error);
            showToast("Unable to load lesson information. Please refresh.", "error");
        } finally {
            hideLoader();
        }
    }
);

/* ==========================================================================
   LOAD LESSON (FULLY OPTIMIZED WITH PLYR AUTO-RECOVERY)
   ========================================================================== */

async function loadLesson() {
    // 1. Fetch main lesson document immediately
    const lessonSnap = await getDoc(doc(db, "lessons", lessonId));

    if (!lessonSnap.exists()) {
        showToast("Lesson not found", "error");
        return;
    }

    lessonData = lessonSnap.data();
    const lesson = lessonData;
    const courseSnap = await getDoc(
    doc(db, "courses", lesson.courseId)
);

if (!courseSnap.exists()) {
    showToast("Course not found.", "error");
    return;
}

const course = courseSnap.data();

const isExcelCourse =
    lesson.courseId ===
    "microsoft-excel-mastery-basic-to-advanced";

moduleExamRequired =
    course.moduleExamRequired ?? isExcelCourse;

if (!moduleExamRequired) {

    const modulesSnapshot = await getDocs(
        query(
            collection(db, "modules"),
            where("courseId", "==", lesson.courseId)
        )
    );

    courseModules = modulesSnapshot.docs.map(
        docSnap => ({
            ...docSnap.data(),
            id: docSnap.id
        })
    );

    courseModules.sort(
        (a, b) => Number(a.order) - Number(b.order)
    );

    currentModuleIndex = courseModules.findIndex(
        module => module.id === lesson.moduleId
    );

}

    // Default UI State
    isCompleted = false;
    watchMarked = false;
    lessonStatusText.textContent = "In Progress";
    lessonStatus.classList.remove("status-success");
    lessonStatus.classList.add("status-warning");
    nextLesson.disabled = true;

    lessonTitle.textContent = lesson.title;
    lessonDescription.textContent = lesson.description || "";

    // 2. Prepare Video Worker Task
    const videoTask = (async () => {
        if (!lesson.videoUrl) return;

        try {
            const currentUser = auth.currentUser;
            if (!currentUser) throw new Error("Session expired.");

            let videoKey = lesson.videoKey || "";
            if (!videoKey) {
                try {
                    const videoUrl = new URL(lesson.videoUrl);
                    videoKey = decodeURIComponent(videoUrl.pathname.replace(/^\/+/, ""));
                } catch (e) {}
            }

            // Explicitly attach inline WebKit video attributes for iOS Safari
            lessonVideo.setAttribute("playsinline", "true");
            lessonVideo.setAttribute("webkit-playsinline", "true");

            // Helper function to fetch a fresh video stream URL token
            async function getStreamUrl() {
                const idToken = await currentUser.getIdToken();
                const sessionResponse = await fetch("https://video.issadigitalservices.com/video-session", {
                    method: "POST",
                    credentials: "omit",
                    headers: {
                        "Authorization": `Bearer ${idToken}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ courseId: lesson.courseId, videoKey: videoKey })
                });

                const sessionData = await sessionResponse.json();
                if (!sessionResponse.ok || !sessionData.success || !sessionData.token) {
                    throw new Error(sessionData.message || "Unable to secure video.");
                }

                return `https://video.issadigitalservices.com/video?token=${encodeURIComponent(sessionData.token)}`;
            }

            const protectedVideoUrl = await getStreamUrl();

            if (!player) {
                player = new Plyr(lessonVideo, {
                    blankVideo: "",
                    playsinline: true,
                    fullscreen: { iosNative: true },
                    controls: ["play-large", "play", "progress", "current-time", "duration", "mute", "volume", "settings", "fullscreen"],
                    settings: ["speed"],
                    speed: { selected: 1.25, options: [0.5, 0.75, 1, 1.25, 1.5, 2] }
                });
            }

            player.source = {
                type: "video",
                sources: [{ src: protectedVideoUrl, type: "video/mp4" }]
            };

            // Clean event listeners allowing native iOS Safari buffering without restarts
            player.off("error");
            player.off("stalled");
            player.off("waiting");

            player.on("error", (err) => {
                console.warn("Video playback error encountered:", err);
            });

            player.on("playing", () => {
                hideLoader();
            });

            player.off("ready");
            player.on("ready", () => {
                const container = player.elements.container;
                if (!container.querySelector(".plyr-watermark")) {
                    const watermark = document.createElement("div");
                    watermark.className = "plyr-watermark";
                    watermark.innerHTML = `<img src="../assets/images/Issa-Logo.png" alt="ISSA Logo"><span>ISSA Academy</span>`;
                    container.appendChild(watermark);
                }
                updateDurationUI();
            });

            player.off("loadedmetadata");
            player.off("timeupdate");
            player.on("loadedmetadata", updateDurationUI);
            player.on("timeupdate", async () => {
                const durationVal = player.duration || lessonVideo.duration;
                const currentVal = player.currentTime || lessonVideo.currentTime;
                if (!durationVal || durationVal <= 0) return;
                const percent = (currentVal / durationVal) * 100;
                if (percent >= 90 && !watchMarked && !isCompleted) {
                    watchMarked = true;
                    await completeLesson();
                }
            });

        } catch (error) {
            console.error("Video error:", error);
            showToast(error.message || "Unable to load video.", "error");
        }
    })();

    // Start video worker concurrently without awaiting inside Promise.all
           // The async IIFE above starts immediately; do not call videoTask.

    // 3. Execute ALL Firestore Queries SIMULTANEOUSLY in parallel
    const [
        moduleSnap,
        lessonsSnapshot,
        enrollmentSnapshot,
        allProgressSnapshot
    ] = await Promise.all([
        getDoc(doc(db, "modules", lesson.moduleId)),
        getDocs(query(collection(db, "lessons"), where("moduleId", "==", lesson.moduleId), orderBy("order"))),
        getDocs(query(collection(db, "enrollments"), where("studentId", "==", studentId), where("courseId", "==", lesson.courseId))),
        getDocs(query(collection(db, "lessonProgress"), where("studentId", "==", studentId), where("courseId", "==", lesson.courseId)))
    ]);

    /* ================= APPLY UI DATA & LESSON ORDER ================= */
    if (moduleSnap.exists()) {
        headerModuleTitle.textContent = moduleSnap.data().title;
    }

    lessons = [];
    lessonsSnapshot.forEach(docSnap => {
        lessons.push({ id: docSnap.id, ...docSnap.data() });
    });

    currentIndex = lessons.findIndex(item => item.id === lessonId);
    lessonNumber.textContent = `${currentIndex + 1} of ${lessons.length}`;

    if (currentIndex === 0) {
        previousLesson.disabled = true;
    }

    /* ================= ENFORCE LESSON LOCK SYSTEM ================= */
    const completedLessonIds = new Set();
    allProgressSnapshot.forEach(docSnap => {
        completedLessonIds.add(docSnap.data().lessonId);
    });

    const canWatchAnyLesson = enrollmentSnapshot.docs.some(enrollmentDoc => {
    const data = enrollmentDoc.data();

    return data.approvalStatus === "Approved" &&
        data.allowAllLessons === true &&
        (!("expiresAt" in data) ||
            data.expiresAt?.toMillis() > Date.now());
});

if (currentIndex > 0 && !canWatchAnyLesson) {
        const previousLessonId = lessons[currentIndex - 1].id;
        if (!completedLessonIds.has(previousLessonId)) {
            showToast("Please complete the previous lesson first.", "warning");
            location.href = `lesson.html?id=${previousLessonId}`;
            return;
        }
    }

    /* ================= ENROLLMENT & COMPLETION STATUS ================= */
    if (!enrollmentSnapshot.empty) {
        enrollmentId = enrollmentSnapshot.docs[0].id;
        enrollmentData = enrollmentSnapshot.docs[0].data();
        const progress = enrollmentData.progress || 0;
        progressPercent.textContent = `${progress}%`;
        progressBar.style.width = `${progress}%`;
    }

    if (completedLessonIds.has(lessonId)) {
        isCompleted = true;
        lessonStatus.innerHTML = `
            <i class="fa-solid fa-circle-check"></i>
            <div><small>Lesson Status</small><strong>Completed</strong></div>
        `;
        lessonStatus.classList.remove("status-warning");
        lessonStatus.classList.add("status-success");
        lessonStatusText.textContent = "Completed";
        nextLesson.disabled = false;
    }
updateNextLessonButton();
    // Attachment link setup
    if (lesson.practiceFileUrl) {
        downloadBtn.href = lesson.practiceFileUrl;
        downloadBtn.style.display = "inline-flex";
        downloadBtn.setAttribute("download", "");
    } else {
        downloadBtn.style.display = "none";
    }
}

function updateNextLessonButton() {

    if (currentIndex < lessons.length - 1) {

        nextLesson.innerHTML = `
            <div>
                <small>Next Lesson</small>
                <strong>Continue</strong>
            </div>
            <i class="fa-solid fa-arrow-right"></i>
        `;

    } else if (moduleExamRequired) {

        nextLesson.innerHTML = `
            <div>
                <small>Next Step</small>
                <strong>Take Module Exam</strong>
            </div>
            <i class="fa-solid fa-file-circle-check"></i>
        `;

    } else if (
        currentModuleIndex >= 0 &&
        currentModuleIndex < courseModules.length - 1
    ) {

        nextLesson.innerHTML = `
            <div>
                <small>Next Step</small>
                <strong>Next Module</strong>
            </div>
            <i class="fa-solid fa-arrow-right"></i>
        `;

    } else {

        nextLesson.innerHTML = `
            <div>
                <small>Next Step</small>
                <strong>Back to Course</strong>
            </div>
            <i class="fa-solid fa-circle-check"></i>
        `;

    }

}

function updateDurationUI() {
    const durationElement = document.getElementById("lessonDuration");
    if (!durationElement || !player) return;
    const durationVal = player.duration || lessonVideo.duration;
    if (durationVal && !isNaN(durationVal) && durationVal > 0) {
        const totalSeconds = Math.floor(durationVal);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        durationElement.textContent = `${minutes}:${seconds.toString().padStart(2, "0")}`;
    } else if (lessonData && lessonData.duration) {
        durationElement.textContent = lessonData.duration;
    }
}

/* ==========================================================================
   PREVIOUS
   ========================================================================== */

previousLesson.addEventListener("click", () => {
    if (currentIndex <= 0) {
        showToast("This is the first lesson.", "warning");
        return;
    }
    location.href = `lesson.html?id=${lessons[currentIndex - 1].id}`;
});

/* ==========================================================================
   NEXT
   ========================================================================== */

nextLesson.addEventListener("click", async () => {

    if (!isCompleted) {

        showToast(
            "Please complete this lesson before continuing.",
            "warning"
        );

        return;

    }

    try {

        // Continue to the next lesson in the same module

        if (currentIndex < lessons.length - 1) {

            location.href =
                `lesson.html?id=${lessons[currentIndex + 1].id}`;

            return;

        }

        // Existing examination logic for Excel

        if (moduleExamRequired) {

            const examSnapshot = await getDocs(
                query(
                    collection(db, "exams"),
                    where("moduleId", "==", lessonData.moduleId),
                    limit(1)
                )
            );

            if (examSnapshot.empty) {

                showToast(
                    "Module Exam not found.",
                    "error"
                );

                return;

            }

            location.href =
                `start-assessment.html?id=${examSnapshot.docs[0].id}&courseId=${lessonData.courseId}`;

            return;

        }

        // Courses without module examinations

        // Return to course page so existing module locking
        // and student progress can be checked.

        location.href =
            `course.html?id=${lessonData.courseId}`;

    } catch (error) {

        console.error("Next lesson error:", error);

        showToast(
            "Unable to continue. Please try again.",
            "error"
        );

    }

});

/* ==========================================================================
   COMPLETE
   ========================================================================== */

async function completeLesson() {
    if (!enrollmentId || isCompleted) {
        return;
    }

    try {
        await addDoc(
            collection(db, "lessonProgress"),
            {
                studentId: studentId,
                courseId: lessonData.courseId,
                moduleId: lessonData.moduleId,
                lessonId: lessonId,
                completed: true,
                completedAt: serverTimestamp()
            }
        );

        isCompleted = true;
        lessonStatusText.textContent = "Completed";

        // Count total and completed lessons without downloading documents
const [totalLessons, completedLessons] = await Promise.all([
    getCountFromServer(query(
        collection(db, "lessons"),
        where("courseId", "==", lessonData.courseId)
    )),
    getCountFromServer(query(
        collection(db, "lessonProgress"),
        where("studentId", "==", studentId),
        where("courseId", "==", lessonData.courseId)
    ))
]);

        const totalLessonCount = totalLessons.data().count;
const completedLessonCount = completedLessons.data().count;

const progress = totalLessonCount > 0
    ? Math.round(
        (completedLessonCount / totalLessonCount) * 100
    )
    : 0;

        await updateDoc(
            doc(db, "enrollments", enrollmentId),
            { progress: progress }
        );

        console.log("Progress =", progress);

        progressPercent.textContent = `${progress}%`;
        progressBar.style.width = `${progress}%`;

        lessonStatus.innerHTML = `
            <i class="fa-solid fa-circle-check"></i>
            <div>
                <small>Lesson Status</small>
                <strong>Completed</strong>
            </div>
        `;

        lessonStatus.classList.remove("status-warning");
        lessonStatus.classList.add("status-success");
        lessonStatusText.textContent = "Completed";

        nextLesson.disabled = false;

        updateNextLessonButton();

        showToast("Lesson automatically marked as completed.");

    } catch (error) {
        console.error(error);
        showToast("Unable to complete lesson.", "error");
    }
}

/* ==========================================================================
   LOGOUT
   ========================================================================== */

logoutBtn.addEventListener("click", async event => {
    event.preventDefault();
    await signOut(auth);
    location.href = "login.html";
});

/* ==========================================================================
   LOADER & TOAST HELPERS
   ========================================================================== */

function showLoader() {
    loader.classList.remove("hidden");
}

function hideLoader() {
    loader.classList.add("hidden");
}

function showToast(message, type = "success") {
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;

    toastContainer.appendChild(toast);

    requestAnimationFrame(() => {
        toast.classList.add("show");
    });

    setTimeout(() => {
        toast.remove();
    }, 3000);
}