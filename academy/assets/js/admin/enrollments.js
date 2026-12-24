"use strict";

/* ==========================================================================
   ISSA Academy
   Admin Enrollments
   ========================================================================== */

import {
    auth,
    db
} from "../core/firebase-config.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";

import {
    collection,
    getDocs,
    query,
    where,
    orderBy,
    doc,
        updateDoc,
    getDoc,
    writeBatch,
    serverTimestamp,
    Timestamp
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

/* ==========================================================================
   DOM
   ========================================================================== */

const table = document.getElementById("enrollmentTable");
const emptyState = document.getElementById("emptyState");
const searchInput = document.getElementById("searchInput");
const statusFilter = document.getElementById("statusFilter");
const loader = document.getElementById("pageLoader");
const toastContainer = document.getElementById("toastContainer");

/* ==========================================================================
   MODAL
   ========================================================================== */

const approveModal = document.getElementById("approveModal");
const modalStudentName = document.getElementById("modalStudentName");
const modalCourseName = document.getElementById("modalCourseName");
const confirmApprove = document.getElementById("confirmApprove");
const cancelApprove = document.getElementById("cancelApprove");

let selectedEnrollmentId = null;

/* ==========================================================
   APPROVAL PAYMENT ELEMENTS
   ========================================================== */

const agreedCourseFee =
    document.getElementById("agreedCourseFee");

const initialPaymentAmount =
    document.getElementById("initialPaymentAmount");

const paymentPeriodDays =
    document.getElementById("paymentPeriodDays");

const paymentDeadlineSection =
    document.getElementById("paymentDeadlineSection");

const modalOriginalFee =
    document.getElementById("modalOriginalFee");

const modalDiscountAmount =
    document.getElementById("modalDiscountAmount");

const modalBalanceDue =
    document.getElementById("modalBalanceDue");

const modalPaymentStatus =
    document.getElementById("modalPaymentStatus");

const modalPaymentDueDate =
    document.getElementById("modalPaymentDueDate");

let selectedOriginalFee = 0;

/* ==========================================================================
   STATE
   ========================================================================== */

let enrollments = [];
let filtered = [];

/* ==========================================================
   MS WORD BONUS CONFIGURATION
   ========================================================== */

const WORD_COURSE_ID = "ms-word-basic-to-advanced";

const WORD_BONUS_COURSES = new Set([

    "microsoft-excel-mastery-basic-to-advanced",

    "career-development-mastery"

]);

const grantWordBonusBtn =
    document.getElementById("grantWordBonusBtn");

const wordBonusInfo =
    document.getElementById("wordBonusInfo");

let bonusProcessing = false;

/* ==========================================================================
   AUTH
   ========================================================================== */

onAuthStateChanged(
    auth,
    async user => {
        if (!user) {
            location.href = "../student/login.html";
            return;
        }

        showLoader();
        await loadEnrollments();
        hideLoader();
    }
);

/* ==========================================================================
   LOAD
   ========================================================================== */

async function loadEnrollments() {
    const snapshot = await getDocs(
        query(
            collection(db, "enrollments"),
            orderBy("createdAt", "desc")
        )
    );

    enrollments = [];
    snapshot.forEach(docSnap => {
        enrollments.push({
            id: docSnap.id,
            ...docSnap.data()
        });
    });

    filtered = [...enrollments];
    render();
}

/* ==========================================================================
   HELPERS
   ========================================================================== */

function formatDate(timestamp) {
    if (!timestamp) return "N/A";
    
    // Check if it's a Firestore Timestamp or standard Date
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    
    return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric"
    });
}

function formatExpirationDate(item) {
    if (item.approvalStatus === "Pending") return "Pending Approval";
    if (item.approvalStatus === "Rejected") return "N/A";

    let expiryDate = null;

    // 1. If expiresAt exists in Firestore, use it
    if (item.expiresAt) {
        expiryDate = item.expiresAt.toDate ? item.expiresAt.toDate() : new Date(item.expiresAt);
    } 
    // 2. Fallback for older records: Calculate 1 year from Enrolled Date (createdAt)
    else if (item.createdAt && item.approvalStatus === "Approved") {
        const createdDate = item.createdAt.toDate ? item.createdAt.toDate() : new Date(item.createdAt);
        expiryDate = new Date(createdDate);
        expiryDate.setFullYear(expiryDate.getFullYear() + 5);
    }

    if (!expiryDate) return "N/A";

    const now = new Date();

    if (now > expiryDate) {
        return `<span style="color: #e63946; font-weight: 600;">Expired (${formatDate(expiryDate)})</span>`;
    }

    return formatDate(expiryDate);
}

/* ==========================================================================
   RENDER
   ========================================================================== */

function render() {
    table.innerHTML = "";

    if (filtered.length === 0) {
        emptyState.classList.remove("hidden");
        return;
    }

    emptyState.classList.add("hidden");

    table.innerHTML = filtered.map(item => `
        <tr>
            <td>
                <div class="student-info">
                    <strong>${item.studentName}</strong>
                    <small>${item.studentEmail}</small>
                    <small>${item.studentMobile}</small>
                </div>
            </td>
            <td>

    ${item.courseName}

    ${item.enrollmentType === "Free Bonus" ? `

        <div style="
            margin-top: 5px;
            color: #15803d;
            font-size: 11px;
            font-weight: 600;
        ">

            <i class="fa-solid fa-gift"></i>

            Free Bonus Course

        </div>

    ` : ""}

</td>
            <td>
                ${item.enrollmentType === "Free Bonus"
    ? `<span style="color:#15803d;font-weight:700;">
           FREE (₹0)
       </span>`
    : `${item.currency || "₹"} ${item.coursePrice ?? item.price ?? 999}`
}
            </td>
            <td>
                ${formatDate(item.createdAt)}
            </td>
            <td>
                ${formatExpirationDate(item)}
            </td>
            <td>
                <span class="status ${item.approvalStatus.toLowerCase()}">
                    ${item.approvalStatus}
                </span>
            </td>
            <td>
                <div class="actions">
                    <button class="btn-view" data-id="${item.id}">
                        View
                    </button>
                    ${item.approvalStatus === "Pending" ? `
                        <button class="btn-approve" data-id="${item.id}">
                            Approve
                        </button>
                        <button class="btn-reject" data-id="${item.id}">
                            Reject
                        </button>
                    ` : item.approvalStatus === "Approved" ? `
                        <button class="btn-approved" disabled>
                            <i class="fa-solid fa-circle-check"></i>
                            Approved
                        </button>

                        <label>
    <input
        type="checkbox"
        class="lesson-access-toggle"
        data-id="${item.id}"
        ${item.allowAllLessons === true ? "checked" : ""}
    >
    Allow all lessons
</label>

                    ` : `
                        <button class="btn-rejected" disabled>
                            <i class="fa-solid fa-circle-xmark"></i>
                            Rejected
                        </button>
                    `}
                </div>
            </td>
                </tr>
    `).join("");

    bindEvents();
}

/* ==========================================================================
   EVENTS
   ========================================================================== */

function bindEvents() {
    table.querySelectorAll(".lesson-access-toggle").forEach(checkbox => {
        checkbox.addEventListener("change", async () => {
            const enrollment = enrollments.find(
                item => item.id === checkbox.dataset.id
            );

            if (!enrollment) return;

            const allowAllLessons = checkbox.checked;
            checkbox.disabled = true;

            try {
                await updateDoc(doc(db, "enrollments", enrollment.id), {
                    allowAllLessons
                });

                enrollment.allowAllLessons = allowAllLessons;
                showToast(
                    allowAllLessons
                        ? "Any-order lesson access enabled."
                        : "Any-order lesson access removed."
                );
            } catch (error) {
                checkbox.checked = enrollment.allowAllLessons === true;
                console.error(error);
                showToast("Could not save lesson access.", "error");
            } finally {
                checkbox.disabled = false;
            }
        });
    });

    document.querySelectorAll(".btn-approve").forEach(button => {
        button.addEventListener("click", () => approve(button.dataset.id));
    });

    document.querySelectorAll(".btn-reject").forEach(button => {
        button.addEventListener("click", () => reject(button.dataset.id));
    });

    document.querySelectorAll(".btn-view").forEach(button => {
        button.addEventListener("click", () => {
            location.href = `student-details.html?id=${button.dataset.id}`;
        });
    });
}

/* ==========================================================================
   PAYMENT CALCULATION HELPERS
   ========================================================================== */

function roundMoney(value) {

    return Math.round(
        (Number(value) + Number.EPSILON) * 100
    ) / 100;

}


function formatMoney(value) {

    return "₹" + Number(value).toLocaleString(

        "en-IN",

        {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        }

    );

}


function getLocalDateString(date = new Date()) {

    const year = date.getFullYear();

    const month = String(
        date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;

}


function getPaymentDeadline(days) {

    const date = new Date();

    date.setDate(
        date.getDate() + Number(days)
    );

    date.setHours(23, 59, 59, 999);

    return date;

}


function getPaymentStatus(fee, paid) {

    if (fee === 0) {

        return "Not Required";

    }

    if (paid >= fee) {

        return "Paid";

    }

    if (paid > 0) {

        return "Partial";

    }

    return "Unpaid";

}


function updateApprovalPaymentSummary() {

    const fee = roundMoney(
        agreedCourseFee.value || 0
    );

    const paid = roundMoney(
        initialPaymentAmount.value || 0
    );

    const discount = roundMoney(

        Math.max(0, selectedOriginalFee - fee)

    );

    const balance = roundMoney(

        Math.max(0, fee - paid)

    );

    modalDiscountAmount.textContent =
        formatMoney(discount);

    modalBalanceDue.textContent =
        formatMoney(balance);

    modalBalanceDue.style.color =
        balance > 0 ? "#b45309" : "#15803d";

    modalPaymentStatus.textContent =
        getPaymentStatus(fee, paid);

    modalPaymentStatus.style.color =
        balance > 0 ? "#b45309" : "#15803d";


    /* CHECK INVALID PAYMENT */

    if (paid > fee || fee < 0 || paid < 0) {

        modalPaymentStatus.textContent =
            "Invalid Amount";

        modalPaymentStatus.style.color =
            "#dc2626";

    }


    /* PAYMENT DEADLINE */

    paymentDeadlineSection.hidden =
        balance <= 0;

    const days = Number(paymentPeriodDays.value);

    if (

        Number.isInteger(days) &&

        days >= 1 &&

        days <= 3650

    ) {

        modalPaymentDueDate.textContent =

            getPaymentDeadline(days)
                .toLocaleDateString("en-IN", {

                    day: "numeric",

                    month: "short",

                    year: "numeric"

                });

    } else {

        modalPaymentDueDate.textContent =
            "Invalid period";

    }

}


/* ==========================================================
   PAYMENT INPUT EVENTS
   ========================================================== */

agreedCourseFee.addEventListener(

    "input",

    updateApprovalPaymentSummary

);

initialPaymentAmount.addEventListener(

    "input",

    updateApprovalPaymentSummary

);

paymentPeriodDays.addEventListener(

    "input",

    updateApprovalPaymentSummary

);


document.querySelectorAll(
    "[data-payment-days]"
).forEach(button => {

    button.addEventListener("click", () => {

        paymentPeriodDays.value =
            button.dataset.paymentDays;

        updateApprovalPaymentSummary();

    });

});


/* ==========================================================
   INITIALIZE APPROVAL PAYMENT FORM
   ========================================================== */

function initializeApprovalPayment(enrollment) {

    const originalFee = Number(

        enrollment.coursePrice ??

        enrollment.price ??

        0

    );

    selectedOriginalFee =

        Number.isFinite(originalFee) &&
        originalFee >= 0

            ? roundMoney(originalFee)

            : 0;


    modalOriginalFee.textContent =
        formatMoney(selectedOriginalFee);


    /* DEFAULT VALUES */

    agreedCourseFee.value =
        selectedOriginalFee;

    initialPaymentAmount.value = "";

    paymentPeriodDays.value = 30;

    updateApprovalPaymentSummary();

}


/* ==========================================================
   VALIDATE AND PREPARE PAYMENT DATA
   ========================================================== */

function getApprovalPaymentData() {

    if (

        agreedCourseFee.value.trim() === "" ||

        initialPaymentAmount.value.trim() === ""

    ) {

        throw new Error(

            "Enter the agreed course fee and actual amount received."

        );

    }

    const fee = roundMoney(
        agreedCourseFee.value
    );

    const paid = roundMoney(
        initialPaymentAmount.value
    );

    const days = Number(
        paymentPeriodDays.value
    );


    if (

        !Number.isFinite(fee) ||

        !Number.isFinite(paid) ||

        fee < 0 ||

        paid < 0

    ) {

        throw new Error(
            "Please enter valid payment amounts."
        );

    }


    if (paid > fee) {

        throw new Error(

            "Received amount cannot exceed the agreed course fee."

        );

    }


    const balance = roundMoney(fee - paid);

    const discount = roundMoney(

        Math.max(0, selectedOriginalFee - fee)

    );


    if (

        balance > 0 &&

        (

            !Number.isInteger(days) ||

            days < 1 ||

            days > 3650

        )

    ) {

        throw new Error(

            "Enter a valid payment period between 1 and 3650 days."

        );

    }


    const paymentHistory = [];


    /* RECORD INITIAL PAYMENT */

if (paid > 0) {

    paymentHistory.push({

        id: crypto.randomUUID(),

        amount: paid,

        paymentDate: Timestamp.now(),

        recordedBy: auth.currentUser.uid,

        recordedAt: Timestamp.now()

    });

}


    /* RETURN PAYMENT FIELDS ONLY */

    return {

        paymentRecordVersion: 1,

        originalCourseFee:
            selectedOriginalFee,

        agreedFee: fee,

        amountPaid: paid,

        balanceDue: balance,

        discountAmount: discount,

        paymentStatus:
            getPaymentStatus(fee, paid),

        paymentPeriodDays:
            balance > 0 ? days : 0,

        paymentDueDate:

            balance > 0

                ? Timestamp.fromDate(
                    getPaymentDeadline(days)
                )

                : null,

        paymentMethod: paid > 0
    ? "Manual"
    : "Not Received",   

        paymentHistory: paymentHistory,

        paymentUpdatedAt:
            serverTimestamp()

    };

}


/* ==========================================================================
   APPROVE
   ========================================================================== */

async function approve(id) {
    const enrollment = enrollments.find(item => item.id === id);

    if (!enrollment) {
        return;
    }

    selectedEnrollmentId = id;

    modalStudentName.textContent = enrollment.studentName;
    modalCourseName.textContent = enrollment.courseName;

    initializeApprovalPayment(enrollment);

    if (wordBonusInfo) {

    wordBonusInfo.hidden =
        !WORD_BONUS_COURSES.has(enrollment.courseId);

}

    const moduleAccessList = document.getElementById("moduleAccessList");

    moduleAccessList.innerHTML = `
        <p style="color: #6b7280;">
            Loading modules...
        </p>
    `;

    approveModal.classList.remove("hidden");

    try {
    const moduleSnapshot = await getDocs(
        query(
            collection(db, "modules"),
            where("courseId", "==", enrollment.courseId),
            orderBy("order")
        )
    );

    const modules = moduleSnapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
    }));

    if (modules.length === 0) {
        moduleAccessList.innerHTML = `
            <p style="color: #dc2626;">
                No modules found for this course.
            </p>
        `;
        return;
    }

        moduleAccessList.innerHTML = `

    <label class="select-all-modules">

        <input
            type="checkbox"
            id="selectAllModules"
        >

        <strong>Select All Modules</strong>

        <span id="selectedModulesCount">
            0/${modules.length} Selected
        </span>

    </label>

` + modules.map(module => `
            <label style="
                display: flex;
                align-items: center;
                gap: 0.75rem;
                padding: 0.7rem 0;
                cursor: pointer;
            ">
                <input
    type="checkbox"
    class="module-access-checkbox"
    value="${module.id}"
    checked
>

                <span>
                    Module ${module.order || ""}: ${module.title || "Untitled Module"}
                </span>
            </label>
        `).join("");

        /* ==========================================================
   SELECT ALL MODULES
   ========================================================== */

const selectAllModules =
    document.getElementById("selectAllModules");

const selectedModulesCount =
    document.getElementById("selectedModulesCount");

const moduleCheckboxes =
    moduleAccessList.querySelectorAll(
        ".module-access-checkbox"
    );


function updateModuleSelection() {

    const total = moduleCheckboxes.length;

    const selected = Array.from(
        moduleCheckboxes
    ).filter(checkbox => checkbox.checked).length;

    selectAllModules.checked =
        selected === total;

    selectAllModules.indeterminate =
        selected > 0 && selected < total;

    selectedModulesCount.textContent =
        `${selected}/${total} Selected`;

}


/* SELECT OR DESELECT ALL */

selectAllModules.addEventListener("change", () => {

    moduleCheckboxes.forEach(checkbox => {

        checkbox.checked =
            selectAllModules.checked;

    });

    updateModuleSelection();

});


/* INDIVIDUAL MODULE SELECTION */

moduleCheckboxes.forEach(checkbox => {

    checkbox.addEventListener(
        "change",
        updateModuleSelection
    );

});

updateModuleSelection();

    } catch (error) {
        console.error(error);

        moduleAccessList.innerHTML = `
            <p style="color: #dc2626;">
                Failed to load course modules.
            </p>
        `;
    }
}

/* ==========================================================================
   REJECT
   ========================================================================== */

async function reject(id) {
    if (!confirm("Reject this enrollment?")) {
        return;
    }

    showLoader();

    try {
        await updateDoc(
            doc(db, "enrollments", id),
            {
                approvalStatus: "Rejected"
            }
        );

        showToast("Enrollment Rejected.");
        await loadEnrollments();
    } catch (error) {
        console.error(error);
        showToast(error.message, "error");
    }

    hideLoader();
}

/* ==========================================================================
   SEARCH & FILTER
   ========================================================================== */

searchInput.addEventListener("input", applyFilter);
statusFilter.addEventListener("change", applyFilter);

function applyFilter() {
    const keyword = searchInput.value.trim().toLowerCase();
    const status = statusFilter.value;

    filtered = enrollments.filter(item => {
        const matchKeyword =
            item.studentName.toLowerCase().includes(keyword) ||
            item.courseName.toLowerCase().includes(keyword);

        const matchStatus = !status || item.approvalStatus === status;

        return matchKeyword && matchStatus;
    });

    render();
}

/* ==========================================================================
   LOADER & TOAST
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

/* ==========================================================================
   MS WORD AUTOMATIC BONUS ENROLLMENT
   ========================================================================== */

function isValidApprovedEnrollment(item) {

    if (item.approvalStatus !== "Approved") {

        return false;

    }

    // Preserve existing legacy access behavior
    if (!("expiresAt" in item)) {

        return true;

    }

    if (typeof item.expiresAt?.toMillis !== "function") {

        return false;

    }

    return item.expiresAt.toMillis() > Date.now();

}


/* ==========================================================
   GET BONUS EXPIRATION
   ========================================================== */

function getBonusExpiration(enrollment) {

    if (
        typeof enrollment.expiresAt?.toMillis === "function"
    ) {

        return enrollment.expiresAt;

    }

    // Legacy enrollment fallback
    if (
        !("expiresAt" in enrollment) &&
        typeof enrollment.createdAt?.toDate === "function"
    ) {

        const expiry = enrollment.createdAt.toDate();

        expiry.setFullYear(expiry.getFullYear() + 5);

        return Timestamp.fromDate(expiry);

    }

    return null;

}


/* ==========================================================
   PREPARE WORD BONUS
   ========================================================== */

async function prepareWordBonus(
    batch,
    sourceEnrollment,
    expiresAt
) {

    if (
        !WORD_BONUS_COURSES.has(
            sourceEnrollment.courseId
        )
    ) {

        return "not-eligible";

    }

    if (
        !expiresAt ||
        expiresAt.toMillis() <= Date.now()
    ) {

        return "expired";

    }

    const studentId = sourceEnrollment.studentId;

    if (!studentId) {

        throw new Error("Student ID missing.");

    }

    const wordSnapshot = await getDocs(

        query(

            collection(db, "enrollments"),

            where("studentId", "==", studentId),

            where("courseId", "==", WORD_COURSE_ID)

        )

    );

    const wordEnrollments = wordSnapshot.docs.map(
        item => ({

            ...item.data(),

            id: item.id

        })
    );


    // Do not modify existing valid Word enrollments

    const existingApproved = wordEnrollments.find(

        item => isValidApprovedEnrollment(item)

    );

    if (existingApproved) {

        return "already-enrolled";

    }


    // Do not overwrite ambiguous duplicate records

    if (wordEnrollments.length > 1) {

        return "manual-review";

    }


    // Verify that Word course exists

    const wordCourseSnapshot = await getDoc(

        doc(db, "courses", WORD_COURSE_ID)

    );

    if (!wordCourseSnapshot.exists()) {

        throw new Error("MS Word course not found.");

    }

    const wordCourse = wordCourseSnapshot.data();


    // Bonus enrollment data

    const bonusData = {

        studentId: studentId,

        studentName: sourceEnrollment.studentName || "",

        studentEmail: sourceEnrollment.studentEmail || "",

        studentMobile: sourceEnrollment.studentMobile || "",

        courseId: WORD_COURSE_ID,

        courseName:
            wordCourse.title ||
            "MS Word (Basic to Advanced)",

        coursePrice: 0,

price: 0,

paymentRecordVersion: 1,

originalCourseFee: 0,

agreedFee: 0,

amountPaid: 0,

balanceDue: 0,

discountAmount: 0,

paymentPeriodDays: 0,

paymentDueDate: null,

paymentHistory: [],

paymentRemarks: "Automatic free Word bonus",

paymentUpdatedAt: serverTimestamp(),

currency: wordCourse.currency || "INR",

        paymentMethod: "Free Bonus",

        paymentStatus: "Not Required",

        enrollmentType: "Free Bonus",

        bonusFromCourseId: sourceEnrollment.courseId,

        approvalStatus: "Approved",

        accessGranted: true,

        approvedBy: auth.currentUser.uid,

        approvedAt: serverTimestamp(),

        expiresAt: expiresAt,

        allowedModules: []

    };


    // Reuse an existing pending or rejected enrollment

    const existingRequest = wordEnrollments.find(

        item =>

            item.approvalStatus === "Pending" ||

            item.approvalStatus === "Rejected"

    );

    if (existingRequest) {

        batch.update(

            doc(db, "enrollments", existingRequest.id),

            bonusData

        );

        return "granted";

    }


    // Preserve expired Word records for manual review

    if (wordEnrollments.length > 0) {

        return "manual-review";

    }


    // Create a new bonus enrollment

    const bonusRef = doc(

        db,

        "enrollments",

        `word-bonus-${studentId}`

    );

    batch.set(

        bonusRef,

        {

            ...bonusData,

            progress: 0,

            createdAt: serverTimestamp()

        }

    );

    return "granted";

}


/* ==========================================================================
   BUNDLE COURSE EXPANSION
   ========================================================================== */

const BUNDLE_FALLBACK_COURSES = [
    "microsoft-excel-mastery-basic-to-advanced",
    "ms-word-basic-to-advanced",
    "ms-powerpoint",
    "ms-outlook"
];

async function expandBundleEnrollments(batch, sourceEnrollment, expiresAt) {
    const courseId = sourceEnrollment.courseId;
    if (!courseId || !sourceEnrollment.studentId) return 0;

    const courseSnap = await getDoc(doc(db, "courses", courseId));
    if (!courseSnap.exists()) return 0;

    const courseData = courseSnap.data();
    const isBundle = courseData.isBundle === true || courseId === "ms-office-complete-bundle";
    if (!isBundle) return 0;

    const childCourseIds = Array.isArray(courseData.bundleCourses) && courseData.bundleCourses.length > 0
        ? courseData.bundleCourses
        : BUNDLE_FALLBACK_COURSES;

    let provisioned = 0;

    for (const childCourseId of childCourseIds) {
        if (!childCourseId || childCourseId === courseId) continue;

        const existingSnap = await getDocs(
            query(
                collection(db, "enrollments"),
                where("studentId", "==", sourceEnrollment.studentId),
                where("courseId", "==", childCourseId)
            )
        );

        const childCourseSnap = await getDoc(doc(db, "courses", childCourseId));
        const childCourseTitle = childCourseSnap.exists()
            ? (childCourseSnap.data().title || childCourseId)
            : childCourseId;

        const childPayload = {
            studentId: sourceEnrollment.studentId,
            studentName: sourceEnrollment.studentName || "",
            studentEmail: sourceEnrollment.studentEmail || "",
            studentMobile: sourceEnrollment.studentMobile || "",
            courseId: childCourseId,
            courseName: childCourseTitle,
            coursePrice: 0,
            price: 0,
            currency: childCourseSnap.exists() ? (childCourseSnap.data().currency || "INR") : "INR",
            enrollmentType: "Bundle Included",
            sourceBundleCourseId: courseId,
            paymentStatus: "Not Required",
            paymentMethod: "Bundle",
            approvalStatus: "Approved",
            accessGranted: true,
            approvedBy: auth.currentUser.uid,
            approvedAt: serverTimestamp(),
            expiresAt: expiresAt,
            allowedModules: []
        };

        if (!existingSnap.empty) {
            batch.update(existingSnap.docs[0].ref, childPayload);
        } else {
            const deterministicId = `bundle-${sourceEnrollment.studentId}-${childCourseId}`;
            batch.set(doc(db, "enrollments", deterministicId), {
                ...childPayload,
                progress: 0,
                createdAt: serverTimestamp()
            });
        }

        provisioned++;
    }

    return provisioned;
}

/* ==========================================================
   GRANT BONUS TO EXISTING STUDENTS
   ========================================================== */

grantWordBonusBtn?.addEventListener("click", async () => {

    if (bonusProcessing) return;

    if (!confirm(

        "Grant FREE MS Word access to all eligible " +

        "Excel and Career Development students?\n\n" +

        "Existing valid Word enrollments will not be changed."

    )) {

        return;

    }

    bonusProcessing = true;

    grantWordBonusBtn.disabled = true;

    showLoader();

    let granted = 0;

    let skipped = 0;

    let review = 0;

    let failed = 0;

    try {

        // Load latest enrollment records

        await loadEnrollments();

        const eligibleStudents = new Map();


        // Find qualifying approved enrollments

        enrollments.forEach(item => {

            if (
                !WORD_BONUS_COURSES.has(item.courseId) ||
                !isValidApprovedEnrollment(item) ||
                !item.studentId
            ) {

                return;

            }

            const expiresAt = getBonusExpiration(item);

            if (
                !expiresAt ||
                expiresAt.toMillis() <= Date.now()
            ) {

                review++;

                return;

            }

            const existing = eligibleStudents.get(
                item.studentId
            );

            // Use the qualifying course with later expiry

            if (
                !existing ||
                expiresAt.toMillis() >
                existing.expiresAt.toMillis()
            ) {

                eligibleStudents.set(

                    item.studentId,

                    {

                        enrollment: item,

                        expiresAt: expiresAt

                    }

                );

            }

        });


        // Process each eligible student separately

        for (const item of eligibleStudents.values()) {

            try {

                const batch = writeBatch(db);

                const result = await prepareWordBonus(

                    batch,

                    item.enrollment,

                    item.expiresAt

                );

                if (result === "granted") {

                    await batch.commit();

                    granted++;

                } else if (result === "manual-review") {

                    review++;

                    console.warn(

                        "Word enrollment requires review:",

                        item.enrollment.studentId

                    );

                } else {

                    skipped++;

                }

            } catch (error) {

                failed++;

                console.error(

                    "Bonus enrollment failed:",

                    item.enrollment.studentId,

                    error

                );

            }

        }

        await loadEnrollments();

        alert(

            "MS Word Bonus Processing Completed\n\n" +

            `New bonus access granted: ${granted}\n` +

            `Already enrolled / skipped: ${skipped}\n` +

            `Manual review required: ${review}\n` +

            `Failed: ${failed}`

        );

    } catch (error) {

        console.error(error);

        showToast(

            error.message || "Bonus processing failed.",

            "error"

        );

    } finally {

        bonusProcessing = false;

        grantWordBonusBtn.disabled = false;

        hideLoader();

    }

});

/* ==========================================================================
   APPROVE MODAL EVENTS
   ========================================================================== */

cancelApprove.addEventListener("click", () => {
    approveModal.classList.add("hidden");
    selectedEnrollmentId = null;
});

confirmApprove.addEventListener("click", async () => {

    if (!selectedEnrollmentId || bonusProcessing) {

        return;

    }

    const enrollmentId = selectedEnrollmentId;

    const enrollment = enrollments.find(

        item => item.id === enrollmentId

    );

    if (!enrollment) {

    return;

}


/* VALIDATE PAYMENT BEFORE APPROVAL */

let paymentData;

try {

    paymentData = getApprovalPaymentData();

} catch (error) {

    alert(error.message);

    return;

}


/* EXISTING APPROVAL PROCESS */

bonusProcessing = true;

    confirmApprove.disabled = true;

    approveModal.classList.add("hidden");

    showLoader();

    try {

        // Existing 5-year course access policy

        const fiveYearsFromNow = new Date();

        fiveYearsFromNow.setFullYear(

            fiveYearsFromNow.getFullYear() + 5

        );

        const expiresAt = Timestamp.fromDate(

            fiveYearsFromNow

        );


        // Preserve existing module access selections

        const selectedModules = Array.from(

            document.querySelectorAll(

                ".module-access-checkbox:checked"

            )

        ).map(checkbox => checkbox.value);


        // Approve main course and bonus together

        const batch = writeBatch(db);

        batch.update(

    doc(db, "enrollments", enrollmentId),

    {

        ...paymentData,

        approvalStatus: "Approved",

        accessGranted: true,

        approvedBy: auth.currentUser.uid,

        approvedAt: serverTimestamp(),

        expiresAt: expiresAt,

        allowedModules: selectedModules

    }

);


        // Automatically prepare Word bonus

        const bonusResult = await prepareWordBonus(

            batch,

            enrollment,

            expiresAt

        );

        const bundledCount = await expandBundleEnrollments(
            batch,
            enrollment,
            expiresAt
        );


        // Save both changes together

        await batch.commit();

        if (bundledCount > 0) {
            showToast(
                `Enrollment Approved + ${bundledCount} Bundle Courses Unlocked!`
            );
        } else if (bonusResult === "granted") {
            showToast(
                "Enrollment Approved + FREE MS Word Access Granted!"
            );
        } else if (bonusResult === "already-enrolled") {
            showToast(
                "Enrollment Approved. Student already has Word access."
            );
        } else if (bonusResult === "manual-review") {
            showToast(
                "Enrollment Approved. Existing Word record requires review."
            );
        } else {
            showToast(
                "Enrollment Approved (5-Year Access Granted)."
            );
        }

        selectedEnrollmentId = null;

        await loadEnrollments();

    } catch (error) {

        console.error(error);

        showToast(

            error.message || "Unable to approve enrollment.",

            "error"

        );

    } finally {

        bonusProcessing = false;

        confirmApprove.disabled = false;

        hideLoader();

    }

});