"use strict";

/* ==========================================================
   ISSA ACADEMY - ADMIN PAYMENTS
   ========================================================== */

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
    orderBy,
    doc,
    runTransaction,
    serverTimestamp,
    Timestamp
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";


/* ==========================================================
   DOM ELEMENTS
   ========================================================== */

const $ = id => document.getElementById(id);

const paymentTable = $("paymentTable");
const searchInput = $("searchInput");
const statusFilter = $("statusFilter");
const courseFilter = $("courseFilter");
const emptyState = $("emptyState");
const loader = $("pageLoader");
const toastContainer = $("toastContainer");

const modal = $("managePaymentModal");

const editAgreedFee = $("editAgreedFee");
const historicalAmountPaid = $("historicalAmountPaid");
const newPaymentAmount = $("newPaymentAmount");
const editPaymentDueDate = $("editPaymentDueDate");

const savePaymentEdit = $("savePaymentEdit");


/* ==========================================================
   STATE
   ========================================================== */

let payments = [];

let selectedPayment = null;

let savingPayment = false;


/* ==========================================================
   AUTHENTICATION
   ========================================================== */

onAuthStateChanged(auth, async user => {

    if (!user) {

        location.replace("../student/login.html");

        return;

    }

    showLoader();

    try {

        await loadPayments();

    } finally {

        hideLoader();

    }

});


/* ==========================================================
   HELPERS
   ========================================================== */

function roundMoney(value) {

    return Math.round(
        (Number(value) + Number.EPSILON) * 100
    ) / 100;

}


function money(value) {

    if (value === null || value === undefined) {

        return "—";

    }

    return "₹" + Number(value).toLocaleString("en-IN", {

        minimumFractionDigits: 0,

        maximumFractionDigits: 2

    });

}


function escapeHTML(value) {

    return String(value ?? "").replace(

        /[&<>"']/g,

        character => ({

            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"

        })[character]

    );

}


function toDate(value) {

    if (!value) return null;

    const date = typeof value.toDate === "function"

        ? value.toDate()

        : new Date(value);

    return Number.isFinite(date.getTime())

        ? date

        : null;

}


function formatDate(value) {

    const date = toDate(value);

    if (!date) return "—";

    return date.toLocaleDateString("en-IN", {

        day: "numeric",

        month: "short",

        year: "numeric"

    });

}


function localDateString(date = new Date()) {

    return [

        date.getFullYear(),

        String(date.getMonth() + 1).padStart(2, "0"),

        String(date.getDate()).padStart(2, "0")

    ].join("-");

}


function dateAfterDays(days) {

    const date = new Date();

    date.setDate(date.getDate() + days);

    return localDateString(date);

}


function originalFeeOf(item) {

    const value = Number(

        item.originalCourseFee ??

        item.coursePrice ??

        item.price ??

        0

    );

    return Number.isFinite(value) && value >= 0

        ? roundMoney(value)

        : 0;

}


function isFreeBonus(item) {

    return item.enrollmentType === "Free Bonus";

}


function hasVerifiedPayment(item) {

    return (

        item.paymentRecordVersion === 1 &&

        typeof item.agreedFee === "number" &&

        typeof item.amountPaid === "number" &&

        Number.isFinite(item.agreedFee) &&

        Number.isFinite(item.amountPaid) &&

        item.agreedFee >= 0 &&

        item.amountPaid >= 0 &&

        item.amountPaid <= item.agreedFee

    );

}


/* ==========================================================
   PAYMENT STATUS
   ========================================================== */

function getPaymentDetails(item) {

    const originalFee = originalFeeOf(item);

    if (item.approvalStatus === "Pending") {

        return {

            fee: null,

            paid: null,

            balance: null,

            discount: 0,

            status: "Pending"

        };

    }

    if (item.approvalStatus === "Rejected") {

        return {

            fee: null,

            paid: null,

            balance: null,

            discount: 0,

            status: "Rejected"

        };

    }

    if (isFreeBonus(item)) {

        return {

            fee: 0,

            paid: 0,

            balance: 0,

            discount: 0,

            status: "Free"

        };

    }

    if (!hasVerifiedPayment(item)) {

    return {

        fee: originalFee,

        paid: originalFee,

        balance: 0,

        discount: 0,

        status: originalFee === 0
            ? "Free"
            : "Paid"

    };

}

    const fee = roundMoney(item.agreedFee);

    const paid = roundMoney(item.amountPaid);

    const balance = roundMoney(

        Math.max(0, fee - paid)

    );

    const discount = roundMoney(

        Math.max(0, originalFee - fee)

    );

    const dueDate = toDate(item.paymentDueDate);

    let status;

    if (fee === 0) {

        status = "Free";

    } else if (balance === 0) {

        status = "Paid";

    } else if (dueDate && dueDate.getTime() < Date.now()) {

        status = "Overdue";

    } else if (paid > 0) {

        status = "Partial";

    } else {

        status = "Unpaid";

    }

    return {

        fee,

        paid,

        balance,

        discount,

        status

    };

}


/* ==========================================================
   LOAD PAYMENT RECORDS
   ========================================================== */

async function loadPayments() {

    try {

        const snapshot = await getDocs(

            query(

                collection(db, "enrollments"),

                orderBy("createdAt", "desc")

            )

        );

        payments = snapshot.docs.map(item => ({

            ...item.data(),

            id: item.id

        }));

        populateCourseFilter();

        updateStatistics();

        applyFilters();

    } catch (error) {

        console.error(error);

        showToast("Unable to load payments.", "error");

    }

}


/* ==========================================================
   COURSE FILTER
   ========================================================== */

function populateCourseFilter() {

    const previousValue = courseFilter.value;

    const courses = [...new Set(

        payments.map(item => item.courseName)

            .filter(Boolean)

    )].sort();

    courseFilter.innerHTML =

        '<option value="">All Courses</option>';

    courses.forEach(course => {

        const option = document.createElement("option");

        option.value = course;

        option.textContent = course;

        courseFilter.appendChild(option);

    });

    courseFilter.value = previousValue;

}


/* ==========================================================
   STATISTICS
   ========================================================== */

function updateStatistics() {

    let agreed = 0;

    let received = 0;

    let outstanding = 0;

    let overdue = 0;

    let discounts = 0;

        payments.forEach(item => {

        if (item.approvalStatus !== "Approved") {

            return;

        }

        const details = getPaymentDetails(item);

        
        agreed += details.fee ?? 0;

        received += details.paid ?? 0;

        outstanding += details.balance ?? 0;

        discounts += details.discount ?? 0;

        if (details.status === "Overdue") {

            overdue += details.balance;

        }

    });

    $("totalAgreedFees").textContent = money(agreed);

    $("totalRevenue").textContent = money(received);

    $("totalOutstanding").textContent = money(outstanding);

    $("totalOverdue").textContent = money(overdue);

    $("totalDiscounts").textContent = money(discounts);

    

}


/* ==========================================================
   SEARCH AND FILTER
   ========================================================== */

searchInput.addEventListener("input", applyFilters);

statusFilter.addEventListener("change", applyFilters);

courseFilter.addEventListener("change", applyFilters);


function applyFilters() {

    const keyword = searchInput.value.trim().toLowerCase();

    const status = statusFilter.value;

    const course = courseFilter.value;

    const filtered = payments.filter(item => {

        const searchText = [

            item.studentName,

            item.studentEmail,

            item.studentMobile,

            item.courseName

        ].join(" ").toLowerCase();

        const details = getPaymentDetails(item);

        return (

            searchText.includes(keyword) &&

            (!status || details.status === status) &&

            (!course || item.courseName === course)

        );

    });

    renderPayments(filtered);

}


/* ==========================================================
   RENDER PAYMENT TABLE
   ========================================================== */

function renderPayments(items) {

    emptyState.classList.toggle(

        "hidden",

        items.length > 0

    );

    paymentTable.innerHTML = items.map(item => {

        const details = getPaymentDetails(item);

        const statusClass = details.status

            .toLowerCase()

            .replace(/\s+/g, "-");

        let action = "—";

        if (item.approvalStatus === "Pending") {

            action = `

                <a href="enrollments.html"
                   class="payment-enrollment-link">

                    Go to Enrollments

                </a>

            `;

        } else if (

            item.approvalStatus === "Approved" &&

            !isFreeBonus(item)

        ) {

            action = `

                <button
                    type="button"
                    class="btn-manage-payment"
                    data-id="${escapeHTML(item.id)}">

                    <i class="fa-solid fa-wallet"></i>

                    Manage

                </button>

            `;

        } else if (isFreeBonus(item)) {

            action = `

                <span class="free-payment-label">

                    <i class="fa-solid fa-gift"></i>

                    Free Bonus

                </span>

            `;

        }

        return `

            <tr>

                <td>

                    <div class="student-info">

                        <strong>
                            ${escapeHTML(item.studentName || "-")}
                        </strong>

                        <small>
                            ${escapeHTML(item.studentEmail || "")}
                        </small>

                        <small>
                            ${escapeHTML(item.studentMobile || "")}
                        </small>

                    </div>

                </td>

                <td>

                    ${escapeHTML(item.courseName || "-")}

                    ${isFreeBonus(item) ? `

                        <small class="free-payment-label">
                            Free Bonus Course
                        </small>

                    ` : ""}

                </td>

                <td>${money(details.fee)}</td>

                <td class="amount-received">

                    ${money(details.paid)}

                </td>

                <td class="${details.balance > 0

                    ? "amount-outstanding"

                    : ""}">

                    ${money(details.balance)}

                </td>

                <td>

                    ${details.balance > 0

                        ? formatDate(item.paymentDueDate)

                        : "—"}

                </td>

                <td>

                    <span class="payment-status ${statusClass}">

                        ${details.status}

                    </span>

                </td>

                <td>${action}</td>

            </tr>

        `;

    }).join("");

}


/* ==========================================================
   MANAGE PAYMENT BUTTON
   ========================================================== */

paymentTable.addEventListener("click", event => {

    const button = event.target.closest(

        ".btn-manage-payment"

    );

    if (!button) return;

    openPaymentModal(button.dataset.id);

});


/* ==========================================================
   OPEN PAYMENT MODAL
   ========================================================== */

function openPaymentModal(id) {

    const item = payments.find(

        payment => payment.id === id

    );

    if (

        !item ||

        item.approvalStatus !== "Approved" ||

        isFreeBonus(item)

    ) {

        return;

    }

    selectedPayment = item;

    const details = getPaymentDetails(item);

    $("paymentStudentName").textContent =
        item.studentName || "-";

    $("paymentCourseName").textContent =
        item.courseName || "-";

    $("historicalPaymentSection").hidden = false;

    $("addInstallmentSection").hidden = false;

    editAgreedFee.value = details.fee;

    historicalAmountPaid.value = details.paid;

    newPaymentAmount.value = "";

    const existingDueDate =
        toDate(item.paymentDueDate);

    editPaymentDueDate.value = existingDueDate

        ? localDateString(existingDueDate)

        : dateAfterDays(30);

    renderPaymentHistory(item);

    updateModalSummary();

    modal.showModal();

}


/* ==========================================================
   PAYMENT HISTORY
   ========================================================== */

function renderPaymentHistory(item) {

    const history = Array.isArray(item.paymentHistory)

        ? item.paymentHistory

        : [];

    const historyList = $("paymentHistoryList");

    if (history.length === 0) {

        const details = getPaymentDetails(item);

        if (

            !hasVerifiedPayment(item) &&

            details.paid > 0

        ) {

            historyList.innerHTML = `

                <div class="payment-history-row">

                    <div>

                        <strong>
                            Historical Payment
                        </strong>

                        <small>
                            Assumed fully paid
                        </small>

                    </div>

                    <strong class="amount-received">

                        ${money(details.paid)}

                    </strong>

                </div>

            `;

        } else {

            historyList.innerHTML = `

                <p class="no-payment-history">

                    No recorded payment history.

                </p>

            `;

        }

        return;

    }

    historyList.innerHTML = history.map((entry, index) => {

        const title =

            entry.type === "Historical"

                ? "Historical Payment"

                : entry.type === "Correction"

                    ? "Payment Correction"

                    : `Payment ${index + 1}`;

        const dateLabel =

            entry.type === "Historical" ||

            entry.type === "Correction"

                ? "Recorded: " + formatDate(entry.recordedAt)

                : formatDate(entry.paymentDate);

        const amountClass = entry.amount < 0

            ? "amount-outstanding"

            : "amount-received";

        return `

            <div class="payment-history-row">

                <div>

                    <strong>${title}</strong>

                    <small>${dateLabel}</small>

                </div>

                <strong class="${amountClass}">

                    ${money(entry.amount)}

                </strong>

            </div>

        `;

    }).join("");

}


/* ==========================================================
   LIVE PAYMENT CALCULATIONS
   ========================================================== */

function updateModalSummary() {

    if (!selectedPayment) return;

    const fee = roundMoney(
        editAgreedFee.value || 0
    );

    const previousPaid = roundMoney(
        historicalAmountPaid.value || 0
    );

    const additionalPayment = roundMoney(
        newPaymentAmount.value || 0
    );

    const paid = roundMoney(
        previousPaid + additionalPayment
    );

    const balance = roundMoney(
        Math.max(0, fee - paid)
    );

    $("modalAgreedFee").textContent =
        money(fee);

    $("modalAmountPaid").textContent =
        money(paid);

    $("modalOutstanding").textContent =
        money(balance);

    $("manageDeadlineSection").hidden =
        balance <= 0;

    $("modalOutstanding").style.color =
        balance > 0 ? "#b45309" : "#15803d";

    savePaymentEdit.disabled =

        savingPayment ||

        editAgreedFee.value.trim() === "" ||

        historicalAmountPaid.value.trim() === "" ||

        !Number.isFinite(fee) ||

        !Number.isFinite(paid) ||

        paid > fee ||

        fee < 0 ||

        previousPaid < 0 ||

        additionalPayment < 0;

}


/* ==========================================================
   SAVE PAYMENT
   ========================================================== */

savePaymentEdit.addEventListener("click", async () => {

    if (!selectedPayment || savingPayment) return;

    const item = selectedPayment;

const needsReview = !hasVerifiedPayment(item);

if (

    editAgreedFee.value.trim() === "" ||

    historicalAmountPaid.value.trim() === ""

) {

    alert("Enter the agreed fee and received amount.");

    return;

}

const fee = roundMoney(
    editAgreedFee.value
);

const previousPaid = roundMoney(
    historicalAmountPaid.value
);

const additionalPayment = roundMoney(
    newPaymentAmount.value || 0
);

const paid = roundMoney(
    previousPaid + additionalPayment
);
    if (

        !Number.isFinite(fee) ||

        !Number.isFinite(paid) ||

        !Number.isFinite(additionalPayment) ||

        fee < 0 ||

        previousPaid < 0 ||

        additionalPayment < 0 ||

        paid > fee

    ) {

        alert("Invalid payment amount.");

        return;

    }

    const balance = roundMoney(fee - paid);

    let dueDate = null;

    if (balance > 0) {

        if (!editPaymentDueDate.value) {

            alert("Select a payment due date.");

            return;

        }

        const date = new Date(

            `${editPaymentDueDate.value}T23:59:59.999`

        );

        if (!Number.isFinite(date.getTime())) {

            alert("Invalid due date.");

            return;

        }

        dueDate = Timestamp.fromDate(date);

    }

    if (!confirm(

        `Save payment details?\n\n` +

        `Agreed Fee: ${money(fee)}\n` +

        `Total Received: ${money(paid)}\n` +

        `Outstanding: ${money(balance)}`

    )) {

        return;

    }

    savingPayment = true;

    savePaymentEdit.disabled = true;

    savePaymentEdit.textContent = "Saving...";

    const paymentId = crypto.randomUUID();

    const recordedAt = Timestamp.now();

    try {

        const enrollmentRef = doc(

            db,

            "enrollments",

            item.id

        );

        await runTransaction(db, async transaction => {

            const snapshot = await transaction.get(

                enrollmentRef

            );

            if (!snapshot.exists()) {

                throw new Error("Enrollment not found.");

            }

            const latest = snapshot.data();

            if (

                latest.approvalStatus !== "Approved" ||

                isFreeBonus(latest)

            ) {

                throw new Error(

                    "Enrollment is no longer eligible for payment editing."

                );

            }

            /* PREVENT OVERWRITING ANOTHER ADMIN UPDATE */

            const previousVersion = item.paymentUpdatedAt

                ?.toMillis?.() ?? null;

            const latestVersion = latest.paymentUpdatedAt

                ?.toMillis?.() ?? null;

            if (

                previousVersion !== latestVersion ||

                latest.amountPaid !== item.amountPaid ||

                latest.agreedFee !== item.agreedFee ||

                latest.paymentRecordVersion !== item.paymentRecordVersion

            ) {

                throw new Error(

                    "Payment was updated elsewhere. Refresh and try again."

                );

            }

            const history = Array.isArray(latest.paymentHistory)

                ? [...latest.paymentHistory]

                : [];

            /* HISTORICAL PAYMENT AND CORRECTIONS */

if (needsReview) {

    if (previousPaid > 0) {

        history.push({

            id: crypto.randomUUID(),

            type: "Historical",

            amount: previousPaid,

            paymentDate: null,

            recordedAt,

            recordedBy: auth.currentUser.uid

        });

    }

} else {

    const correction = roundMoney(

        previousPaid - latest.amountPaid

    );

    if (correction !== 0) {

        history.push({

            id: crypto.randomUUID(),

            type: "Correction",

            amount: correction,

            paymentDate: null,

            recordedAt,

            recordedBy: auth.currentUser.uid

        });

    }

}

            /* NEW INSTALLMENT */

            if (additionalPayment > 0) {

                history.push({

                    id: paymentId,

                    type: "Installment",

                    amount: additionalPayment,

                    paymentDate: recordedAt,

                    recordedAt,

                    recordedBy: auth.currentUser.uid

                });

            }

            const originalFee = originalFeeOf(latest);

            let paymentStatus;

            if (fee === 0) {

                paymentStatus = "Not Required";

            } else if (balance === 0) {

                paymentStatus = "Paid";

            } else if (paid > 0) {

                paymentStatus = "Partial";

            } else {

                paymentStatus = "Unpaid";

            }

            /* UPDATE PAYMENT FIELDS ONLY */

            transaction.update(enrollmentRef, {

                paymentRecordVersion: 1,

                originalCourseFee: originalFee,

                agreedFee: fee,

                amountPaid: paid,

                balanceDue: balance,

                discountAmount: roundMoney(

                    Math.max(0, originalFee - fee)

                ),

                paymentStatus,

                paymentDueDate: dueDate,

                paymentPeriodDays: dueDate

                    ? Math.max(

                        0,

                        Math.ceil(

                            (dueDate.toMillis() - Date.now())

                            / 86400000

                        )

                    )

                    : 0,

                paymentHistory: history,

                paymentUpdatedAt: serverTimestamp(),

                paymentUpdatedBy: auth.currentUser.uid

            });

        });

        modal.close();

        selectedPayment = null;

        showToast("Payment updated successfully.");

        showLoader();

        await loadPayments();

    } catch (error) {

        console.error(error);

        alert(error.message || "Unable to save payment.");

    } finally {

        savingPayment = false;

        savePaymentEdit.disabled = false;

        savePaymentEdit.textContent = "Save Payment";

        hideLoader();

        updateModalSummary();

    }

});


/* ==========================================================
   CLOSE MODAL
   ========================================================== */

function closePaymentModal() {

    if (savingPayment) return;

    modal.close();

    selectedPayment = null;

}


$("closePaymentModal").addEventListener(

    "click",

    closePaymentModal

);

$("cancelPaymentEdit").addEventListener(

    "click",

    closePaymentModal

);

modal.addEventListener("cancel", event => {

    if (savingPayment) {

        event.preventDefault();

    }

});


/* ==========================================================
   LOADER
   ========================================================== */

function showLoader() {

    loader?.classList.remove("hidden");

}


function hideLoader() {

    loader?.classList.add("hidden");

}


/* ==========================================================
   TOAST
   ========================================================== */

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