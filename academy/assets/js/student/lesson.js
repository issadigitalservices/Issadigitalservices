"use strict";

/* ==========================================================================
   ISSA Academy
   Student Lesson (Fast, Bundle-Aware & Plyr Auto-Recovery)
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

import {
    resolveStudentCourseAccess,
    getCourseCached
} from "../core/bundle-access.js";

/* ==========================================================================
   DOM
   ========================================================================== */

const courseName = document.getElementById("courseName");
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
    if (!lessonId) {
        showToast("Lesson not found", "error");
        return;
    }

    // 1. Fetch main lesson document immediately
    const lessonSnap = await getDoc(doc(db, "lessons", lessonId));

    if (!lessonSnap.exists()) {
        showToast("Lesson not found", "error");
        return;
    }

    lessonData = lessonSnap.data();
    const lesson = lessonData;

    const isExcelCourse =
        lesson.courseId === "microsoft-excel-mastery-basic-to-advanced";

    // Default UI State
    isCompleted = false;
    watchMarked = false;
    if (lessonStatusText) lessonStatusText.textContent = "In Progress";
    if (lessonStatus) {
        lessonStatus.classList.remove("status-success");
        lessonStatus.classList.add("status-warning");
    }
    if (nextLesson) nextLesson.disabled = true;
    if (lessonTitle) lessonTitle.textContent = lesson.title;
    if (lessonDescription) lessonDescription.textContent = lesson.description || "";

    // 2. Fetch course, module, lessons, enrollments, and lessonProgress in parallel
    const [
        course,
        moduleSnap,
        lessonsSnapshot,
        enrollmentSnapshot,
        allProgressSnapshot
    ] = await Promise.all([
        getCourseCached(lesson.courseId),
        getDoc(doc(db, "modules", lesson.moduleId)),
        getDocs(query(collection(db, "lessons"), where("moduleId", "==", lesson.moduleId), orderBy("order"))),
        getDocs(query(collection(db, "enrollments"), where("studentId", "==", studentId), where("courseId", "==", lesson.courseId))),
        getDocs(query(collection(db, "lessonProgress"), where("studentId", "==", studentId), where("courseId", "==", lesson.courseId)))
    ]);

    if (!course) {
        showToast("Course not found.", "error");
        return;
    }

    const resolvedCourseTitle = course.title || course.name || "Course";
if (courseName) {
    courseName.textContent = resolvedCourseTitle;
}
document.title = `${lesson.title || "Lesson"} | ${resolvedCourseTitle} | ISSA Academy`;

    moduleExamRequired = course.moduleExamRequired ?? isExcelCourse;

    // Fetch modules only when non-exam course needs Next Module label
    if (!moduleExamRequired) {
        const modulesSnapshot = await getDocs(
            query(collection(db, "modules"), where("courseId", "==", lesson.courseId))
        );

        courseModules = modulesSnapshot.docs.map(docSnap => ({
            ...docSnap.data(),
            id: docSnap.id
        }));

        courseModules.sort((a, b) => Number(a.order) - Number(b.order));
        currentModuleIndex = courseModules.findIndex(m => m.id === lesson.moduleId);
    }

    // 3. Start Video Worker concurrently (fire-and-forget)
    (async () => {
        if (!lesson.videoUrl) return;

        try {
            const currentUser = auth.currentUser;
            if (!currentUser) throw new Error("Session expired.");

            let videoKey = lesson.videoKey || "";
            if (!videoKey) {
                try {
                    const parsedUrl = new URL(lesson.videoUrl);
                    videoKey = decodeURIComponent(parsedUrl.pathname.replace(/^\/+/, ""));
                } catch (_) {}
            }

            lessonVideo.setAttribute("playsinline", "true");
            lessonVideo.setAttribute("webkit-playsinline", "true");

            async function getStreamUrl() {
                const idToken = await currentUser.getIdToken();
                const sessionResponse = await fetch("https://video.issadigitalservices.com/video-session", {
                    method: "POST",
                    credentials: "omit",
                    headers: {
                        "Authorization": `Bearer ${idToken}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ courseId: lesson.courseId, videoKey })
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

            player.off("error");
            player.off("stalled");
            player.off("waiting");
            player.off("playing");
            player.off("ready");
            player.off("loadedmetadata");
            player.off("timeupdate");

            player.on("error", err => {
                console.warn("Video playback error encountered:", err);
            });

            player.on("playing", () => {
                hideLoader();
            });

            player.on("ready", () => {
                const container = player.elements.container;
                if (container && !container.querySelector(".plyr-watermark")) {
                    const watermark = document.createElement("div");
                    watermark.className = "plyr-watermark";
                    watermark.innerHTML = `<img src="../assets/images/Issa-Logo.png" alt="ISSA Logo"><span>ISSA Academy</span>`;
                    container.appendChild(watermark);
                }
                updateDurationUI();
            });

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

    /* ================= APPLY UI DATA & LESSON ORDER ================= */
    if (moduleSnap.exists() && headerModuleTitle) {
        headerModuleTitle.textContent = moduleSnap.data().title;
    }

    lessons = lessonsSnapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }));
    currentIndex = lessons.findIndex(item => item.id === lessonId);
    if (lessonNumber) {
        lessonNumber.textContent = `${currentIndex + 1} of ${lessons.length}`;
    }

    if (currentIndex === 0 && previousLesson) {
        previousLesson.disabled = true;
    }

    /* ================= RESOLVE DIRECT OR BUNDLE ENROLLMENT ================= */
    const completedLessonIds = new Set();
    allProgressSnapshot.forEach(docSnap => {
        if (docSnap.data().completed === true) {
            completedLessonIds.add(docSnap.data().lessonId);
        }
    });

    let activeEnrollment = null;
    if (!enrollmentSnapshot.empty) {
        enrollmentId = enrollmentSnapshot.docs[0].id;
        enrollmentData = enrollmentSnapshot.docs[0].data();
        activeEnrollment = enrollmentData;
    } else {
        const access = await resolveStudentCourseAccess(studentId);
        const bundleGrant = access.grantedByBundle.get(lesson.courseId);
        if (bundleGrant?.enrollment) {
            enrollmentId = bundleGrant.enrollment.id || null;
            enrollmentData = bundleGrant.enrollment;
            activeEnrollment = bundleGrant.enrollment;
        }
    }

    const canWatchAnyLesson = enrollmentSnapshot.docs.some(enrollmentDoc => {
        const data = enrollmentDoc.data();
        return data.approvalStatus === "Approved" &&
            data.allowAllLessons === true &&
            (!("expiresAt" in data) ||
                data.expiresAt?.toMillis() > Date.now());
    }) || Boolean(
        activeEnrollment &&
        activeEnrollment.approvalStatus === "Approved" &&
        activeEnrollment.allowAllLessons === true &&
        (!("expiresAt" in activeEnrollment) ||
            activeEnrollment.expiresAt?.toMillis() > Date.now())
    );

    if (currentIndex > 0 && !canWatchAnyLesson) {
        const previousLessonId = lessons[currentIndex - 1].id;
        if (!completedLessonIds.has(previousLessonId)) {
            showToast("Please complete the previous lesson first.", "warning");
            location.href = `lesson.html?id=${previousLessonId}`;
            return;
        }
    }

    /* ================= ENROLLMENT & COMPLETION STATUS ================= */
    if (enrollmentData) {
        const progress = enrollmentData.progress || 0;
        if (progressPercent) progressPercent.textContent = `${progress}%`;
        if (progressBar) progressBar.style.width = `${progress}%`;
    }

    if (completedLessonIds.has(lessonId)) {
        isCompleted = true;
        if (lessonStatus) {
            lessonStatus.innerHTML = `
                <i class="fa-solid fa-circle-check"></i>
                <div><small>Lesson Status</small><strong>Completed</strong></div>
            `;
            lessonStatus.classList.remove("status-warning");
            lessonStatus.classList.add("status-success");
        }
        if (lessonStatusText) lessonStatusText.textContent = "Completed";
        if (nextLesson) nextLesson.disabled = false;
    }

    updateNextLessonButton();

    if (downloadBtn) {
        if (lesson.practiceFileUrl) {
            downloadBtn.href = lesson.practiceFileUrl;
            downloadBtn.style.display = "inline-flex";
            downloadBtn.setAttribute("download", "");
        } else {
            downloadBtn.style.display = "none";
        }
    }
}

function updateNextLessonButton() {
    if (!nextLesson) return;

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

if (previousLesson) {
    previousLesson.addEventListener("click", () => {
        if (currentIndex <= 0) {
            showToast("This is the first lesson.", "warning");
            return;
        }
        location.href = `lesson.html?id=${lessons[currentIndex - 1].id}`;
    });
}

/* ==========================================================================
   NEXT
   ========================================================================== */

if (nextLesson) {
    nextLesson.addEventListener("click", async () => {
        if (!isCompleted) {
            showToast("Please complete this lesson before continuing.", "warning");
            return;
        }

        try {
            if (currentIndex < lessons.length - 1) {
                location.href = `lesson.html?id=${lessons[currentIndex + 1].id}`;
                return;
            }

            if (moduleExamRequired) {
                const examSnapshot = await getDocs(
                    query(
                        collection(db, "exams"),
                        where("moduleId", "==", lessonData.moduleId),
                        limit(1)
                    )
                );

                if (examSnapshot.empty) {
                    showToast("Module Exam not found.", "error");
                    return;
                }

                location.href = `start-assessment.html?id=${examSnapshot.docs[0].id}&courseId=${lessonData.courseId}`;
                return;
            }

            location.href = `course.html?id=${lessonData.courseId}`;
        } catch (error) {
            console.error("Next lesson error:", error);
            showToast("Unable to continue. Please try again.", "error");
        }
    });
}

/* ==========================================================================
   COMPLETE
   ========================================================================== */

async function completeLesson() {
    if (isCompleted) {
        return;
    }

    try {
        await addDoc(
            collection(db, "lessonProgress"),
            {
                studentId,
                courseId: lessonData.courseId,
                moduleId: lessonData.moduleId,
                lessonId,
                completed: true,
                completedAt: serverTimestamp()
            }
        );

        isCompleted = true;
        if (lessonStatusText) lessonStatusText.textContent = "Completed";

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
            ? Math.round((completedLessonCount / totalLessonCount) * 100)
            : 0;

        if (enrollmentId) {
            await updateDoc(doc(db, "enrollments", enrollmentId), { progress });
        }

        try {
            sessionStorage.removeItem(`issa_my_courses_${studentId}`);
            sessionStorage.removeItem(`issa_course_${studentId}_${lessonData.courseId}`);
        } catch (_) {}

        if (progressPercent) progressPercent.textContent = `${progress}%`;
        if (progressBar) progressBar.style.width = `${progress}%`;

        if (lessonStatus) {
            lessonStatus.innerHTML = `
                <i class="fa-solid fa-circle-check"></i>
                <div>
                    <small>Lesson Status</small>
                    <strong>Completed</strong>
                </div>
            `;
            lessonStatus.classList.remove("status-warning");
            lessonStatus.classList.add("status-success");
        }
        if (lessonStatusText) lessonStatusText.textContent = "Completed";

        if (nextLesson) nextLesson.disabled = false;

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

if (logoutBtn) {
    logoutBtn.addEventListener("click", async event => {
        event.preventDefault();
        await signOut(auth);
        location.href = "login.html";
    });
}

/* ==========================================================================
   LOADER & TOAST HELPERS
   ========================================================================== */

function showLoader() {
    if (loader) loader.classList.remove("hidden");
}

function hideLoader() {
    if (loader) loader.classList.add("hidden");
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
        toast.remove();
    }, 3000);
}