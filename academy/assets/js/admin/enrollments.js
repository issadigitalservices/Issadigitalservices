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

/* ==========================================================================
   STATE
   ========================================================================== */

let enrollments = [];
let filtered = [];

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

    filtered.forEach(item => {
        table.innerHTML += `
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
            </td>
            <td>
                ${item.currency || "₹"} ${item.coursePrice || item.price || 999}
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
        `;
    });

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

        moduleAccessList.innerHTML = modules.map(module => `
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
                >

                <span>
                    Module ${module.order || ""}: ${module.title || "Untitled Module"}
                </span>
            </label>
        `).join("");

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
   APPROVE MODAL EVENTS
   ========================================================================== */

cancelApprove.addEventListener("click", () => {
    approveModal.classList.add("hidden");
    selectedEnrollmentId = null;
});

confirmApprove.addEventListener("click", async () => {
    if (!selectedEnrollmentId) {
        return;
    }

    approveModal.classList.add("hidden");
    showLoader();

    try {
        // Calculate 1 Year Access Expiration Date from today
        const fiveYearsFromNow = new Date();
        fiveYearsFromNow.setFullYear(fiveYearsFromNow.getFullYear() + 5);

        const selectedModules = Array.from(
    document.querySelectorAll(".module-access-checkbox:checked")
).map(checkbox => checkbox.value);

await updateDoc(
    doc(db, "enrollments", selectedEnrollmentId),
    {
        approvalStatus: "Approved",
        paymentStatus: "Paid",
        accessGranted: true,
        approvedBy: auth.currentUser.uid,
        approvedAt: serverTimestamp(),
        expiresAt: Timestamp.fromDate(fiveYearsFromNow),
        allowedModules: selectedModules
    }
);

        showToast("Enrollment Approved (5-Year Access Granted).");

        selectedEnrollmentId = null;
        await loadEnrollments();

    } catch (error) {
        console.error(error);
        showToast(error.message, "error");
    }

    hideLoader();
});