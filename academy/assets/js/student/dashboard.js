"use strict";

/* ==========================================================================
   ISSA Academy
   Student Dashboard
   Version : 2.1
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

/* ==========================================================================
   GLOBAL VARIABLES
   ========================================================================== */

let currentStudent = null;
let enrollments = [];

/* ==========================================================================
   INITIALIZATION
   ========================================================================== */

document.addEventListener("DOMContentLoaded", initializeDashboard);

async function initializeDashboard() {

    try {

        showLoader();

        const user = await requireStudent();

        if (!user) {
            return;
        }

        currentStudent = user;

        await Promise.all([
            loadStudent(user.uid),
            loadEnrollments(user.uid)
        ]);

    } catch (error) {

        console.error("Dashboard initialization failed:", error);

        showToast(
            "Unable to load dashboard.",
            "error"
        );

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

        if (!snap.exists()) {
            studentName.textContent = "Student";
            return;
        }

        const student = snap.data();

        studentName.textContent = student.name || "Student";

    } catch (error) {

        console.error("Unable to load student profile:", error);

    }

}

/* ==========================================================================
   ENROLLMENTS & COURSES
   ========================================================================== */

async function loadEnrollments(uid) {

    try {

        const allEnrollmentSnapshot = await getDocs(

    query(

        collection(db, "enrollments"),

        where("studentId", "==", uid)

    )

);

const approvedDocs = allEnrollmentSnapshot.docs.filter(

    enrollmentDoc =>
        enrollmentDoc.data().approvalStatus === "Approved"

);

const enrollmentSnapshot = {

    docs: approvedDocs,

    size: approvedDocs.length,

    empty: approvedDocs.length === 0

};

enrollments = enrollmentSnapshot.docs;

const allStudentEnrollments =
    allEnrollmentSnapshot.docs.map(item => item.data());

renderPaymentReminder(allStudentEnrollments);

        coursesGrid.innerHTML = "";

        let totalProgress = 0;

        /* ---------------------------------------------------------------
           NO ENROLLED COURSES
        ---------------------------------------------------------------- */

        if (enrollmentSnapshot.empty) {

            totalCourses.textContent = "0";
            totalCertificates.textContent = "0";
            courseProgress.textContent = "0%";

            emptyCourses?.classList.add("hidden");
            viewAllCoursesWrapper?.classList.remove("hidden");

            myCoursesSection?.classList.add("hidden");

await loadCourseCatalog(allStudentEnrollments);

return;

        }

        /* ---------------------------------------------------------------
           ENROLLED COURSES
        ---------------------------------------------------------------- */

        emptyCourses?.classList.add("hidden");
        viewAllCoursesWrapper?.classList.remove("hidden");

        totalCourses.textContent = enrollmentSnapshot.size;

        const coursePromises = enrollmentSnapshot.docs.map(
            async (enrollmentDoc) => {

                const enrollment = enrollmentDoc.data();

                /* -------------------------------------------------------
                   FETCH COURSE DETAILS & SUBCOLLECTION COUNTS IN PARALLEL
                ------------------------------------------------------- */
                const [courseSnap, moduleSnapshot, lessonSnapshot, completedLessonsSnapshot] = await Promise.all([
    getDoc(doc(db, "courses", enrollment.courseId)),
    getCountFromServer(query(collection(db, "modules"), where("courseId", "==", enrollment.courseId))),
    getCountFromServer(query(collection(db, "lessons"), where("courseId", "==", enrollment.courseId))),
    getCountFromServer(
        query(
            collection(db, "lessonProgress"),
            where("studentId", "==", uid),
            where("courseId", "==", enrollment.courseId),
            where("completed", "==", true)
        )
    )
]);

                if (!courseSnap.exists()) {
                    return "";
                }

                const totalLessons = lessonSnapshot.data().count;
const completedLessons = completedLessonsSnapshot.data().count;

                // Dynamically calculate actual percentage
                const calculatedProgress = totalLessons > 0 
                    ? Math.round((completedLessons / totalLessons) * 100) 
                    : 0;

                totalProgress += calculatedProgress;

                /* -------------------------------------------------------
                   CONSTRUCT COURSE OBJECT WITH DYNAMIC COUNTS
                ------------------------------------------------------- */
                const course = {
                    id: enrollment.courseId,
                    ...courseSnap.data(),
                    totalModules: moduleSnapshot.data().count,
                    totalLessons: totalLessons
                };

                /* -------------------------------------------------------
                   CREATE COURSE CARD
                ------------------------------------------------------- */
                let cardHTML = createCourseCard(

    course,

    {

        mode: "dashboard",

        progress: calculatedProgress,

        completedLessons: completedLessons

    }

);

if (

    enrollment.courseId === WORD_COURSE_ID &&

    enrollment.enrollmentType === "Free Bonus"

) {

    cardHTML = cardHTML.replace(

        '<div class="course-body">',

        `<div class="course-body">

            <div class="dashboard-free-bonus-label">

                <i class="fa-solid fa-gift"></i>

                Free Bonus Course

            </div>`

    );

}

return cardHTML;

            }
        );

        const cards = await Promise.all(coursePromises);

        coursesGrid.innerHTML = cards.join("");

        /* ---------------------------------------------------------------
           CERTIFICATES
        ---------------------------------------------------------------- */

        const certificateSnapshot = await getCountFromServer(
    query(
        collection(db, "certificates"),
        where("studentId", "==", uid)
    )
);

totalCertificates.textContent = certificateSnapshot.data().count;

        /* ---------------------------------------------------------------
           OVERALL PROGRESS
        ---------------------------------------------------------------- */

        courseProgress.textContent = `${Math.round(
            totalProgress / enrollmentSnapshot.size
        )}%`;

        /* LOAD OTHER AVAILABLE COURSES */

myCoursesSection?.classList.remove("hidden");

await loadCourseCatalog(allStudentEnrollments);

    } catch (error) {

        console.error("Unable to load enrollments:", error);

        showToast(
            "Unable to load your courses.",
            "error"
        );

    }

}

/* ==========================================================================
   STUDENT PAYMENT REMINDER
   ========================================================================== */

function renderPaymentReminder(studentEnrollments = []) {

    const section =
        document.getElementById("paymentReminderSection");

    const list =
        document.getElementById("paymentReminderList");

    if (!section || !list) return;

    section.classList.add("hidden");
    list.innerHTML = "";

    /* ONLY APPROVED ENROLLMENTS WITH RECORDED BALANCE */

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

    /* HIDE IF NO OUTSTANDING PAYMENTS */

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

    /* SAFE TEXT DISPLAY */

    const escapeText = value => {

        const element = document.createElement("div");

        element.textContent = String(value ?? "");

        return element.innerHTML;

    };

    /* GENERATE PAYMENT CARDS */

    list.innerHTML = pendingPayments.map(item => {

        const agreedFee = Number(item.agreedFee ?? 0);

        const amountPaid = Number(item.amountPaid ?? 0);

        const balanceDue = Number(item.balanceDue ?? 0);

        let dueDate = null;

        if (
            typeof item.paymentDueDate?.toDate === "function"
        ) {

            dueDate = item.paymentDueDate.toDate();

        }

        const validDueDate =

            dueDate instanceof Date &&

            !Number.isNaN(dueDate.getTime());

        const isOverdue =

            validDueDate &&

            dueDate.getTime() < Date.now();

        const dueDateText = validDueDate

            ? dueDate.toLocaleDateString("en-IN", {

                day: "2-digit",

                month: "short",

                year: "numeric"

            })

            : "Not specified";

        return `

            <div class="student-payment-card
                ${isOverdue ? "payment-overdue" : ""}">

                <div class="student-payment-title">

                    <h3>
                        ${escapeText(item.courseName || "Course")}
                    </h3>

                    <span class="student-payment-status
                        ${isOverdue ? "overdue" : "pending"}">

                        <i class="fa-solid
                            ${isOverdue
                                ? "fa-circle-exclamation"
                                : "fa-clock"}">
                        </i>

                        ${isOverdue ? "Overdue" : "Payment Pending"}

                    </span>

                </div>

                <div class="student-payment-grid">

                    <div class="student-payment-detail">

                        <span>Agreed Course Fee</span>

                        <strong>
                            ${formatAmount(agreedFee)}
                        </strong>

                    </div>

                    <div class="student-payment-detail">

                        <span>Amount Paid</span>

                        <strong class="student-payment-paid">
                            ${formatAmount(amountPaid)}
                        </strong>

                    </div>

                    <div class="student-payment-detail">

                        <span>Outstanding Balance</span>

                        <strong class="student-payment-balance">
                            ${formatAmount(balanceDue)}
                        </strong>

                    </div>

                    <div class="student-payment-detail">

                        <span>Payment Due Date</span>

                        <strong>
                            ${dueDateText}
                        </strong>

                    </div>

                </div>

                ${isOverdue ? `

                    <div class="student-overdue-message">

                        <i class="fa-solid fa-triangle-exclamation"></i>

                        Your payment due date has passed.
                        Please contact the academy administrator.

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

async function loadCourseCatalog(studentEnrollments = []) {

    if (!exploreCoursesSection || !exploreCoursesGrid) {

        return;

    }

    try {

        exploreCoursesSection.classList.add("hidden");

        exploreCoursesGrid.innerHTML = "";


        /* APPROVED COURSE IDS */

        const approvedCourseIds = new Set(

            studentEnrollments

                .filter(item =>
                    item.approvalStatus === "Approved"
                )

                .map(item => item.courseId)

        );


        /* PENDING COURSE IDS */

        const pendingCourseIds = new Set(

            studentEnrollments

                .filter(item =>
                    item.approvalStatus === "Pending"
                )

                .map(item => item.courseId)

        );


        /* CHECK VALID WORD ACCESS */

        const hasWordAccess = studentEnrollments.some(item => {

            if (

                item.courseId !== WORD_COURSE_ID ||

                item.approvalStatus !== "Approved"

            ) {

                return false;

            }

            if (!("expiresAt" in item)) {

                return true;

            }

            return (

                typeof item.expiresAt?.toMillis === "function" &&

                item.expiresAt.toMillis() > Date.now()

            );

        });


        /* LOAD COURSE CATALOG */

        const snapshot = await getDocs(

            collection(db, "courses")

        );


        /* EXCLUDE ALREADY ENROLLED COURSES */

        const availableCourses = snapshot.docs.filter(

            courseDoc =>

                !approvedCourseIds.has(courseDoc.id)

        );


        /* HIDE SECTION IF ALL COURSES ARE ENROLLED */

        if (availableCourses.length === 0) {

            exploreCoursesSection.classList.add("hidden");

            if (approvedCourseIds.size === 0) {

                myCoursesSection?.classList.remove("hidden");

                emptyCourses?.classList.remove("hidden");

            }

            return;

        }


        /* UPDATE SECTION TITLE */

        if (exploreSectionTitle) {

            exploreSectionTitle.textContent =

                approvedCourseIds.size > 0

                    ? "Explore More Courses"

                    : "Explore Our Courses";

        }


        /* COURSE MARKETING CONTENT */

        const courseMarketing = {

            "career-development-mastery": {

                tagline:
                    "സ്വപ്ന ജോലിയിലേക്ക് ഒരു ചുവട് കൂടി!",

                theme: "career"

            },

            "microsoft-excel-mastery-basic-to-advanced": {

                tagline:
                    "Excel പഠിക്കാം, കരിയറിൽ മുന്നേറാം!",

                theme: "excel"

            },

            "ms-word-basic-to-advanced": {

                tagline:
                    "Word പഠിക്കാം, പ്രൊഫഷണലായി മാറാം!",

                theme: "word"

            }

        };


        /* SHOW MAIN COURSES BEFORE STANDALONE WORD */

        availableCourses.sort((a, b) => {

            return Number(a.id === WORD_COURSE_ID) -

                   Number(b.id === WORD_COURSE_ID);

        });


        /* CREATE AVAILABLE COURSE CARDS */

        const cards = await Promise.all(

            availableCourses.map(async courseDoc => {

                const courseId = courseDoc.id;


                /* LOAD COUNTS WITHOUT FULL DOCUMENT READS */

                const [modulesSnap, lessonsSnap] =
                    await Promise.all([

                        getCountFromServer(

                            query(

                                collection(db, "modules"),

                                where("courseId", "==", courseId)

                            )

                        ),

                        getCountFromServer(

                            query(

                                collection(db, "lessons"),

                                where("courseId", "==", courseId)

                            )

                        )

                    ]);


                const course = {

                    ...courseDoc.data(),

                    id: courseId,

                    totalModules: modulesSnap.data().count,

                    totalLessons: lessonsSnap.data().count

                };


                /* CHECK PENDING ENROLLMENT */

                const isPending =
                    pendingCourseIds.has(courseId);


                const actionButton = isPending

                    ? `

                        <button
                            type="button"
                            class="dashboard-pending-btn"
                            disabled>

                            <i class="fa-solid fa-clock"></i>

                            Approval Pending

                        </button>

                    `

                    : "";


                /* REUSE EXISTING COURSE CARD COMPONENT */

                const cardHTML = createCourseCard(

                    course,

                    {

                        mode: "student",

                        actionButton: actionButton

                    }

                );


                /* ADD DASHBOARD-SPECIFIC MARKETING */

                const wrapper =
                    document.createElement("div");

                wrapper.innerHTML = cardHTML;


                const card =
                    wrapper.querySelector(".course-card");

                const actionContainer =
                    wrapper.querySelector(
                        ".course-action-container"
                    );


                if (!card || !actionContainer) {

                    return cardHTML;

                }


                /* RECOMMENDED COURSE LABEL */

                if (

                    approvedCourseIds.size > 0 &&

                    !isPending

                ) {

                    const recommendation =
                        document.createElement("div");

                    recommendation.className =
                        "dashboard-recommended-label";

                    recommendation.innerHTML = `

                        <i class="fa-solid fa-star"></i>

                        RECOMMENDED FOR YOU

                    `;

                    card.querySelector(".course-body")
                        ?.prepend(recommendation);

                }


                /* MALAYALAM MARKETING TAGLINE */

                const marketing = courseMarketing[courseId];

                if (marketing) {

                    const tagline =
                        document.createElement("div");

                    tagline.className =

                        `course-marketing-tagline ${marketing.theme}`;

                    tagline.textContent = marketing.tagline;

                    actionContainer.before(tagline);

                }


                /* FREE WORD COMBO OFFER */

                if (

                    COMBO_COURSE_IDS.has(courseId) &&

                    !hasWordAccess

                ) {

                    const bonus =
                        document.createElement("div");

                    bonus.className =
                        "dashboard-combo-offer";

                    bonus.innerHTML = `

                        <div class="dashboard-combo-icon">

                            <i class="fa-solid fa-gift"></i>

                        </div>

                        <div class="dashboard-combo-text">

                            <strong>FREE MS Word Course</strong>

                            <small>Worth ₹999</small>

                        </div>

                        <span class="dashboard-combo-free">

                            FREE

                        </span>

                    `;

                    actionContainer.before(bonus);

                }


/* EXCLUSIVE OFFER FOR EXISTING EXCEL STUDENTS */

const hasPurchasedExcel = studentEnrollments.some(item => {

    return (

        item.courseId ===
            "microsoft-excel-mastery-basic-to-advanced" &&

        item.approvalStatus === "Approved" &&

        item.enrollmentType !== "Free Bonus"

    );

});

if (

    courseId === "career-development-mastery" &&

    hasPurchasedExcel &&

    !isPending

) {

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

                /* STANDALONE WORD ALTERNATIVE */

                if (

                    courseId === WORD_COURSE_ID &&

                    !isPending

                ) {

                    const wordNote =
                        document.createElement("div");

                    wordNote.className =
                        "dashboard-word-offer-note";

                    wordNote.textContent =

                        "Excel അല്ലെങ്കിൽ Career Development കോഴ്‌സിനൊപ്പം Word സൗജന്യമായി നേടാം!";

                    actionContainer.before(wordNote);

                }


                /* VIEW COURSE DETAILS BUTTON */

                const detailsBtn =
                    document.createElement("a");

                detailsBtn.className =
                    "dashboard-course-details-btn";

                detailsBtn.href =

                    `course-details.html?id=${encodeURIComponent(courseId)}`;

                detailsBtn.innerHTML = `

                    <i class="fa-solid fa-circle-info"></i>

                    View Course Details

                    <i class="fa-solid fa-arrow-right"></i>

                `;

                actionContainer.appendChild(detailsBtn);


                return wrapper.innerHTML;

            })

        );


        /* DISPLAY AVAILABLE COURSES */

        exploreCoursesGrid.innerHTML = cards.join("");

        exploreCoursesSection.classList.remove("hidden");


        /* ENROLL BUTTON HANDLERS */

        exploreCoursesGrid
            .querySelectorAll(".enroll-btn")
            .forEach(btn => {

                btn.addEventListener("click", event => {

                    event.preventDefault();

                    event.stopPropagation();

                    const courseId = btn.dataset.courseId;

                    if (courseId) {

                        window.location.href =

                            `enroll.html?id=${encodeURIComponent(courseId)}`;

                    }

                });

            });


    } catch (error) {

        console.error(

            "Unable to load available courses:",

            error

        );

        exploreCoursesSection.classList.add("hidden");

        showToast(

            "Unable to load available courses.",

            "error"

        );

    }

}

/* ==========================================================================
   COURSE CARD CLICK HANDLERS (ENROLL NOW)
   ========================================================================== */

if (coursesGrid) {

    coursesGrid.addEventListener("click", (event) => {

        const enrollBtn = event.target.closest(".enroll-btn");

        if (enrollBtn) {

            const courseId = enrollBtn.dataset.courseId;
            console.log("Enroll button clicked! Course ID:", courseId);

            if (courseId) {
                // Navigates directly to enroll.html in the same student/ directory
                window.location.href = `./enroll.html?id=${courseId}`;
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

    logoutBtn.addEventListener("click", async (event) => {

        event.preventDefault();

        try {

            showLoader();

            await logoutUser();

        } catch (error) {

            console.error("Logout failed:", error);

            showToast(
                "Unable to logout.",
                "error"
            );

        } finally {

            hideLoader();

        }

    });

}

/* ==========================================================================
   TOAST SYSTEM
   ========================================================================== */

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

menuToggle?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    openSidebar();
});

sidebarClose?.addEventListener("click", (event) => {
    event.preventDefault();
    closeSidebar();
});

sidebarOverlay?.addEventListener("click", (event) => {
    event.preventDefault();
    closeSidebar();
});

/* ==========================================================================
   END OF FILE
   ========================================================================== */