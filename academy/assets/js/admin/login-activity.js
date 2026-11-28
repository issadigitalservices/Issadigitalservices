
"use strict";

/* ==========================================================
   ISSA Academy - Admin Login Activity
   ========================================================== */

import {
    requireAdmin
} from "../core/auth-guard.js";

import {
    getLoginActivity
} from "../core/firestore-service.js";

/* ADMIN ACCESS */

await requireAdmin();

/* DOM ELEMENTS */

const totalLogins =
    document.getElementById("totalLogins");

const studentsTracked =
    document.getElementById("studentsTracked");

const multipleDeviceAccounts =
    document.getElementById("multipleDeviceAccounts");

const multipleDeviceCard =
    document.getElementById("multipleDeviceCard");

const activitySearch =
    document.getElementById("activitySearch");

const activityFilter =
    document.getElementById("activityFilter");

const activityTableBody =
    document.getElementById("activityTableBody");

const activityTableHead =
    document.getElementById("activityTableHead");

const resetActivityFilter =
    document.getElementById("resetActivityFilter");

const activityResultCount =
    document.getElementById("activityResultCount");

/* STATE */

let allActivity = [];
let groupedStudents = [];
let expandedStudents = new Set();
let loadStatus = "loading";
let loadError = "";

/* ESCAPE HTML */

function escapeHtml(value = "") {

    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");

}

/* DATE HELPERS */

function getTime(value) {

    if (!value) return 0;

    const date = value?.toDate
        ? value.toDate()
        : new Date(value);

    return Number.isNaN(date.getTime())
        ? 0
        : date.getTime();

}

function formatDate(value) {

    const time = getTime(value);

    if (!time) return "Unknown";

    return new Date(time).toLocaleString(
        undefined,
        {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        }
    );

}

/* DEVICE ICON */

function deviceIcon(type) {

    return String(type)
        .toLowerCase()
        .includes("mobile")
        ? "fa-mobile-screen"
        : "fa-desktop";

}

/* GROUP STUDENTS AND UNIQUE DEVICES */

function groupStudents() {

    const studentMap = new Map();

    allActivity.forEach(item => {

        if (!item.studentId) return;

        if (!studentMap.has(item.studentId)) {

            studentMap.set(item.studentId, {

                studentId: item.studentId,
                studentName: item.studentName || "",
                email: item.email || "",
                loginCount: 0,
                lastLogin: item.loginAt,
                devices: new Map()

            });

        }

        const student =
            studentMap.get(item.studentId);

        student.loginCount++;

        if (!student.studentName && item.studentName) {
            student.studentName = item.studentName;
        }

        if (!student.email && item.email) {
            student.email = item.email;
        }

        if (
            getTime(item.loginAt) >
            getTime(student.lastLogin)
        ) {

            student.lastLogin = item.loginAt;

            student.studentName =
                item.studentName || student.studentName;

            student.email =
                item.email || student.email;

        }

        if (item.deviceId) {

            const existingDevice =
                student.devices.get(item.deviceId);

            if (!existingDevice) {

                student.devices.set(item.deviceId, {

                    ...item,
                    loginCount: 1

                });

            } else {

                const loginCount =
                    existingDevice.loginCount + 1;

                if (
                    getTime(item.loginAt) >
                    getTime(existingDevice.loginAt)
                ) {

                    student.devices.set(item.deviceId, {

                        ...item,
                        loginCount

                    });

                } else {

                    existingDevice.loginCount =
                        loginCount;

                }

            }

        }

    });

    groupedStudents = Array.from(
        studentMap.values()
    ).map(student => ({

        ...student,

        deviceCount: student.devices.size,

        devices: Array.from(
            student.devices.values()
        ).sort((a, b) =>
            getTime(b.loginAt) -
            getTime(a.loginAt)
        )

    }));

    groupedStudents.sort((a, b) =>

        b.deviceCount - a.deviceCount ||

        getTime(b.lastLogin) -
        getTime(a.lastLogin)

    );

}

/* UPDATE SUMMARY CARDS */

function updateSummary() {

    totalLogins.textContent =
        allActivity.length;

    studentsTracked.textContent =
        groupedStudents.length;

    multipleDeviceAccounts.textContent =
        groupedStudents.filter(
            student => student.deviceCount > 1
        ).length;

}

/* SEARCH HELPER */

function matchesSearch(item, search) {

    const value = [

        item.email,
        item.studentName,
        item.studentId,
        item.browser,
        item.operatingSystem,
        item.deviceType,
        item.deviceId

    ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

    return value.includes(search);

}

/* EMPTY STATE */

function showEmpty(message) {

    activityTableBody.innerHTML = `

        <tr>
            <td colspan="7" class="empty-state">
                ${escapeHtml(message)}
            </td>
        </tr>

    `;

}

/* ORIGINAL LOGIN ACTIVITY VIEW */

function renderAllLogins(search) {

    activityTableHead.innerHTML = `

        <tr>
            <th>Student</th>
            <th>Email</th>
            <th>Login Time</th>
            <th>Device</th>
            <th>OS</th>
            <th>Browser</th>
            <th>Device ID</th>
        </tr>

    `;

    const filtered = allActivity.filter(
        item => matchesSearch(item, search)
    );

    activityResultCount.textContent =
        `${filtered.length} login records`;

    if (!filtered.length) {

        showEmpty("No login activity found.");
        return;

    }

    activityTableBody.innerHTML =
        filtered.map(item => `

        <tr>

            <td>

                <strong>
                    ${escapeHtml(
                        item.studentName || "Student"
                    )}
                </strong>

                <br>

                <small style="color:#64748b;">
                    ${escapeHtml(item.studentId || "")}
                </small>

            </td>

            <td>
                ${escapeHtml(item.email || "")}
            </td>

            <td>
                ${formatDate(item.loginAt)}
            </td>

            <td>

                <span class="device-badge">

                    <i class="fa-solid
                        ${deviceIcon(item.deviceType)}">
                    </i>

                    ${escapeHtml(
                        item.deviceType || "Unknown"
                    )}

                </span>

            </td>

            <td>
                ${escapeHtml(
                    item.operatingSystem || "Unknown"
                )}
            </td>

            <td>
                ${escapeHtml(item.browser || "Unknown")}
            </td>

            <td>

                <small style="
                    color:#64748b;
                    word-break:break-all;
                ">

                    ${escapeHtml(
                        item.deviceId || "Unknown"
                    )}

                </small>

            </td>

        </tr>

    `).join("");

}

/* INDIVIDUAL DEVICE DETAILS */

function renderDeviceDetails(student) {

    return `

        <tr class="device-details-row">

            <td colspan="7">

                <strong>
                    Registered Device Activity
                </strong>

                <div style="
                    overflow-x:auto;
                    margin-top:12px;
                ">

                    <table class="device-details-table">

                        <thead>

                            <tr>
                                <th>Device</th>
                                <th>OS</th>
                                <th>Browser</th>
                                <th>Device ID</th>
                                <th>Total Logins</th>
                                <th>Last Login</th>
                            </tr>

                        </thead>

                        <tbody>

                            ${student.devices.map(device => `

                                <tr>

                                    <td>

                                        <span class="device-badge">

                                            <i class="fa-solid
                                                ${deviceIcon(
                                                    device.deviceType
                                                )}">
                                            </i>

                                            ${escapeHtml(
                                                device.deviceType ||
                                                "Unknown"
                                            )}

                                        </span>

                                    </td>

                                    <td>
                                        ${escapeHtml(
                                            device.operatingSystem ||
                                            "Unknown"
                                        )}
                                    </td>

                                    <td>
                                        ${escapeHtml(
                                            device.browser ||
                                            "Unknown"
                                        )}
                                    </td>

                                    <td style="word-break:break-all;">
                                        ${escapeHtml(
                                            device.deviceId || ""
                                        )}
                                    </td>

                                    <td>
                                        ${device.loginCount}
                                    </td>

                                    <td>
                                        ${formatDate(device.loginAt)}
                                    </td>

                                </tr>

                            `).join("")}

                        </tbody>

                    </table>

                </div>

            </td>

        </tr>

    `;

}

/* GROUPED STUDENT VIEW */

function renderGroupedStudents(filter, search) {

    activityTableHead.innerHTML = `

        <tr>
            <th>No.</th>
            <th>Student</th>
            <th>Email</th>
            <th>Unique Devices</th>
            <th>Total Logins</th>
            <th>Last Login</th>
            <th>Action</th>
        </tr>

    `;

    const filtered = groupedStudents.filter(student => {

        if (
            filter === "multiple" &&
            student.deviceCount <= 1
        ) {
            return false;
        }

        if (
            filter === "single" &&
            student.deviceCount !== 1
        ) {
            return false;
        }

        return matchesSearch(student, search) ||

            student.devices.some(device =>
                matchesSearch(device, search)
            );

    });

    activityResultCount.textContent =
        `${filtered.length} students found`;

    if (!filtered.length) {

        showEmpty("No matching student accounts found.");
        return;

    }

    activityTableBody.innerHTML =
        filtered.map((student, index) => {

            const isExpanded =
                expandedStudents.has(student.studentId);

            return `

                <tr>

                    <td>${index + 1}</td>

                    <td>

                        <strong>
                            ${escapeHtml(
                                student.studentName || "Student"
                            )}
                        </strong>

                        <br>

                        <small style="color:#64748b;">
                            ${escapeHtml(student.studentId)}
                        </small>

                    </td>

                    <td>
                        ${escapeHtml(student.email)}
                    </td>

                    <td>

                        <span class="${
                            student.deviceCount > 1
                                ? "warning-badge"
                                : "device-badge"
                        }">

                            <i class="fa-solid fa-laptop"></i>

                            ${student.deviceCount}

                            ${student.deviceCount === 1
                                ? "Device"
                                : "Devices"}

                        </span>

                    </td>

                    <td>
                        ${student.loginCount}
                    </td>

                    <td>
                        ${formatDate(student.lastLogin)}
                    </td>

                    <td>

                        <button
                            type="button"
                            class="view-devices-btn"
                            data-student-id="${
                                escapeHtml(student.studentId)
                            }"
                            aria-expanded="${isExpanded}">

                            <i class="fa-solid ${
                                isExpanded
                                    ? "fa-chevron-up"
                                    : "fa-eye"
                            }"></i>

                            ${isExpanded
                                ? "Hide Devices"
                                : "View Devices"}

                        </button>

                    </td>

                </tr>

                ${isExpanded
                    ? renderDeviceDetails(student)
                    : ""}

            `;

        }).join("");

}

/* MAIN RENDER FUNCTION */

function renderActivity() {

    if (loadStatus === "loading") {
        showEmpty("Loading login activity...");
        return;
    }

    if (loadStatus === "error") {
        showEmpty(
            "Unable to load login activity. " + loadError
        );
        return;
    }

    const search = activitySearch.value
        .trim()
        .toLowerCase();

    const filter = activityFilter.value;

    multipleDeviceCard.classList.toggle(
        "active",
        filter === "multiple"
    );

    multipleDeviceCard.setAttribute(
        "aria-pressed",
        String(filter === "multiple")
    );

    if (filter === "all") {

        renderAllLogins(search);

    } else {

        renderGroupedStudents(filter, search);

    }

}

/* LOAD LOGIN ACTIVITY */

async function loadActivity() {

    loadStatus = "loading";

    showEmpty("Loading login activity...");

    try {

        const result = await getLoginActivity();

        if (!result.success) {

            loadStatus = "error";

            loadError = result.error || "";

            renderActivity();

            return;

        }

        allActivity = result.data || [];

        groupStudents();

        updateSummary();

        loadStatus = "ready";

        renderActivity();

    } catch (error) {

        console.error(
            "Login activity error:",
            error
        );

        loadStatus = "error";

        loadError = error.message || "";

        renderActivity();

    }

}

/* SEARCH EVENT */

activitySearch.addEventListener(
    "input",
    renderActivity
);

/* FILTER EVENT */

activityFilter.addEventListener(
    "change",
    () => {

        expandedStudents.clear();

        renderActivity();

    }
);

/* MULTIPLE DEVICE CARD CLICK */

multipleDeviceCard.addEventListener(
    "click",
    () => {

        activitySearch.value = "";

        activityFilter.value = "multiple";

        expandedStudents.clear();

        renderActivity();

    }
);

/* RESET FILTER */

resetActivityFilter.addEventListener(
    "click",
    () => {

        activitySearch.value = "";

        activityFilter.value = "all";

        expandedStudents.clear();

        renderActivity();

    }
);

/* VIEW DEVICES BUTTON */

activityTableBody.addEventListener(
    "click",
    event => {

        const button = event.target.closest(
            ".view-devices-btn"
        );

        if (!button) return;

        const studentId =
            button.dataset.studentId;

        if (expandedStudents.has(studentId)) {

            expandedStudents.delete(studentId);

        } else {

            expandedStudents.add(studentId);

        }

        renderActivity();

    }
);

/* START */

loadActivity();
