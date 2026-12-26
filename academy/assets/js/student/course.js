"use strict";

/* ==========================================================================
   ISSA Academy
   Student Course (Bundle-Aware, Fast & Cached)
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
    collection,
    query,
    where,
    orderBy,
    limit
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

import {
    resolveStudentCourseAccess,
    getCourseCached,
    getBundleChildIds
} from "../core/bundle-access.js";

/* ==========================================================================
   DOM & CACHE CONFIG
   ========================================================================== */

const courseTitle = document.getElementById("courseTitle");
const bannerTitle = document.getElementById("bannerTitle");
const courseCategory = document.getElementById("courseCategory");
const courseDescription = document.getElementById("courseDescription");
const courseThumbnail = document.getElementById("courseThumbnail");
const lessonCount = document.getElementById("lessonCount");
const progressText = document.getElementById("progressText");
const overallProgress = document.getElementById("overallProgress");
const overallProgressBar = document.getElementById("overallProgressBar");
const moduleCount = document.getElementById("moduleCount");
const lessonCountCard = document.getElementById("lessonCountCard");
const certificateStatus = document.getElementById("certificateStatus");
const moduleList = document.getElementById("moduleList");
const finalExamContainer = document.getElementById("finalExamContainer");
const loader = document.getElementById("pageLoader");
const toastContainer = document.getElementById("toastContainer");
const logoutBtn = document.getElementById("logoutBtn");

const continueLearningCard =
    document.getElementById("continueLearningCard");

const continueLearningTitle =
    document.getElementById("continueLearningTitle");

const continueLearningSubtitle =
    document.getElementById("continueLearningSubtitle");

const COURSE_CACHE_TTL_MS = 60 * 1000;

let unlockedOrder = 1;
let isFinalExamAdminUnlocked = false;

let certificateAvailable = false;
let moduleExamRequired = false;
let finalExamRequired = false;

/* ==========================================================================
   CACHE
   ========================================================================== */

let completedLessons = new Set();

function getCourseCacheKey(studentId, cid) {
    return `issa_course_${studentId}_${cid}`;
}

function readCourseCache(studentId, cid) {
    try {
        const raw = sessionStorage.getItem(getCourseCacheKey(studentId, cid));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || Date.now() - parsed.ts > COURSE_CACHE_TTL_MS) return null;
        return parsed;
    } catch {
        return null;
    }
}

function writeCourseCache(studentId, cid, payload) {
    try {
        sessionStorage.setItem(
            getCourseCacheKey(studentId, cid),
            JSON.stringify({ ts: Date.now(), ...payload })
        );
    } catch {
        // Ignore quota / private-mode errors
    }
}

function applyCachedCourseUI(cached) {
    if (!cached) return;
    if (courseTitle && cached.title) courseTitle.textContent = cached.title;
    if (bannerTitle && cached.title) bannerTitle.textContent = cached.title;
    if (courseCategory) courseCategory.textContent = cached.category || "";
    if (courseDescription) courseDescription.textContent = cached.description || "";
    if (courseThumbnail && cached.thumbnail) courseThumbnail.src = cached.thumbnail;

    if (moduleCount) moduleCount.textContent = cached.moduleCount ?? "0";
    if (lessonCountCard) lessonCountCard.textContent = cached.lessonCount ?? "0";
    if (lessonCount) lessonCount.textContent = cached.lessonCount ?? "0";
    if (progressText) progressText.textContent = cached.progressText ?? "0%";
    if (overallProgress) overallProgress.textContent = cached.progressText ?? "0%";
    if (overallProgressBar) overallProgressBar.style.width = cached.progressWidth ?? "0%";

    const completedEl = document.getElementById("completedLessons");
    const totalEl = document.getElementById("lessonCountProgress");
    if (completedEl) completedEl.textContent = cached.completedLessons ?? "0";
    if (totalEl) totalEl.textContent = cached.lessonCount ?? "0";

    if (certificateStatus && cached.certificateHtml != null) {
        certificateStatus.innerHTML = cached.certificateHtml;
    }

    if (moduleList && cached.moduleHtml != null) {
        moduleList.innerHTML = cached.moduleHtml;
        moduleList.querySelectorAll(".module-header").forEach(header => {
            header.addEventListener("click", () => {
                if (header.nextElementSibling) {
                    header.nextElementSibling.classList.toggle("show");
                }
            });
        });
    }

    if (finalExamContainer && cached.finalExamHtml != null) {
        finalExamContainer.innerHTML = cached.finalExamHtml;
        finalExamContainer.style.display = cached.finalExamHtml ? "" : "none";
    }

    if (
        cached.nextLearningTarget &&
        continueLearningCard &&
        continueLearningTitle &&
        continueLearningSubtitle
    ) {
        continueLearningCard.href = cached.nextLearningTarget.url;
        continueLearningTitle.textContent = cached.nextLearningTarget.title;
        continueLearningSubtitle.textContent = cached.nextLearningTarget.subtitle;
        continueLearningCard.style.display = "flex";
    }
}

/* ==========================================================================
   URL
   ========================================================================== */

const params = new URLSearchParams(location.search);
const courseId = params.get("id");

if (!courseId) {
    showToast("No course selected.", "error");
    setTimeout(() => {
        location.href = "my-courses.html";
    }, 1500);
}

/* ==========================================================================
   AUTH
   ========================================================================== */

onAuthStateChanged(auth, async user => {
    if (!user) {
        location.replace("login.html");
        return;
    }

    const cached = courseId ? readCourseCache(user.uid, courseId) : null;
    if (cached) {
        applyCachedCourseUI(cached);
    } else {
        showLoader();
    }

    try {
        await loadCourse(user.uid, { background: Boolean(cached) });
    } catch (error) {
        console.error("Failed to load course:", error);
        if (!cached) {
            showToast("Failed to load course details.", "error");
        }
    } finally {
        hideLoader();
    }
});

/* ==========================================================================
   LOAD COURSE
   ========================================================================== */

async function loadCourse(studentId, { background = false } = {}) {
    const isExcelCourse =
        courseId === "microsoft-excel-mastery-basic-to-advanced";

    const [courseDoc, directEnrollmentSnap] = await Promise.all([
        getCourseCached(courseId),
        getDocs(query(
            collection(db, "enrollments"),
            where("studentId", "==", studentId),
            where("courseId", "==", courseId),
            where("approvalStatus", "==", "Approved"),
            limit(1)
        ))
    ]);

    if (!courseDoc) {
        if (!background) showToast("Course not found.", "error");
        return;
    }

    const course = courseDoc;
    const bundleChildren = getBundleChildIds(course);
    const isBundleCourse = course.isBundle === true || bundleChildren.length > 0;

    certificateAvailable = course.certificate ?? isExcelCourse;
    moduleExamRequired = course.moduleExamRequired ?? isExcelCourse;
    finalExamRequired = course.finalExamRequired ?? isExcelCourse;
    isFinalExamAdminUnlocked = course.isFinalExamUnlocked === true;

    const thumbSrc = course.thumbnail || "../assets/images/courses/excel-masterclass.jpg";

    if (courseTitle) courseTitle.textContent = course.title;
    if (bannerTitle) bannerTitle.textContent = course.title;
    if (courseCategory) courseCategory.textContent = course.category || "";
    if (courseDescription) courseDescription.textContent = course.description || "";
    if (courseThumbnail) courseThumbnail.src = thumbSrc;

    let activeEnrollment = null;
    if (!directEnrollmentSnap.empty) {
        const docSnap = directEnrollmentSnap.docs[0];
        activeEnrollment = { id: docSnap.id, ...docSnap.data() };
    } else {
        const access = await resolveStudentCourseAccess(studentId);
        activeEnrollment =
            access.directEnrollments.get(courseId) ||
            access.grantedByBundle.get(courseId)?.enrollment ||
            null;
    }

    if (!activeEnrollment) {
        showToast("You are not enrolled in this course.", "error");
        setTimeout(() => {
            location.href = "my-courses.html";
        }, 1500);
        return;
    }

    if (isBundleCourse) {
        await renderBundleCourses(studentId, bundleChildren, {
            title: course.title,
            category: course.category || "",
            description: course.description || "",
            thumbnail: thumbSrc
        });
        return;
    }

    const moduleProgressPromise = moduleExamRequired
        ? getCountFromServer(query(
            collection(db, "moduleProgress"),
            where("studentId", "==", studentId),
            where("courseId", "==", courseId)
        ))
        : Promise.resolve(null);

    const certPromise = certificateAvailable
        ? loadCertificateStatus(studentId)
        : Promise.resolve().then(() => {
            const titleEl = document.getElementById("certificateCardTitle");
            const iconEl = document.getElementById("certificateCardIcon");
            if (titleEl) titleEl.textContent = "Completed Lessons";
            if (iconEl) iconEl.className = "fa-solid fa-circle-check";
            if (certificateStatus) certificateStatus.textContent = "0 / 0";
        });

    const canWatchAnyLesson =
        activeEnrollment.allowAllLessons === true &&
        (!("expiresAt" in activeEnrollment) ||
            activeEnrollment.expiresAt?.toMillis() > Date.now());

    const [moduleProgressSnap, moduleResult] = await Promise.all([
        moduleProgressPromise,
        loadModules(canWatchAnyLesson)
    ]);

    if (moduleProgressSnap) {
        unlockedOrder = moduleProgressSnap.data().count + 1;
    }

    await certPromise;

    writeCourseCache(studentId, courseId, {
        title: course.title,
        category: course.category || "",
        description: course.description || "",
        thumbnail: thumbSrc,
        moduleCount: moduleResult?.moduleCount ?? "0",
        lessonCount: moduleResult?.lessonCount ?? "0",
        completedLessons: moduleResult?.completedLessons ?? "0",
        progressText: moduleResult?.progressText ?? "0%",
        progressWidth: moduleResult?.progressWidth ?? "0%",
        certificateHtml: certificateStatus ? certificateStatus.innerHTML : "",
        moduleHtml: moduleList ? moduleList.innerHTML : "",
        finalExamHtml: finalExamContainer ? finalExamContainer.innerHTML : "",
        nextLearningTarget: moduleResult?.nextLearningTarget ?? null
    });
}

/* ==========================================================================
   RENDER BUNDLE COURSES (PARALLELIZED)
   ========================================================================== */

async function renderBundleCourses(studentId, childCourseIds, meta = {}) {
    moduleList.innerHTML = "";

    if (continueLearningCard) continueLearningCard.style.display = "none";
    if (finalExamContainer) {
        finalExamContainer.innerHTML = "";
        finalExamContainer.style.display = "none";
    }

    const certTitle = document.getElementById("certificateCardTitle");
    const certIcon = document.getElementById("certificateCardIcon");
    if (certTitle) certTitle.textContent = "Completed Lessons";
    if (certIcon) certIcon.className = "fa-solid fa-circle-check";

    if (!childCourseIds.length) {
        moduleList.innerHTML = "<h3>No courses linked to this bundle yet.</h3>";
        if (moduleCount) moduleCount.textContent = "0";
        if (lessonCountCard) lessonCountCard.textContent = "0";
        if (lessonCount) lessonCount.textContent = "0";
        if (certificateStatus) certificateStatus.textContent = "0 / 0";
        return;
    }

    const childResults = await Promise.all(
        childCourseIds.map(async childId => {
            const [childCourse, lessonsSnap, completedSnap] = await Promise.all([
                getCourseCached(childId),
                getDocs(query(collection(db, "lessons"), where("courseId", "==", childId))),
                getDocs(
                    query(
                        collection(db, "lessonProgress"),
                        where("studentId", "==", studentId),
                        where("courseId", "==", childId),
                        where("completed", "==", true)
                    )
                )
            ]);
            return { childId, childCourse, lessonsSnap, completedSnap };
        })
    );

    let totalLessonsAll = 0;
    let totalCompletedAll = 0;
    let cardsHTML = "";

    for (const { childId, childCourse, lessonsSnap, completedSnap } of childResults) {
        if (!childCourse) continue;

        const lessonsTotal = lessonsSnap.size;
        const completedTotal = completedSnap.size;
        const pct = lessonsTotal > 0
            ? Math.round((completedTotal / lessonsTotal) * 100)
            : 0;

        totalLessonsAll += lessonsTotal;
        totalCompletedAll += completedTotal;

        cardsHTML += `
            <div class="module-card">
                <div class="module-header" style="cursor: default;">
                    <div>
                        <div class="module-title">${childCourse.title || childId}</div>
                        <small style="color:#6b7280;">${completedTotal} / ${lessonsTotal} lessons completed (${pct}%)</small>
                    </div>
                    <a href="course.html?id=${childId}" class="assessment-btn">Open Course</a>
                </div>
            </div>
        `;
    }

    moduleList.innerHTML = cardsHTML;

    if (moduleCount) moduleCount.textContent = String(childCourseIds.length);
    if (lessonCountCard) lessonCountCard.textContent = String(totalLessonsAll);
    if (lessonCount) lessonCount.textContent = String(totalLessonsAll);

    const overallPct = totalLessonsAll > 0
        ? Math.round((totalCompletedAll / totalLessonsAll) * 100)
        : 0;

    if (progressText) progressText.textContent = `${overallPct}%`;
    if (overallProgress) overallProgress.textContent = `${overallPct}%`;
    if (overallProgressBar) overallProgressBar.style.width = `${overallPct}%`;
    if (certificateStatus) certificateStatus.textContent = `${totalCompletedAll} / ${totalLessonsAll}`;

    const completedEl = document.getElementById("completedLessons");
    const totalEl = document.getElementById("lessonCountProgress");
    if (completedEl) completedEl.textContent = String(totalCompletedAll);
    if (totalEl) totalEl.textContent = String(totalLessonsAll);

    writeCourseCache(studentId, courseId, {
        ...meta,
        moduleCount: String(childCourseIds.length),
        lessonCount: String(totalLessonsAll),
        completedLessons: String(totalCompletedAll),
        progressText: `${overallPct}%`,
        progressWidth: `${overallPct}%`,
        certificateHtml: `${totalCompletedAll} / ${totalLessonsAll}`,
        moduleHtml: cardsHTML,
        finalExamHtml: "",
        nextLearningTarget: null
    });
}

/* ==========================================================================
   MODULE EXAM HELPER
   ========================================================================== */

function isModuleExamRequired(moduleData) {
    if (!moduleExamRequired) return false;
    return moduleData?.examRequired !== false;
}

/* ==========================================================================
   LOAD MODULES (BULK FETCHED FOR INSTANT LOADING)
   ========================================================================== */

async function loadModules(canWatchAnyLesson = false) {
    const requiresExams = moduleExamRequired || finalExamRequired;

    const [
        lessonProgressSnapshot,
        moduleSnapshot,
        allLessonsSnapshot,
        allExamsSnapshot,
        allAttemptsSnapshot
    ] = await Promise.all([
        getDocs(query(
            collection(db, "lessonProgress"),
            where("studentId", "==", auth.currentUser.uid),
            where("courseId", "==", courseId)
        )),
        getDocs(query(
            collection(db, "modules"),
            where("courseId", "==", courseId),
            orderBy("order")
        )),
        getDocs(query(
            collection(db, "lessons"),
            where("courseId", "==", courseId),
            orderBy("order")
        )),
        requiresExams
            ? getDocs(query(collection(db, "exams"), where("courseId", "==", courseId)))
            : Promise.resolve([]),
        requiresExams
            ? getDocs(query(
                collection(db, "examAttempts"),
                where("studentId", "==", auth.currentUser.uid),
                where("passed", "==", true)
            ))
            : Promise.resolve([])
    ]);

    completedLessons.clear();
    lessonProgressSnapshot.forEach(docSnap => {
        if (docSnap.data().completed) completedLessons.add(docSnap.data().lessonId);
    });

    const passedExamIds = new Set();
    const passedExamData = {};
    allAttemptsSnapshot.forEach(docSnap => {
        const data = docSnap.data();
        passedExamIds.add(data.examId);
        passedExamData[data.examId] = data;
    });

    const totalModules = moduleSnapshot.size;
    if (moduleSnapshot.empty) {
        moduleList.innerHTML = "<h3>No modules found.</h3>";
        if (moduleCount) moduleCount.textContent = "0";
        if (lessonCountCard) lessonCountCard.textContent = "0";
        return { moduleCount: "0", lessonCount: "0", completedLessons: "0", progressText: "0%", progressWidth: "0%" };
    }

    const lessonsByModule = {};
    allLessonsSnapshot.forEach(docSnap => {
        const lesson = { id: docSnap.id, ...docSnap.data() };
        if (!lessonsByModule[lesson.moduleId]) lessonsByModule[lesson.moduleId] = [];
        lessonsByModule[lesson.moduleId].push(lesson);
    });

    const examsByModule = {};
    allExamsSnapshot.forEach(docSnap => {
        const exam = { id: docSnap.id, ...docSnap.data() };
        if (exam.moduleId) examsByModule[exam.moduleId] = exam;
    });

    let highestPassedOrder = 0;
    moduleSnapshot.docs.forEach(moduleDoc => {
        const mod = moduleDoc.data();
        const modExam = examsByModule[moduleDoc.id];
        if (modExam && passedExamIds.has(modExam.id)) {
            const ord = Number(mod.order) || 0;
            if (ord > highestPassedOrder) highestPassedOrder = ord;
        }
    });

    const effectiveUnlockedOrder = Math.max(unlockedOrder, highestPassedOrder + 1);

    let totalLessonsCount = 0;
    let modulesHTML = "";
    let previousModulesCompleted = true;
    let nextLearningTarget = null;
    let lastCompletedLesson = null;
    let firstUnlockedLesson = null;
    let firstCourseLesson = null;

    if (continueLearningCard) continueLearningCard.style.display = "none";

    moduleSnapshot.docs.forEach(moduleDoc => {
        const module = moduleDoc.data();
        const thisModuleNeedsExam = isModuleExamRequired(module);

        const moduleLessons = lessonsByModule[moduleDoc.id] || [];
        const exam = thisModuleNeedsExam ? examsByModule[moduleDoc.id] : null;

        const hasCompletedInModule = moduleLessons.some(lesson => completedLessons.has(lesson.id));

        const locked = moduleExamRequired
            ? (Number(module.order) || 0) > effectiveUnlockedOrder
            : (!previousModulesCompleted && !hasCompletedInModule);

        const moduleCompleted =
            moduleLessons.length > 0 &&
            moduleLessons.every(lesson => completedLessons.has(lesson.id));

        if (!moduleExamRequired) {
            previousModulesCompleted = previousModulesCompleted && moduleCompleted;
        }

        totalLessonsCount += moduleLessons.length;

        let lessonsHTML = "";
        let examHTML = "";

        if (locked && !canWatchAnyLesson) {
            moduleLessons.forEach(lesson => {
                if (!firstCourseLesson) {
                    firstCourseLesson = {
                        url: `lesson.html?id=${lesson.id}`,
                        title: completedLessons.size === 0 ? "Start Learning" : "Continue Learning",
                        subtitle: `Up next: ${lesson.title}`
                    };
                }
                lessonsHTML += `
                    <a href="#" class="lesson-item locked">
                        <div class="lesson-info"><i class="fa-solid fa-lock"></i><span>${lesson.title}</span></div>
                        <span class="lesson-lock">Locked</span>
                    </a>`;
            });
            examHTML = thisModuleNeedsExam ? `
                <div class="assessment-card locked">
                    <div class="assessment-icon"><i class="fa-solid fa-lock"></i></div>
                    <div class="assessment-content">
                        <h4>Module Exam</h4>
                        <p>Complete the previous Module Exam to unlock this module.</p>
                    </div>
                    <div class="assessment-btn disabled">Locked</div>
                </div>` : "";
        } else {
            moduleLessons.forEach((lesson, index) => {
                const lessonLocked =
                    !canWatchAnyLesson &&
                    !completedLessons.has(lesson.id) &&
                    index > 0 &&
                    !completedLessons.has(moduleLessons[index - 1].id);

                if (!firstCourseLesson) {
                    firstCourseLesson = {
                        url: `lesson.html?id=${lesson.id}`,
                        title: completedLessons.size === 0 ? "Start Learning" : "Continue Learning",
                        subtitle: `Up next: ${lesson.title}`
                    };
                }

                if (!lessonLocked && !firstUnlockedLesson) {
                    firstUnlockedLesson = {
                        url: `lesson.html?id=${lesson.id}`,
                        title: "Continue Learning",
                        subtitle: `Last opened / available: ${lesson.title}`
                    };
                }

                if (completedLessons.has(lesson.id)) {
                    lastCompletedLesson = {
                        url: `lesson.html?id=${lesson.id}`,
                        title: "Continue Learning",
                        subtitle: `Last completed: ${lesson.title}`
                    };
                }

                if (!nextLearningTarget && !lessonLocked && !completedLessons.has(lesson.id)) {
                    nextLearningTarget = {
                        url: `lesson.html?id=${lesson.id}`,
                        title: completedLessons.size === 0 ? "Start Learning" : "Continue Learning",
                        subtitle: `Up next: ${lesson.title}`
                    };
                }

                lessonsHTML += `
                    <a href="${lessonLocked ? "#" : `lesson.html?id=${lesson.id}`}" class="lesson-item ${lessonLocked ? "locked" : ""}">
                        <div class="lesson-info">
                            <i class="fa-solid ${lessonLocked ? "fa-lock" : "fa-circle-play"}"></i>
                            <span>${lesson.title}</span>
                        </div>
                        ${lessonLocked ? '<span class="lesson-lock">Locked</span>' : '<i class="fa-solid fa-chevron-right"></i>'}
                    </a>`;
            });

            const allLessonsCompleted =
                moduleLessons.length > 0 &&
                moduleLessons.every(lesson => completedLessons.has(lesson.id));

            if (exam) {
                if (!locked && passedExamIds.has(exam.id)) {
                    const attempt = passedExamData[exam.id];
                    examHTML = `
                        <div class="assessment-card passed">
                            <div class="assessment-icon"><i class="fa-solid fa-circle-check"></i></div>
                            <div class="assessment-content">
                                <h4>${exam.title}</h4>
                                <p>
                                    Score: ${attempt.score}/${attempt.totalMarks} (${attempt.percentage}%)
                                    <br>
                                    <strong style="color:#16a34a;">✅ Passed</strong>
                                </p>
                            </div>
                            <a
                                href="exam-result.html?id=${exam.id}&score=${attempt.score}&total=${attempt.totalMarks}&percentage=${attempt.percentage}&passed=true"
                                class="assessment-btn">
                                <i class="fa-solid fa-eye"></i>
                                Review Answers
                            </a>
                        </div>`;
                } else if (!locked && allLessonsCompleted) {
                    if (!nextLearningTarget) {
                        nextLearningTarget = {
                            url: `start-assessment.html?id=${exam.id}&courseId=${courseId}`,
                            title: "Continue Learning",
                            subtitle: `Up next: ${exam.title || "Module Exam"}`
                        };
                    }
                    examHTML = `
                        <div class="assessment-card">
                            <div class="assessment-icon"><i class="fa-solid fa-file-circle-question"></i></div>
                            <div class="assessment-content">
                                <h4>${exam.title}</h4>
                                <p>Complete this Exam to unlock the next Module.</p>
                            </div>
                            <a href="start-assessment.html?id=${exam.id}&courseId=${courseId}" class="assessment-btn">Start Exam</a>
                        </div>`;
                } else {
                    examHTML = `
                        <div class="assessment-card locked">
                            <div class="assessment-icon"><i class="fa-solid fa-lock"></i></div>
                            <div class="assessment-content"><h4>Module Exam</h4><p>Complete all lessons to unlock this Exam.</p></div>
                            <div class="assessment-btn disabled">Locked</div>
                        </div>`;
                }
            }
        }

        modulesHTML += `
            <div class="module-card">
                <div class="module-header">
                    <div class="module-title">
                        ${module.order}. ${module.title}
                        ${locked && !canWatchAnyLesson ? '<span class="module-lock"><i class="fa-solid fa-lock"></i> Locked</span>' : ""}
                    </div>
                    <i class="fa-solid fa-chevron-down"></i>
                </div>
                <div class="lesson-list show">
                    ${lessonsHTML}
                    ${examHTML}
                </div>
            </div>`;
    });

    moduleList.innerHTML = modulesHTML;

    const completedLessonCount = lessonProgressSnapshot.docs.filter(
        docSnap => docSnap.data().completed === true
    ).length;

    const percentage = totalLessonsCount > 0
        ? Math.round((completedLessonCount / totalLessonsCount) * 100)
        : 0;

    if (moduleCount) moduleCount.textContent = totalModules;
    if (lessonCountCard) lessonCountCard.textContent = totalLessonsCount;
    if (lessonCount) lessonCount.textContent = totalLessonsCount;
    if (progressText) progressText.textContent = `${percentage}%`;
    if (overallProgress) overallProgress.textContent = `${percentage}%`;
    if (overallProgressBar) overallProgressBar.style.width = `${percentage}%`;

    const completedEl = document.getElementById("completedLessons");
    const totalEl = document.getElementById("lessonCountProgress");
    if (completedEl) completedEl.textContent = completedLessonCount;
    if (totalEl) totalEl.textContent = totalLessonsCount;

    if (!certificateAvailable && certificateStatus) {
        certificateStatus.textContent = `${completedLessonCount} / ${totalLessonsCount}`;
    }

    moduleList.querySelectorAll(".module-header").forEach(header => {
        header.addEventListener("click", () => {
            if (header.nextElementSibling) {
                header.nextElementSibling.classList.toggle("show");
            }
        });
    });

    if (finalExamRequired) {
        await loadFinalExam(moduleSnapshot, allExamsSnapshot, allAttemptsSnapshot);
    } else if (finalExamContainer) {
        finalExamContainer.innerHTML = "";
        finalExamContainer.style.display = "none";
    }

    if (!nextLearningTarget && finalExamRequired && finalExamContainer) {
        const finalExamLink = finalExamContainer.querySelector(
            'a.assessment-btn[href^="start-assessment.html"]'
        );
        if (finalExamLink) {
            nextLearningTarget = {
                url: finalExamLink.getAttribute("href"),
                title: "Continue Learning",
                subtitle: "Up next: Final Exam"
            };
        }
    }

    if (!nextLearningTarget) {
        nextLearningTarget = lastCompletedLesson || firstUnlockedLesson || firstCourseLesson;
    }

    if (
        nextLearningTarget &&
        continueLearningCard &&
        continueLearningTitle &&
        continueLearningSubtitle
    ) {
        continueLearningCard.href = nextLearningTarget.url;
        continueLearningTitle.textContent = nextLearningTarget.title;
        continueLearningSubtitle.textContent = nextLearningTarget.subtitle;
        continueLearningCard.style.display = "flex";
    }

    return {
        moduleCount: String(totalModules),
        lessonCount: String(totalLessonsCount),
        completedLessons: String(completedLessonCount),
        progressText: `${percentage}%`,
        progressWidth: `${percentage}%`,
        nextLearningTarget
    };
}

async function loadCertificateStatus(studentId) {
    const snapshot = await getDocs(
        query(
            collection(db, "certificates"),
            where("studentId", "==", studentId),
            where("courseId", "==", courseId),
            limit(1)
        )
    );

    if (!certificateStatus) return;

    if (snapshot.empty) {
        certificateStatus.textContent = "Locked";
        return;
    }

    certificateStatus.innerHTML = `
        <a href="certificate-view.html?courseId=${courseId}">
            View Certificate
        </a>
    `;
}

/* ==========================================================================
   LOAD FINAL EXAM
   ========================================================================== */

async function loadFinalExam(
    moduleSnapshot,
    allExamsSnapshot,
    allAttemptsSnapshot
) {
    if (!finalExamContainer) return;
    finalExamContainer.innerHTML = "";

    const finalExamDoc = allExamsSnapshot.docs.find(
        examDoc => examDoc.data().type === "final"
    );

    if (!finalExamDoc) return;

    const finalExam = finalExamDoc.data();

    const passedExamIds = new Set(
        allAttemptsSnapshot.docs.map(attemptDoc => attemptDoc.data().examId)
    );

    const modulesCompleted = moduleSnapshot.docs.every(moduleDoc => {
        const moduleData = moduleDoc.data();
        if (!isModuleExamRequired(moduleData)) return true;

        const examDoc = allExamsSnapshot.docs.find(examDoc => {
            const exam = examDoc.data();
            return exam.moduleId === moduleDoc.id && exam.type === "module";
        });
        return examDoc ? passedExamIds.has(examDoc.id) : false;
    });

    const finalAttemptDoc = allAttemptsSnapshot.docs.find(
        attemptDoc => attemptDoc.data().examId === finalExamDoc.id
    );

    const canTakeOrShowFinal = modulesCompleted || isFinalExamAdminUnlocked;

    if (finalAttemptDoc && canTakeOrShowFinal) {
        const attempt = finalAttemptDoc.data();
        finalExamContainer.innerHTML = `
            <div class="assessment-card passed">
                <div class="assessment-icon"><i class="fa-solid fa-graduation-cap"></i></div>
                <div class="assessment-content">
                    <h4>${finalExam.title}</h4>
                    <p>
                        Score: ${attempt.score}/${attempt.totalMarks} (${attempt.percentage}%)
                        <br>
                        <strong style="color:#16a34a;">✅ Final Exam Passed</strong>
                    </p>
                </div>
            </div>
        `;
        return;
    }

    if (canTakeOrShowFinal) {
        finalExamContainer.innerHTML = `
            <div class="assessment-card">
                <div class="assessment-icon"><i class="fa-solid fa-graduation-cap"></i></div>
                <div class="assessment-content">
                    <h4>${finalExam.title}</h4>
                    <p>Complete the Final Exam to complete your course.</p>
                </div>
                <a href="start-assessment.html?id=${finalExamDoc.id}&courseId=${courseId}" class="assessment-btn">
                    Start Final Exam
                </a>
            </div>
        `;
    } else {
        finalExamContainer.innerHTML = `
            <div class="assessment-card locked">
                <div class="assessment-icon"><i class="fa-solid fa-lock"></i></div>
                <div class="assessment-content">
                    <h4>Final Certification Exam</h4>
                    <p>Complete all Module Exams to unlock the Final Exam.</p>
                </div>
                <div class="assessment-btn disabled">Locked</div>
            </div>
        `;
    }
}

/* ==========================================================================
   LOGOUT & HELPERS
   ========================================================================== */

if (logoutBtn) {
    logoutBtn.addEventListener("click", async event => {
        event.preventDefault();
        await signOut(auth);
        location.href = "login.html";
    });
}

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
    requestAnimationFrame(() => toast.classList.add("show"));
    setTimeout(() => toast.remove(), 3000);
}