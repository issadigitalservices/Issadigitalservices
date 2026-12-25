"use strict";

/* ==========================================================================
   ISSA Academy
   All Courses (Explore Courses Catalog — Batched, Cached & Priority Ordered)
   Version : 2.3
   ========================================================================== */

import {
    auth,
    db
} from "../core/firebase-config.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";

import {
    getDocs,
    getDoc,
    doc,
    collection,
    query,
    where,
    addDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

import {
    createCourseCard
} from "../core/course-card.js";

/* ==========================================================================
   DOM & CACHE CONFIG
   ========================================================================== */

const allCoursesGrid = document.getElementById("allCoursesGrid");
const loader = document.getElementById("pageLoader");
const toastContainer = document.getElementById("toastContainer");

const ALL_COURSES_CACHE_TTL_MS = 60 * 1000;

const BUNDLE_FALLBACK_COURSES = [
    "microsoft-excel-mastery-basic-to-advanced",
    "ms-word-basic-to-advanced",
    "ms-powerpoint",
    "ms-outlook"
];

const COURSE_ORDER_PRIORITY = new Map([
    ["ms-office-complete-bundle", 0],
    ["microsoft-excel-mastery-basic-to-advanced", 1],
    ["career-development-mastery", 2],
    ["ms-word-basic-to-advanced", 3],
    ["ms-powerpoint", 4],
    ["ms-outlook", 5]
]);

function getCacheKey(studentId) {
    return `issa_all_courses_${studentId}`;
}

function readCoursesCache(studentId) {
    try {
        const raw = sessionStorage.getItem(getCacheKey(studentId));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || Date.now() - parsed.ts > ALL_COURSES_CACHE_TTL_MS) return null;
        return typeof parsed.html === "string" ? parsed.html : null;
    } catch {
        return null;
    }
}

function writeCoursesCache(studentId, html) {
    try {
        sessionStorage.setItem(
            getCacheKey(studentId),
            JSON.stringify({ ts: Date.now(), html })
        );
    } catch {
        // Ignore quota / private-mode errors
    }
}

function clearCoursesCache(studentId) {
    if (!studentId) return;
    try {
        sessionStorage.removeItem(getCacheKey(studentId));
    } catch {
        // Ignore
    }
}

/* ==========================================================================
   AUTH
   ========================================================================== */

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        location.replace("login.html");
        return;
    }

    const cachedHtml = readCoursesCache(user.uid);
    if (cachedHtml && allCoursesGrid) {
        allCoursesGrid.innerHTML = cachedHtml;
    } else {
        showLoader();
    }

    try {
        await loadAllCourses(user.uid, { background: Boolean(cachedHtml) });
    } finally {
        hideLoader();
    }
});

function getEffectiveCoursePricing(courseData, now = new Date()) {
    const regularPrice = Number(courseData.price ?? 999);
    const rawOfferPrice = courseData.offerPrice;
    const hasOfferPrice = rawOfferPrice !== undefined && rawOfferPrice !== null && rawOfferPrice !== "";

    let offerExpired = false;
    if (courseData.offerExpiresAt) {
        const expiryDate = courseData.offerExpiresAt.toDate
            ? courseData.offerExpiresAt.toDate()
            : new Date(courseData.offerExpiresAt);
        offerExpired = Number.isFinite(expiryDate.getTime()) && now > expiryDate;
    }

    const effectiveOfferPrice = hasOfferPrice && !offerExpired ? Number(rawOfferPrice) : null;
    const effectivePrice = effectiveOfferPrice ?? regularPrice;

    return {
        price: regularPrice,
        offerPrice: effectiveOfferPrice,
        effectivePrice,
        offerExpired
    };
}

/* ==========================================================================
   LOAD COURSES (BATCHED IN-MEMORY COUNTS)
   ========================================================================== */

async function loadAllCourses(studentId, { background = false } = {}) {
    if (!allCoursesGrid) return;

    try {
        const [
            coursesSnapshot,
            enrollmentsSnapshot,
            modulesSnapshot,
            lessonsSnapshot
        ] = await Promise.all([
            getDocs(collection(db, "courses")),
            getDocs(query(collection(db, "enrollments"), where("studentId", "==", studentId))),
            getDocs(collection(db, "modules")),
            getDocs(collection(db, "lessons"))
        ]);

        const enrollmentMap = new Map();
        enrollmentsSnapshot.forEach((docSnap) => {
            const enrollment = docSnap.data();
            enrollmentMap.set(enrollment.courseId, enrollment.approvalStatus);
        });

        if (coursesSnapshot.empty) {
            allCoursesGrid.innerHTML = `
                <h3 class="empty-courses-heading">
                    No courses available at the moment.
                </h3>
            `;
            writeCoursesCache(studentId, allCoursesGrid.innerHTML);
            return;
        }

        const moduleCounts = new Map();
        modulesSnapshot.forEach((docSnap) => {
            const cid = docSnap.data().courseId;
            if (cid) moduleCounts.set(cid, (moduleCounts.get(cid) || 0) + 1);
        });

        const lessonCounts = new Map();
        lessonsSnapshot.forEach((docSnap) => {
            const cid = docSnap.data().courseId;
            if (cid) lessonCounts.set(cid, (lessonCounts.get(cid) || 0) + 1);
        });

        const sortedCourses = [...coursesSnapshot.docs].sort((a, b) => {
            const rankA = COURSE_ORDER_PRIORITY.get(a.id) ?? 99;
            const rankB = COURSE_ORDER_PRIORITY.get(b.id) ?? 99;
            if (rankA !== rankB) return rankA - rankB;
            return String(a.data()?.title || a.id).localeCompare(String(b.data()?.title || b.id));
        });

        const whatsappNumber = "+919746431460";

        const cards = sortedCourses.map((docSnap) => {
            const courseId = docSnap.id;
            const courseData = docSnap.data();

            const isBundle = courseData.isBundle === true || courseId === "ms-office-complete-bundle";
            const childIds = isBundle
                ? (Array.isArray(courseData.bundleCourses) && courseData.bundleCourses.length
                    ? courseData.bundleCourses
                    : BUNDLE_FALLBACK_COURSES)
                : [];

            let totalModules = moduleCounts.get(courseId) || courseData.totalModules || 0;
            let totalLessons = lessonCounts.get(courseId) || courseData.totalLessons || 0;

            if (isBundle && childIds.length > 0) {
                totalModules = childIds.reduce((sum, childId) => sum + (moduleCounts.get(childId) || 0), 0);
                totalLessons = childIds.reduce((sum, childId) => sum + (lessonCounts.get(childId) || 0), 0);
            }

            const pricing = getEffectiveCoursePricing(courseData);

            const course = {
                id: courseId,
                ...courseData,
                price: pricing.price,
                offerPrice: pricing.offerPrice,
                totalModules,
                totalLessons
            };

            const status = enrollmentMap.get(courseId);
            let actionButton = "";

            if (status === "Approved") {
                actionButton = `
                    <a
                        href="course.html?id=${encodeURIComponent(courseId)}"
                        class="btn btn-primary">
                        Go to Course
                    </a>
                `;
            } else if (status === "Pending") {
                const message = encodeURIComponent(
                    `Hello Admin, my enrollment for course "${course.title}" is currently Approval Pending. Please check my status.`
                );

                actionButton = `
                    <div class="pending-actions-wrapper">
                        <button
                            class="btn btn-secondary"
                            disabled>
                            Approval Pending
                        </button>
                        <a
                            href="https://wa.me/${whatsappNumber}?text=${message}"
                            target="_blank"
                            class="btn btn-whatsapp-support">
                            <i class="fa-brands fa-whatsapp"></i>
                            Contact Support
                        </a>
                    </div>
                `;
            } else {
                actionButton = `
                    <a
                        href="course-details.html?id=${encodeURIComponent(courseId)}"
                        class="btn btn-primary">
                        View Course Details
                        <i class="fa-solid fa-arrow-right"
                           style="margin-left: 8px;"></i>
                    </a>
                `;
            }

            const card = createCourseCard(course, { mode: "student" });

            const tempDiv = document.createElement("div");
            tempDiv.innerHTML = card;

            const defaultBtns = tempDiv.querySelectorAll("a.btn, button.btn");
            defaultBtns.forEach(btn => {
                if (
                    btn.parentElement &&
                    btn.parentElement !== tempDiv.firstElementChild &&
                    btn.parentElement.children.length === 1
                ) {
                    btn.parentElement.remove();
                } else {
                    btn.remove();
                }
            });

            const cardElement = tempDiv.firstElementChild;
            if (cardElement) {
                cardElement.insertAdjacentHTML("beforeend", `
                    <div class="course-action-container">
                        ${actionButton}
                    </div>
                `);
            }

            return tempDiv.innerHTML;
        });

        const finalHtml = cards.join("");
        allCoursesGrid.innerHTML = finalHtml;
        writeCoursesCache(studentId, finalHtml);
    } catch (error) {
        console.error(error);
        if (!background) {
            showToast("Failed to load courses.", "error");
        }
    }
}

/* ==========================================================================
   ENROLLMENT & PAYMENT HANDLER (GPAY + WHATSAPP)
   ========================================================================== */

window.enrollInCourse = async function (courseId) {
    try {
        const user = auth.currentUser;
        if (!user) return;

        showLoader();

        const [userDocSnap, courseDocSnap] = await Promise.all([
            getDoc(doc(db, "students", user.uid)),
            getDoc(doc(db, "courses", courseId))
        ]);

        const userData = userDocSnap.exists() ? userDocSnap.data() : {};
        const courseData = courseDocSnap.exists() ? courseDocSnap.data() : {};
        const pricing = getEffectiveCoursePricing(courseData);

        await addDoc(
            collection(db, "enrollments"),
            {
                studentId: user.uid,
                studentName: userData.name || user.displayName || "Student",
                studentEmail: user.email || "",
                studentMobile: userData.mobile || userData.phone || "N/A",
                courseId,
                courseName: courseData.title || "Selected Course",
                coursePrice: pricing.effectivePrice,
                originalCoursePrice: pricing.price,
                isBundleEnrollment:
                    courseData.isBundle === true ||
                    courseId === "ms-office-complete-bundle",
                currency: courseData.currency || "₹",
                approvalStatus: "Pending",
                createdAt: serverTimestamp(),
                enrolledAt: serverTimestamp()
            }
        );

        clearCoursesCache(user.uid);
        hideLoader();

        showPaymentModal(courseId, pricing.effectivePrice, courseData.title);
    } catch (error) {
        console.error(error);
        showToast("Failed to enroll. Try again.", "error");
        hideLoader();
    }
};

/* ==========================================================================
   PAYMENT MODAL
   ========================================================================== */

function showPaymentModal(courseId) {
    document.getElementById("paymentModal")?.remove();

    const gpayNumber = "+919746431460";
    const whatsappNumber = "+919746431460";
    const whatsappMessage = encodeURIComponent(
        `Hello Admin, I have requested enrollment for Course ID: ${courseId}. Here is my GPay payment screenshot.`
    );

    document.body.insertAdjacentHTML(
        "beforeend",
        `
        <div id="paymentModal" class="modal-overlay">
            <div class="modal-card">
                <h3 class="modal-title">Complete Your Payment</h3>
                <p class="modal-text">
                    Scan or transfer the fee via GPay to
                    <br>
                    <strong class="modal-gpay-number">${gpayNumber}</strong>
                </p>
                <div class="modal-actions">
                    <a
                        href="https://wa.me/${whatsappNumber}?text=${whatsappMessage}"
                        target="_blank"
                        class="btn btn-whatsapp-support modal-whatsapp-btn">
                        <i class="fa-brands fa-whatsapp"></i>
                        Verify via WhatsApp
                    </a>
                    <button
                        class="btn btn-primary modal-done-btn"
                        onclick="document.getElementById('paymentModal').remove();location.reload();">
                        Payment Done
                    </button>
                </div>
            </div>
        </div>
        `
    );
}

/* ==========================================================================
   LOADER & TOAST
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
        toast.classList.remove("show");
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 3000);
}

/* ==========================================================================
   END OF FILE
   ========================================================================== */