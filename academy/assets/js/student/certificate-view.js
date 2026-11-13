"use strict";

/* ==========================================================================
   ISSA Academy
   Certificate View
   ========================================================================== */

import {
    auth,
    db
} from "../core/firebase-config.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";

import {
    doc,
    getDoc,
    collection,
    query,
    where,
    getDocs
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

/* ==========================================================================
   URL
   ========================================================================== */

const params = new URLSearchParams(location.search);
const courseId = params.get("courseId");

/* ==========================================================================
   DOM
   ========================================================================== */

const certificateWrapper = document.getElementById("certificateWrapper");
const academyLogo = document.getElementById("academyLogo");
const academyName = document.getElementById("academyName");
const studentName = document.getElementById("studentName");
const courseName = document.getElementById("courseName");
const certificateNumber = document.getElementById("certificateNumber");
const issueDate = document.getElementById("issueDate");
const signatureImage = document.getElementById("signatureImage");
const instructorName = document.getElementById("instructorName");
const designation = document.getElementById("designation");
const pageLoader = document.getElementById("pageLoader");
const toastContainer = document.getElementById("toastContainer");
const backBtn = document.getElementById("backBtn");
const printBtn = document.getElementById("printBtn");
const qrCode = document.getElementById("qrCode");

/* ==========================================================================
   GLOBAL
   ========================================================================== */

let currentUser = null;

/* ==========================================================================
   AUTH
   ========================================================================== */

onAuthStateChanged(auth, async user => {
    if (!user) {
        location.replace("login.html");
        return;
    }

    currentUser = user;

    if (!courseId) {
        location.href = "dashboard.html";
        return;
    }

    showLoader();
    const hasCertificate = await loadCertificate();

    if (hasCertificate) {
        await loadAcademySettings();
        // Reveal certificate wrapper only after dynamic data load finishes
        if (certificateWrapper) {
            certificateWrapper.classList.remove("hidden");
        }
    }

    hideLoader();
});

/* ==========================================================================
   LOAD CERTIFICATE
   ========================================================================== */

async function loadCertificate() {
    try {
        const snapshot = await getDocs(
            query(
                collection(db, "certificates"),
                where("studentId", "==", currentUser.uid),
                where("courseId", "==", courseId)
            )
        );

        if (snapshot.empty) {
            showToast("No certificate found for this course.", "error");
            setTimeout(() => {
                location.href = "dashboard.html";
            }, 1800);
            return false;
        }

        const data = snapshot.docs[0].data();

        // Convert student name to UPPERCASE dynamically
        const rawName = data.studentName || "-";
        studentName.textContent = rawName !== "-" ? rawName.toUpperCase() : "-";

        courseName.textContent = data.courseName || "-";
        certificateNumber.textContent = data.certificateNumber || "-";

        if (data.issueDate || data.issuedAt) {
            let date;
            const rawDate = data.issueDate || data.issuedAt;

            if (typeof rawDate.toDate === "function") {
                date = rawDate.toDate();
            } else {
                date = new Date(rawDate);
            }

            issueDate.textContent = date.toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "long",
                year: "numeric"
            });
        } else {
            issueDate.textContent = "-";
        }

        /* ======================================================================
            QR CODE
            ====================================================================== */

        const verifyUrl = `${location.origin}/academy/student/certificate-verify.html?certificate=${encodeURIComponent(data.certificateNumber || "")}`;

        qrCode.innerHTML = "";

        // Generate crisp vector-based QR code natively using qrcode.js
        new QRCode(qrCode, {
            text: verifyUrl,
            width: 85,
            height: 85,
            colorDark: "#031b33",
            colorLight: "#ffffff",
            correctLevel: QRCode.CorrectLevel.H
        });

        return true;

    } catch (error) {
        console.error("Error loading certificate:", error);
        showToast("Error loading certificate.", "error");
        setTimeout(() => {
            location.href = "dashboard.html";
        }, 1800);
        return false;
    }
}

/* ==========================================================================
   LOAD SETTINGS
   ========================================================================== */

       
async function loadAcademySettings() {
    try {
        const snapshot = await getDoc(
            doc(db, "settings", "academy")
        );

        if (snapshot.exists()) {
            const settings = snapshot.data();
            academyName.textContent =
                settings.academyName || "ISSA Academy";
        }

        // Display instructor name instead of signature image
        instructorName.textContent = "MOHAMMED ARSAD K";
        instructorName.classList.remove("hidden");

        if (signatureImage) {
            signatureImage.classList.add("hidden");
        }

        designation.textContent = "Founder & Instructor";

    } catch (error) {
        console.error("Error loading academy settings:", error);
    }
}


/* ==========================================================================
   BUTTONS
   ========================================================================== */

backBtn.addEventListener("click", () => {
    history.back();
});


printBtn.addEventListener("click", async () => {
    try {
        showLoader();

        if (document.fonts) {
            await document.fonts.ready;
        }

        const certificate = document.querySelector(
            ".certificate-border"
        );

        const canvas = await html2canvas(certificate, {
            scale: 4,
            useCORS: true,
            backgroundColor: "#faf9f5",
            logging: false,
            imageTimeout: 15000
        });

        const image = canvas.toDataURL("image/jpeg", 0.98);

        const { jsPDF } = window.jspdf;

        const pdf = new jsPDF({
            orientation: "landscape",
            unit: "mm",
            format: "a4",
            compress: true
        });

        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();

        const imageRatio = canvas.width / canvas.height;
        const pageRatio = pageWidth / pageHeight;

        let width = pageWidth;
        let height = pageHeight;

        if (imageRatio > pageRatio) {
            height = pageWidth / imageRatio;
        } else {
            width = pageHeight * imageRatio;
        }

        const x = (pageWidth - width) / 2;
        const y = (pageHeight - height) / 2;

        pdf.addImage(
            image,
            "JPEG",
            x,
            y,
            width,
            height,
            undefined,
            "FAST"
        );

        pdf.save(
            `${certificateNumber.textContent.trim() || "Certificate"}.pdf`
        );

    } catch (error) {
        console.error("PDF generation failed:", error);
        showToast(
            "Failed to generate PDF. Please try again.",
            "error"
        );
    } finally {
        hideLoader();
    }
});


/* ==========================================================================
   LOADER & TOAST
   ========================================================================== */

function showLoader() {
    if (pageLoader) pageLoader.classList.remove("hidden");
}

function hideLoader() {
    if (pageLoader) pageLoader.classList.add("hidden");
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