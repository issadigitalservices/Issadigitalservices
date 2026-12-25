"use strict";

/* ==========================================================================
   ISSA Academy
   Student Dashboard (Fast, Cached, Optimized & Bundle-Aware)
   Version : 2.4
   ========================================================================== */

import { db } from "../core/firebase-config.js";

import {
    showLoader,
    hideLoader
} from "../core/loader.js";

import {
    requireStudent,
    logoutUser
} from "../core/auth-manager.js";

import {
    createCourseCard
} from "../core/course-card.js";

import {
    resolveStudentCourseAccess,
    getCourseCached
} from "../core/bundle-access.js";

import {
    doc,
    getDoc,
    collection,
    getDocs,
    getCountFromServer,
    query,
    where
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

/* ==========================================================================
   DOM ELEMENTS
   ========================================================================== */

const studentName = document.getElementById("studentName");

const totalCourses = document.getElementById("totalCourses");
const totalCertificates = document.getElementById("totalCertificates");
const courseProgress = document.getElementById("courseProgress");

const coursesGrid = document.getElementById("coursesGrid");

const myCoursesSection =
    document.getElementById("myCoursesSection");

const exploreCoursesSection =
    document.getElementById("exploreCoursesSection");

const exploreCoursesGrid =
    document.getElementById("exploreCoursesGrid");

const exploreSectionTitle =
    document.getElementById("exploreSectionTitle");

const WORD_COURSE_ID =
    "ms-word-basic-to-advanced";

const COMBO_COURSE_IDS = new Set([
    "microsoft-excel-mastery-basic-to-advanced",
    "career-development-mastery"
]);

const emptyCourses = document.getElementById("emptyCourses");
const viewAllCoursesWrapper = document.getElementById("viewAllCoursesWrapper");

const logoutBtn = document.getElementById("logoutBtn");
const toastContainer = document.getElementById("toastContainer");

const sidebar = document.getElementById("sidebar");
const sidebarOverlay = document.getElementById("sidebarOverlay");
const sidebarClose = document.getElementById("sidebarClose");
const menuToggle = document.getElementById("menu-toggle");

const DASHBOARD_CACHE_TTL_MS = 60 * 1000;

/* ==========================================================================
   GLOBAL VARIABLES
   ========================================================================== */

let currentStudent = null;
let enrollments = [];

/* ==========================================================================
   SESSION CACHE (STALE-WHILE-REVALIDATE)
   ========================================================================== */

function getDashboardCacheKey(uid) {
    return `issa_dashboard_${uid}`;
}

function readDashboardCache(uid) {
    try {
        const raw = sessionStorage.getItem(getDashboardCacheKey(uid));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || Date.now() - parsed.ts > DASHBOARD_CACHE_TTL_MS) return null;
        return parsed;
    } catch {
        return null;
    }
}

function writeDashboardCache(uid, payload) {
    try {
        sessionStorage.setItem(
            getDashboardCacheKey(uid),
            JSON.stringify({ ts: Date.now(), ...payload })
        );
    } catch {
        // Ignore storage quota or private-mode errors
    }
}

function clearDashboardCache(uid) {
    if (!uid) return;
    try {
        sessionStorage.removeItem(getDashboardCacheKey(uid));
        sessionStorage.removeItem(`issa_my_courses_${uid}`);
    } catch {
        // Ignore
    }
}

function applyDashboardCache(cached) {
    if (!cached) return;

    if (studentName && cached.studentName) {
        studentName.textContent = cached.studentName;
    }
    if (totalCourses) totalCourses.textContent = cached.totalCourses ?? "0";
    if (totalCertificates) totalCertificates.textContent = cached.totalCertificates ?? "0";
    if (courseProgress) courseProgress.textContent = cached.courseProgress ?? "0%";

    if (coursesGrid && typeof cached.coursesHtml === "string") {
        coursesGrid.innerHTML = cached.coursesHtml;
    }

    if (myCoursesSection) {
        myCoursesSection.classList.toggle("hidden", !cached.hasVisibleCourses);
    }
    if (viewAllCoursesWrapper) {
        viewAllCoursesWrapper.classList.remove("hidden");
    }
    if (emptyCourses) {
        emptyCourses.classList.add("hidden");
    }

    if (exploreSectionTitle && cached.exploreTitle) {
        exploreSectionTitle.textContent = cached.exploreTitle;
    }
    if (exploreCoursesGrid && typeof cached.exploreHtml === "string") {
        exploreCoursesGrid.innerHTML = cached.exploreHtml;
    }
    if (exploreCoursesSection) {
        exploreCoursesSection.classList.toggle("hidden", !cached.hasExploreCourses);
    }
}

/* ==========================================================================
   INITIALIZATION
   ========================================================================== */

document.addEventListener("DOMContentLoaded", initializeDashboard);

async function initializeDashboard() {
    let user = null;
    let cached = null;

    try {
        user = await requireStudent();
        if (!user) {
            return;
        }

        currentStudent = user;
        cached = readDashboardCache(user.uid);

        if (cached) {
            applyDashboardCache(cached);
        } else {
            showLoader();
        }

        const [profileName, enrollmentSummary] = await Promise.all([
            loadStudent(user.uid),
            loadEnrollments(user.uid, { background: Boolean(cached) })
        ]);

        writeDashboardCache(user.uid, {
            studentName: profileName || studentName?.textContent || "Student",
            totalCourses: totalCourses?.textContent ?? "0",
            totalCertificates: totalCertificates?.textContent ?? "0",
            courseProgress: courseProgress?.textContent ?? "0%",
            coursesHtml: coursesGrid?.innerHTML ?? "",
            hasVisibleCourses: Boolean(enrollmentSummary?.hasVisibleCourses),
            exploreTitle: exploreSectionTitle?.textContent ?? "Explore More Courses",
            exploreHtml: exploreCoursesGrid?.innerHTML ?? "",
            hasExploreCourses: Boolean(enrollmentSummary?.hasExploreCourses)
        });
    } catch (error) {
        console.error("Dashboard initialization failed:", error);
        if (!cached) {
            showToast("Unable to load dashboard.", "error");
        }
    } finally {
        hideLoader();
    }
}

/* ==========================================================================
   STUDENT PROFILE
   ========================================================================== */

async function loadStudent(uid) {
    try {
        const snap = await getDoc(doc(db, "students", uid));
        const name = snap.exists() ? (snap.data().name || "Student") : "Student";
        if (studentName) {
            studentName.textContent = name;
        }
        return name;
    } catch (error) {
        console.error("Unable to load student profile:", error);
        return studentName?.textContent || "Student";
    }
}

/* ==========================================================================
   ENROLLMENTS & COURSES (BATCHED COUNTS + BUNDLE EXPANSION)
   ========================================================================== */

async function loadEnrollments(uid, { background = false } = {}) {
    try {
        const [
            allEnrollmentSnapshot,
            access,
            allCoursesSnap,
            allModulesSnap,
            allLessonsSnap,
            completedProgressSnap,
            certificateSnapshot
        ] = await Promise.all([
            getDocs(query(collection(db, "enrollments"), where("studentId", "==", uid))),
            resolveStudentCourseAccess(uid),
            getDocs(collection(db, "courses")),
            getDocs(collection(db, "modules")),
            getDocs(collection(db, "lessons")),
            getDocs(
                query(
                    collection(db, "lessonProgress"),
                    where("studentId", "==", uid),
                    where("completed", "==", true)
                )
            ),
            getCountFromServer(query(collection(db, "certificates"), where("studentId", "==", uid)))
        ]);

        const bundleCourseIds = access.bundleCourseIds ?? new Set();

        const courseMap = new Map();
        allCoursesSnap.forEach(docSnap => {
            courseMap.set(docSnap.id, { id: docSnap.id, ...docSnap.data() });
        });

        // Map counts in memory to avoid N+1 Firestore count queries
        const moduleCounts = new Map();
        allModulesSnap.forEach(docSnap => {
            const cid = docSnap.data().courseId;
            if (cid) moduleCounts.set(cid, (moduleCounts.get(cid) || 0) + 1);
        });

        const lessonCounts = new Map();
        allLessonsSnap.forEach(docSnap => {
            const cid = docSnap.data().courseId;
            if (cid) lessonCounts.set(cid, (lessonCounts.get(cid) || 0) + 1);
        });

        const completedCounts = new Map();
        completedProgressSnap.forEach(docSnap => {
            const cid = docSnap.data().courseId;
            if (cid) completedCounts.set(cid, (completedCounts.get(cid) || 0) + 1);
        });

        const approvedDocs = allEnrollmentSnapshot.docs.filter(
            enrollmentDoc => enrollmentDoc.data().approvalStatus === "Approved"
        );
        enrollments = approvedDocs;

        const allStudentEnrollments = allEnrollmentSnapshot.docs.map(item => item.data());
        renderPaymentReminder(allStudentEnrollments);

        if (totalCertificates) {
            totalCertificates.textContent = String(certificateSnapshot.data().count);
        }

        const courseIdsToShow = new Set([
            ...[...access.directEnrollments.keys()].filter(id => !bundleCourseIds.has(id)),
            ...access.grantedByBundle.keys()
        ]);

        if (courseIdsToShow.size === 0) {
            if (totalCourses) totalCourses.textContent = "0";
            if (courseProgress) courseProgress.textContent = "0%";
            if (!background && coursesGrid) coursesGrid.innerHTML = "";

            emptyCourses?.classList.add("hidden");
            viewAllCoursesWrapper?.classList.remove("hidden");
            myCoursesSection?.classList.add("hidden");

            const hasExploreCourses = await loadCourseCatalog(
                allStudentEnrollments,
                courseIdsToShow,
                bundleCourseIds,
                moduleCounts,
                lessonCounts,
                allCoursesSnap
            );

            return { hasVisibleCourses: false, hasExploreCourses };
        }

        emptyCourses?.classList.add("hidden");
        viewAllCoursesWrapper?.classList.remove("hidden");

        const cardResults = await Promise.all(
            [...courseIdsToShow].map(async courseId => {
                const directEnrollment = access.directEnrollments.get(courseId);
                const bundleGrant = access.grantedByBundle.get(courseId);
                const enrollment = directEnrollment || bundleGrant?.enrollment || {};

                const courseDoc = courseMap.get(courseId) || await getCourseCached(courseId);
                if (!courseDoc || courseDoc.isBundle || bundleCourseIds.has(courseId)) {
                    return { html: "", progress: 0, included: false };
                }

                const totalMods = moduleCounts.get(courseId) || 0;
                const totalLess = lessonCounts.get(courseId) || 0;
                const completedLess = completedCounts.get(courseId) || 0;

                const calculatedProgress = totalLess > 0
                    ? Math.round((completedLess / totalLess) * 100)
                    : 0;

                const course = {
                    ...courseDoc,
                    totalModules: totalMods,
                    totalLessons: totalLess
                };

                let cardHTML = createCourseCard(course, {
                    mode: "dashboard",
                    progress: calculatedProgress,
                    completedLessons: completedLess
                });

                if (courseId === WORD_COURSE_ID && enrollment.enrollmentType === "Free Bonus") {
                    cardHTML = cardHTML.replace(
                        '<div class="course-body">',
                        `<div class="course-body">
                            <div class="dashboard-free-bonus-label">
                                <i class="fa-solid fa-gift"></i>
                                Free Bonus Course
                            </div>`
                    );
                } else if (!directEnrollment && bundleGrant) {
                    cardHTML = cardHTML.replace(
                        '<div class="course-body">',
                        `<div class="course-body">
                            <div class="dashboard-free-bonus-label">
                                <i class="fa-solid fa-layer-group"></i>
                                Included in ${escapeHtml(bundleGrant.bundleTitle)}
                            </div>`
                    );
                }

                return { html: cardHTML, progress: calculatedProgress, included: true };
            })
        );

        const visibleCards = cardResults.filter(item => item.included);

        if (coursesGrid) {
            coursesGrid.innerHTML = visibleCards.map(item => item.html).join("");
        }
        if (totalCourses) {
            totalCourses.textContent = String(visibleCards.length);
        }

        const totalProgress = visibleCards.reduce((sum, item) => sum + item.progress, 0);
        if (courseProgress) {
            courseProgress.textContent = visibleCards.length > 0
                ? `${Math.round(totalProgress / visibleCards.length)}%`
                : "0%";
        }

        myCoursesSection?.classList.toggle("hidden", visibleCards.length === 0);

        const hasExploreCourses = await loadCourseCatalog(
            allStudentEnrollments,
            courseIdsToShow,
            bundleCourseIds,
            moduleCounts,
            lessonCounts,
            allCoursesSnap
        );

        return {
            hasVisibleCourses: visibleCards.length > 0,
            hasExploreCourses
        };
    } catch (error) {
        console.error("Unable to load enrollments:", error);
        if (!background) {
            showToast("Unable to load your courses.", "error");
        }
        return { hasVisibleCourses: false, hasExploreCourses: false };
    }
}

/* ==========================================================================
   STUDENT PAYMENT REMINDER
   ========================================================================== */

function renderPaymentReminder(studentEnrollments = []) {
    const section = document.getElementById("paymentReminderSection");
    const list = document.getElementById("paymentReminderList");

    if (!section || !list) return;

    section.classList.add("hidden");
    list.innerHTML = "";

    const pendingPayments = studentEnrollments.filter(item => {
        const balance = Number(item.balanceDue ?? 0);
        return (
            item.approvalStatus === "Approved" &&
            item.enrollmentType !== "Free Bonus" &&
            item.paymentStatus !== "Not Required" &&
            Number.isFinite(balance) &&
            balance > 0
        );
    });

    if (pendingPayments.length === 0) return;

    const formatAmount = value => {
        const amount = Number(value ?? 0);
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            maximumFractionDigits: 2,
            minimumFractionDigits: 0
        }).format(Number.isFinite(amount) ? amount : 0);
    };

    list.innerHTML = pendingPayments.map(item => {
        const agreedFee = Number(item.agreedFee ?? 0);
        const amountPaid = Number(item.amountPaid ?? 0);
        const balanceDue = Number(item.balanceDue ?? 0);

        let dueDate = null;
        if (typeof item.paymentDueDate?.toDate === "function") {
            dueDate = item.paymentDueDate.toDate();
        }

        const validDueDate = dueDate instanceof Date && !Number.isNaN(dueDate.getTime());
        const isOverdue = validDueDate && dueDate.getTime() < Date.now();

        const dueDateText = validDueDate
            ? dueDate.toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric"
            })
            : "Not specified";

        return `
            <div class="student-payment-card ${isOverdue ? "payment-overdue" : ""}">
                <div class="student-payment-title">
                    <h3>${escapeHtml(item.courseName || "Course")}</h3>
                    <span class="student-payment-status ${isOverdue ? "overdue" : "pending"}">
                        <i class="fa-solid ${isOverdue ? "fa-circle-exclamation" : "fa-clock"}"></i>
                        ${isOverdue ? "Overdue" : "Payment Pending"}
                    </span>
                </div>

                <div class="student-payment-grid">
                    <div class="student-payment-detail">
                        <span>Agreed Course Fee</span>
                        <strong>${formatAmount(agreedFee)}</strong>
                    </div>
                    <div class="student-payment-detail">
                        <span>Amount Paid</span>
                        <strong class="student-payment-paid">${formatAmount(amountPaid)}</strong>
                    </div>
                    <div class="student-payment-detail">
                        <span>Outstanding Balance</span>
                        <strong class="student-payment-balance">${formatAmount(balanceDue)}</strong>
                    </div>
                    <div class="student-payment-detail">
                        <span>Payment Due Date</span>
                        <strong>${dueDateText}</strong>
                    </div>
                </div>

                ${isOverdue ? `
                    <div class="student-overdue-message">
                        <i class="fa-solid fa-triangle-exclamation"></i>
                        Your payment due date has passed. Please contact the academy administrator.
                    </div>
                ` : ""}
            </div>
        `;
    }).join("");

    section.classList.remove("hidden");
}

/* ==========================================================================
   EXPLORE MORE COURSES
   ========================================================================== */

async function loadCourseCatalog(
    studentEnrollments = [],
    coveredCourseIds = new Set(),
    bundleCourseIds = new Set(),
    moduleCounts = new Map(),
    lessonCounts = new Map(),
    preloadedCoursesSnap = null
) {
    if (!exploreCoursesSection || !exploreCoursesGrid) {
        return false;
    }

    try {
        const approvedCourseIds = new Set([
            ...coveredCourseIds,
            ...bundleCourseIds,
            ...studentEnrollments
                .filter(item => item.approvalStatus === "Approved")
                .map(item => item.courseId)
        ]);

        const pendingCourseIds = new Set(
            studentEnrollments
                .filter(item => item.approvalStatus === "Pending")
                .map(item => item.courseId)
        );

        const hasWordAccess =
            approvedCourseIds.has(WORD_COURSE_ID) ||
            studentEnrollments.some(item => {
                if (item.courseId !== WORD_COURSE_ID || item.approvalStatus !== "Approved") {
                    return false;
                }
                if (!("expiresAt" in item)) return true;
                return typeof item.expiresAt?.toMillis === "function" &&
                    item.expiresAt.toMillis() > Date.now();
            });

        const snapshot = preloadedCoursesSnap || await getDocs(collection(db, "courses"));

        const availableCourses = snapshot.docs.filter(
            courseDoc => !approvedCourseIds.has(courseDoc.id) && !courseDoc.data()?.isBundle
        );

        if (availableCourses.length === 0) {
            exploreCoursesGrid.innerHTML = "";
            exploreCoursesSection.classList.add("hidden");
            if (approvedCourseIds.size === 0) {
                myCoursesSection?.classList.remove("hidden");
                emptyCourses?.classList.remove("hidden");
            }
            return false;
        }

        if (exploreSectionTitle) {
            exploreSectionTitle.textContent =
                approvedCourseIds.size > 0
                    ? "Explore More Courses"
                    : "Explore Our Courses";
        }

        const courseMarketing = {
            "career-development-mastery": {
                tagline: "സ്വപ്ന ജോലിയിലേക്ക് ഒരു ചുവട് കൂടി!",
                theme: "career"
            },
            "microsoft-excel-mastery-basic-to-advanced": {
                tagline: "Excel പഠിക്കാം, കരിയറിൽ മുന്നേറാം!",
                theme: "excel"
            },
            "ms-word-basic-to-advanced": {
                tagline: "Word പഠിക്കാം, പ്രൊഫഷണലായി മാറാം!",
                theme: "word"
            }
        };

        availableCourses.sort((a, b) =>
            Number(a.id === WORD_COURSE_ID) - Number(b.id === WORD_COURSE_ID)
        );

        const hasPurchasedExcel = studentEnrollments.some(item =>
            item.courseId === "microsoft-excel-mastery-basic-to-advanced" &&
            item.approvalStatus === "Approved" &&
            item.enrollmentType !== "Free Bonus"
        );

        const cards = availableCourses.map(courseDoc => {
            const courseId = courseDoc.id;

            const course = {
                ...courseDoc.data(),
                id: courseId,
                totalModules: moduleCounts.get(courseId) || 0,
                totalLessons: lessonCounts.get(courseId) || 0
            };

            const isPending = pendingCourseIds.has(courseId);

            const actionButton = isPending
                ? `
                    <button type="button" class="dashboard-pending-btn" disabled>
                        <i class="fa-solid fa-clock"></i>
                        Approval Pending
                    </button>
                `
                : "";

            const cardHTML = createCourseCard(course, {
                mode: "student",
                actionButton
            });

            const wrapper = document.createElement("div");
            wrapper.innerHTML = cardHTML;

            const card = wrapper.querySelector(".course-card");
            const actionContainer = wrapper.querySelector(".course-action-container");

            if (!card || !actionContainer) {
                return cardHTML;
            }

            if (approvedCourseIds.size > 0 && !isPending) {
                const recommendation = document.createElement("div");
                recommendation.className = "dashboard-recommended-label";
                recommendation.innerHTML = `
                    <i class="fa-solid fa-star"></i>
                    RECOMMENDED FOR YOU
                `;
                card.querySelector(".course-body")?.prepend(recommendation);
            }

            const marketing = courseMarketing[courseId];
            if (marketing) {
                const tagline = document.createElement("div");
                tagline.className = `course-marketing-tagline ${marketing.theme}`;
                tagline.textContent = marketing.tagline;
                actionContainer.before(tagline);
            }

            if (COMBO_COURSE_IDS.has(courseId) && !hasWordAccess) {
                const bonus = document.createElement("div");
                bonus.className = "dashboard-combo-offer";
                bonus.innerHTML = `
                    <div class="dashboard-combo-icon">
                        <i class="fa-solid fa-gift"></i>
                    </div>
                    <div class="dashboard-combo-text">
                        <strong>FREE MS Word Course</strong>
                        <small>Worth ₹999</small>
                    </div>
                    <span class="dashboard-combo-free">FREE</span>
                `;
                actionContainer.before(bonus);
            }

            if (courseId === "career-development-mastery" && hasPurchasedExcel && !isPending) {
                const specialOffer = document.createElement("div");
                specialOffer.className = "existing-student-offer";
                specialOffer.innerHTML = `
                    <div class="existing-student-offer-title">
                        <i class="fa-solid fa-gift"></i>
                        EXCLUSIVE STUDENT OFFER
                    </div>
                    <p>
                        നമ്മുടെ Excel വിദ്യാർത്ഥികൾക്ക് Career Development
                        കോഴ്‌സ് പ്രത്യേക ഡിസ്കൗണ്ടിൽ സ്വന്തമാക്കാം!
                    </p>
                    <div class="existing-student-contact">
                        <i class="fa-brands fa-whatsapp"></i>
                        Contact Admin for Special Price
                    </div>
                `;
                actionContainer.before(specialOffer);
            }

            if (courseId === WORD_COURSE_ID && !isPending) {
                const wordNote = document.createElement("div");
                wordNote.className = "dashboard-word-offer-note";
                wordNote.textContent =
                    "Excel അല്ലെങ്കിൽ Career Development കോഴ്‌സിനൊപ്പം Word സൗജന്യമായി നേടാം!";
                actionContainer.before(wordNote);
            }

            const detailsBtn = document.createElement("a");
            detailsBtn.className = "dashboard-course-details-btn";
            detailsBtn.href = `course-details.html?id=${encodeURIComponent(courseId)}`;
            detailsBtn.innerHTML = `
                <i class="fa-solid fa-circle-info"></i>
                View Course Details
                <i class="fa-solid fa-arrow-right"></i>
            `;
            actionContainer.appendChild(detailsBtn);

            return wrapper.innerHTML;
        });

        exploreCoursesGrid.innerHTML = cards.join("");
        exploreCoursesSection.classList.remove("hidden");

        exploreCoursesGrid.querySelectorAll(".enroll-btn").forEach(btn => {
            btn.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();

                const targetCourseId = btn.dataset.courseId;
                if (targetCourseId) {
                    window.location.href = `enroll.html?id=${encodeURIComponent(targetCourseId)}`;
                }
            });
        });

        return true;
    } catch (error) {
        console.error("Unable to load available courses:", error);
        exploreCoursesSection.classList.add("hidden");
        showToast("Unable to load available courses.", "error");
        return false;
    }
}

/* ==========================================================================
   COURSE CARD CLICK HANDLERS (ENROLL NOW)
   ========================================================================== */

if (coursesGrid) {
    coursesGrid.addEventListener("click", event => {
        const enrollBtn = event.target.closest(".enroll-btn");
        if (enrollBtn) {
            const targetCourseId = enrollBtn.dataset.courseId;
            if (targetCourseId) {
                window.location.href = `./enroll.html?id=${targetCourseId}`;
            } else {
                console.error("No dataset.courseId found on enroll button!");
            }
        }
    });
}

/* ==========================================================================
   LOGOUT HANDLER
   ========================================================================== */

if (logoutBtn) {
    logoutBtn.addEventListener("click", async event => {
        event.preventDefault();
        try {
            showLoader();
            clearDashboardCache(currentStudent?.uid);
            await logoutUser();
        } catch (error) {
            console.error("Logout failed:", error);
            showToast("Unable to logout.", "error");
        } finally {
            hideLoader();
        }
    });
}

/* ==========================================================================
   HELPERS & TOAST SYSTEM
   ========================================================================== */

function escapeHtml(value) {
    const element = document.createElement("div");
    element.textContent = String(value ?? "");
    return element.innerHTML;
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
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 3000);
}

/* ==========================================================================
   MOBILE SIDEBAR (UNIFIED FIX)
   ========================================================================== */

function openSidebar() {
    sidebar?.classList.add("open", "show", "active");
    sidebarOverlay?.classList.add("show", "open");
}

function closeSidebar() {
    sidebar?.classList.remove("open", "show", "active");
    sidebarOverlay?.classList.remove("show", "open");
}

menuToggle?.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    openSidebar();
});

sidebarClose?.addEventListener("click", event => {
    event.preventDefault();
    closeSidebar();
});

sidebarOverlay?.addEventListener("click", event => {
    event.preventDefault();
    closeSidebar();
});

/* ==========================================================================
   END OF FILE
   ========================================================================== */