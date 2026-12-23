// FestFlow Member 5 — Check-in Desk (Phase 1) + Local Aadhaar Matching (Phase 3)

const checkInForm = document.getElementById("checkInForm");
const ticketInput = document.getElementById("ticketInput");
const organiserSelect = document.getElementById("organiserSelect");
const submitBtn = document.getElementById("submitBtn");
const submitSpinner = document.getElementById("submitSpinner");
const submitText = document.getElementById("submitText");
const checkInLockHint = document.getElementById("checkInLockHint");
const feedbackBox = document.getElementById("feedbackBox");
const refreshBtn = document.getElementById("refreshBtn");

// Phase 3 verification elements
const ocrBadge = document.getElementById("ocrBadge");
const verifyModeInputs = document.querySelectorAll('input[name="verifyMode"]');
const aadhaarPanel = document.getElementById("aadhaarPanel");
const altPanel = document.getElementById("altPanel");
const aadhaarInput = document.getElementById("aadhaarInput");
const dropZone = document.getElementById("dropZone");
const documentInput = document.getElementById("documentInput");
const dropMeta = document.getElementById("dropMeta");
const verifyDocBtn = document.getElementById("verifyDocBtn");
const verifySpinner = document.getElementById("verifySpinner");
const verifyBtnText = document.getElementById("verifyBtnText");
const verifyFeedback = document.getElementById("verifyFeedback");
const altMethodSelect = document.getElementById("altMethodSelect");

const kpiCheckedIn = document.getElementById("kpiCheckedIn");
const kpiRate = document.getElementById("kpiRate");
const kpiActive = document.getElementById("kpiActive");
const kpiCancelled = document.getElementById("kpiCancelled");
const kpiEvents = document.getElementById("kpiEvents");
const kpiCapacity = document.getElementById("kpiCapacity");
const kpiAvailable = document.getElementById("kpiAvailable");

const recentEmpty = document.getElementById("recentEmpty");
const recentTable = document.getElementById("recentTable");
const recentBody = document.getElementById("recentBody");

const regCountBadge = document.getElementById("regCountBadge");
const registrationsBody = document.getElementById("registrationsBody");

const categoryFilter = document.getElementById("categoryFilter");
const activeOnlyFilter = document.getElementById("activeOnlyFilter");
const eventsBody = document.getElementById("eventsBody");

const ALLOWED_EXTS = [".jpg", ".jpeg", ".png", ".pdf"];
const MAX_BYTES = 5 * 1024 * 1024;

let cachedEvents = [];
let organisersLoaded = false;
let selectedFile = null;
// Strictly bound to one ticket ID inside the current browser session
let currentVerification = null; // { ticketId, token, maskedNumber }

function formatUtc(isoString) {
    if (!isoString) return "—";
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return isoString;
    return dt.toISOString().replace("T", " ").slice(0, 19);
}

function getVerifyMode() {
    const selected = document.querySelector('input[name="verifyMode"]:checked');
    return selected ? selected.value : "aadhaar";
}

function showBanner(element, variant, title, message, teamMembers = []) {
    element.className = `feedback feedback-${variant}`;
    element.innerHTML = "";

    const heading = document.createElement("strong");
    heading.textContent = title;
    element.appendChild(heading);

    const body = document.createElement("span");
    body.textContent = message;
    element.appendChild(body);

    if (teamMembers.length > 0) {
        const list = document.createElement("ul");
        list.className = "feedback-members";
        teamMembers.forEach((member) => {
            const li = document.createElement("li");
            li.textContent = `${member.name} (${member.user_id}) — ${member.email}`;
            list.appendChild(li);
        });
        element.appendChild(list);
    }

    element.classList.remove("hidden");
}

function clearVerificationState(hideFeedback = false) {
    currentVerification = null;
    if (hideFeedback) {
        verifyFeedback.classList.add("hidden");
        verifyFeedback.innerHTML = "";
    }
    syncCheckInButton();
}

function syncCheckInButton() {
    const mode = getVerifyMode();
    const ticketId = ticketInput.value.trim().toUpperCase();

    if (mode === "alternative") {
        submitBtn.disabled = false;
        checkInLockHint.textContent = `Alternative ID mode active (${altMethodSelect.value}). Organiser confirms ID visually.`;
        return;
    }

    const isVerifiedForTicket =
        currentVerification && currentVerification.ticketId === ticketId && Boolean(ticketId);
    submitBtn.disabled = !isVerifiedForTicket;
    checkInLockHint.textContent = isVerifiedForTicket
        ? `Verified for ${currentVerification.ticketId} (${currentVerification.maskedNumber}). You can check in now.`
        : "Verify the Aadhaar document for this exact Ticket ID above (or switch to Alternative ID) to enable check-in.";
}

function setLoading(isLoading) {
    submitBtn.disabled = isLoading;
    ticketInput.disabled = isLoading;
    submitSpinner.classList.toggle("hidden", !isLoading);
    submitText.textContent = isLoading ? "Checking in…" : "Check In Participant";
    if (!isLoading) syncCheckInButton();
}

function setVerifying(isVerifying) {
    verifyDocBtn.disabled = isVerifying;
    verifySpinner.classList.toggle("hidden", !isVerifying);
    verifyBtnText.textContent = isVerifying ? "Verifying locally…" : "Verify Document";
}

function handleSelectedFile(file) {
    if (!file) return;
    const lowerName = (file.name || "").toLowerCase();
    const validExt = ALLOWED_EXTS.some((ext) => lowerName.endsWith(ext));
    if (!validExt) {
        selectedFile = null;
        dropZone.classList.remove("has-file");
        dropMeta.textContent = "Supports JPG, JPEG, PNG, PDF (max 5 MB).";
        showBanner(verifyFeedback, "err", "Unsupported File", "Please choose a JPG, JPEG, PNG, or PDF file.");
        return;
    }

    if (file.size > MAX_BYTES) {
        selectedFile = null;
        dropZone.classList.remove("has-file");
        showBanner(verifyFeedback, "err", "File Too Large", "Maximum allowed file size is 5 MB.");
        return;
    }

    selectedFile = file;
    dropZone.classList.add("has-file");
    const sizeKb = (file.size / 1024).toFixed(1);
    dropMeta.textContent = `Selected: ${file.name} (${sizeKb} KB)`;
    clearVerificationState(true);
}

async function loadOcrStatus() {
    try {
        const res = await fetch("/api/ocr-status");
        const data = await res.json();
        if (data.image_ocr_ready) {
            ocrBadge.textContent = "PDF + Tesseract OCR Ready";
            ocrBadge.className = "tag tag-live";
        } else if (data.pdf_text_extraction) {
            ocrBadge.textContent = "Digital PDF Ready · Install Tesseract for JPG/PNG";
            ocrBadge.className = "tag tag-warn";
        } else {
            ocrBadge.textContent = "OCR Engine Missing";
            ocrBadge.className = "tag tag-err";
        }
    } catch {
        ocrBadge.textContent = "OCR Status Unknown";
        ocrBadge.className = "tag tag-neutral";
    }
}

function populateOrganisers(organisers) {
    if (organisersLoaded || !Array.isArray(organisers) || organisers.length === 0) return;
    organiserSelect.innerHTML = "";
    organisers.forEach((org) => {
        const option = document.createElement("option");
        option.value = org.user_id;
        option.textContent = `${org.user_id} — ${org.name}`;
        if (org.user_id === "U02") option.selected = true;
        organiserSelect.appendChild(option);
    });
    organisersLoaded = true;
}

function populateCategoryFilter(events) {
    const current = categoryFilter.value;
    const categories = [...new Set(events.map((ev) => ev.category))].sort();
    categoryFilter.innerHTML = "";

    const allOption = document.createElement("option");
    allOption.value = "";
    allOption.textContent = "All categories";
    categoryFilter.appendChild(allOption);

    categories.forEach((cat) => {
        const option = document.createElement("option");
        option.value = cat;
        option.textContent = cat;
        categoryFilter.appendChild(option);
    });

    categoryFilter.value = categories.includes(current) ? current : "";
}

function renderRecent(entries) {
    if (!entries || entries.length === 0) {
        recentEmpty.classList.remove("hidden");
        recentTable.classList.add("hidden");
        return;
    }

    recentEmpty.classList.add("hidden");
    recentTable.classList.remove("hidden");
    recentBody.innerHTML = "";

    entries.forEach((entry) => {
        const tr = document.createElement("tr");

        const tdId = document.createElement("td");
        const code = document.createElement("code");
        code.textContent = entry.registration_id;
        tdId.appendChild(code);

        const tdName = document.createElement("td");
        const name = document.createElement("div");
        name.textContent = entry.participant_name;
        tdName.appendChild(name);
        if (entry.team_name) {
            const team = document.createElement("div");
            team.className = "subtext";
            team.textContent = `Team: ${entry.team_name}`;
            tdName.appendChild(team);
        }
        if (entry.masked_reference) {
            const ver = document.createElement("div");
            ver.className = "subtext";
            const label = entry.verification_method === "aadhaar_doc_match"
                ? `Doc Match: ${entry.masked_reference}`
                : `${(entry.verification_method || "").replace("alt:", "Alt ID: ")}`;
            ver.textContent = label;
            tdName.appendChild(ver);
        }

        const tdEvent = document.createElement("td");
        const evName = document.createElement("div");
        evName.textContent = entry.event_name;
        const venue = document.createElement("div");
        venue.className = "subtext";
        venue.textContent = `${entry.event_id} · ${entry.venue}`;
        tdEvent.append(evName, venue);

        const tdTime = document.createElement("td");
        tdTime.className = "subtext";
        tdTime.textContent = formatUtc(entry.checked_in_at);

        tr.append(tdId, tdName, tdEvent, tdTime);
        recentBody.appendChild(tr);
    });
}

function renderRegistrations(registrations) {
    regCountBadge.textContent = `${registrations.length} registrations`;
    registrationsBody.innerHTML = "";

    if (registrations.length === 0) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 6;
        td.className = "empty-cell";
        td.textContent = "No registrations found.";
        tr.appendChild(td);
        registrationsBody.appendChild(tr);
        return;
    }

    registrations.forEach((reg) => {
        const tr = document.createElement("tr");

        const tdId = document.createElement("td");
        const idBtn = document.createElement("button");
        idBtn.type = "button";
        idBtn.className = "id-btn";
        idBtn.textContent = reg.registration_id;
        idBtn.addEventListener("click", () => {
            ticketInput.value = reg.registration_id;
            clearVerificationState(true);
            ticketInput.focus();
            window.scrollTo({ top: 0, behavior: "smooth" });
        });
        tdId.appendChild(idBtn);

        const tdUser = document.createElement("td");
        tdUser.textContent = `${reg.participant_name} (${reg.user_id})`;

        const tdEvent = document.createElement("td");
        const evName = document.createElement("div");
        evName.textContent = reg.event_name;
        const evMeta = document.createElement("div");
        evMeta.className = "subtext";
        evMeta.textContent = `${reg.event_id} · ${reg.date} · ${reg.venue}`;
        tdEvent.append(evName, evMeta);

        const tdTeam = document.createElement("td");
        if (reg.team_name) {
            const tn = document.createElement("div");
            tn.textContent = reg.team_name;
            const members = document.createElement("div");
            members.className = "subtext";
            members.textContent = reg.team_member_ids.replaceAll(";", ", ");
            tdTeam.append(tn, members);
        } else {
            tdTeam.className = "subtext";
            tdTeam.textContent = "Individual";
        }

        const tdDate = document.createElement("td");
        tdDate.className = "subtext";
        tdDate.textContent = reg.registered_on;

        const tdStatus = document.createElement("td");
        const tag = document.createElement("span");
        if (reg.checked_in_at) {
            tag.className = "tag tag-live";
            tag.textContent = "Checked In";
        } else if ((reg.status || "").toLowerCase() === "cancelled") {
            tag.className = "tag tag-err";
            tag.textContent = "Cancelled";
        } else {
            tag.className = "tag tag-warn";
            tag.textContent = "Pending";
        }
        tdStatus.appendChild(tag);

        tr.append(tdId, tdUser, tdEvent, tdTeam, tdDate, tdStatus);
        registrationsBody.appendChild(tr);
    });
}

function renderEvents() {
    const selectedCategory = categoryFilter.value;
    const onlyRegistered = activeOnlyFilter.checked;

    const filtered = cachedEvents.filter((ev) => {
        if (selectedCategory && ev.category !== selectedCategory) return false;
        if (onlyRegistered && ev.active_registrations === 0 && ev.cancelled_registrations === 0) return false;
        return true;
    });

    eventsBody.innerHTML = "";
    if (filtered.length === 0) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 7;
        td.className = "empty-cell";
        td.textContent = "No events match the current filter.";
        tr.appendChild(td);
        eventsBody.appendChild(tr);
        return;
    }

    filtered.forEach((ev) => {
        const tr = document.createElement("tr");

        const tdEvent = document.createElement("td");
        const name = document.createElement("div");
        name.style.fontWeight = "700";
        name.textContent = ev.event_name;
        const meta = document.createElement("div");
        meta.className = "subtext";
        meta.textContent = `${ev.event_id} · ${ev.category} · Team ${ev.team_size_min}–${ev.team_size_max}`;
        tdEvent.append(name, meta);

        const tdSched = document.createElement("td");
        const dt = document.createElement("div");
        dt.textContent = `${ev.date} · ${ev.start_time}–${ev.end_time}`;
        const venue = document.createElement("div");
        venue.className = "subtext";
        venue.textContent = ev.venue;
        tdSched.append(dt, venue);

        const tdFee = document.createElement("td");
        tdFee.textContent = ev.fee_inr === 0 ? "Free" : `₹${ev.fee_inr}`;

        const tdCap = document.createElement("td");
        tdCap.textContent = String(ev.capacity);

        const tdReg = document.createElement("td");
        const seatsDiv = document.createElement("div");
        seatsDiv.textContent = ev.booked_participants === ev.active_registrations
            ? `${ev.booked_participants}`
            : `${ev.booked_participants} seats (${ev.active_registrations} reg)`;
        tdReg.appendChild(seatsDiv);
        if (ev.cancelled_registrations > 0) {
            const cDiv = document.createElement("div");
            cDiv.className = "subtext";
            cDiv.textContent = `${ev.cancelled_registrations} cancelled`;
            tdReg.appendChild(cDiv);
        }

        const tdOpen = document.createElement("td");
        const badge = document.createElement("span");
        if (ev.is_full) {
            badge.className = "tag tag-err";
            badge.textContent = "FULL (0)";
        } else {
            badge.className = "tag tag-live";
            badge.textContent = `${ev.available_seats} left`;
        }
        tdOpen.appendChild(badge);

        const tdCheck = document.createElement("td");
        const count = document.createElement("div");
        count.textContent = `${ev.checked_in_count} / ${ev.active_registrations}`;
        const bar = document.createElement("div");
        bar.className = "progress-bar";
        const val = document.createElement("div");
        val.className = "progress-value";
        val.style.width = `${Math.min(ev.attendance_rate, 100)}%`;
        bar.appendChild(val);
        tdCheck.append(count, bar);

        tr.append(tdEvent, tdSched, tdFee, tdCap, tdReg, tdOpen, tdCheck);
        eventsBody.appendChild(tr);
    });
}

async function loadDashboard() {
    try {
        const res = await fetch("/api/dashboard");
        if (!res.ok) throw new Error("Unable to load dashboard data from Flask.");
        const data = await res.json();

        const s = data.summary;
        kpiCheckedIn.textContent = s.total_checked_in;
        kpiRate.textContent = `${s.attendance_rate}% of active registrations`;
        kpiActive.textContent = s.total_active_registrations;
        kpiCancelled.textContent = `${s.total_cancelled_registrations} cancelled`;
        kpiEvents.textContent = s.total_events;
        kpiCapacity.textContent = `${s.total_capacity} total seats`;
        kpiAvailable.textContent = s.total_available_seats;

        populateOrganisers(data.organisers);
        cachedEvents = data.events;
        populateCategoryFilter(cachedEvents);
        renderEvents();
        renderRegistrations(data.registrations);
        renderRecent(data.recent_check_ins);
    } catch (err) {
        showBanner(feedbackBox, "err", "Dashboard Error", err.message);
    }
}

// ------------------------------------------------------------
// Event Listeners — Verification & Check-in
// ------------------------------------------------------------
ticketInput.addEventListener("input", () => {
    const typed = ticketInput.value.trim().toUpperCase();
    if (currentVerification && currentVerification.ticketId !== typed) {
        clearVerificationState(true);
    } else {
        syncCheckInButton();
    }
});

aadhaarInput.addEventListener("input", () => {
    clearVerificationState(false);
});

verifyModeInputs.forEach((radio) => {
    radio.addEventListener("change", () => {
        const isAadhaar = getVerifyMode() === "aadhaar";
        aadhaarPanel.classList.toggle("hidden", !isAadhaar);
        altPanel.classList.toggle("hidden", isAadhaar);
        syncCheckInButton();
    });
});

altMethodSelect.addEventListener("change", syncCheckInButton);

// Drag & Drop handlers
dropZone.addEventListener("click", () => documentInput.click());
dropZone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        documentInput.click();
    }
});
documentInput.addEventListener("change", () => {
    handleSelectedFile(documentInput.files[0]);
});
["dragenter", "dragover"].forEach((evt) => {
    dropZone.addEventListener(evt, (event) => {
        event.preventDefault();
        dropZone.classList.add("drag-active");
    });
});
["dragleave", "drop"].forEach((evt) => {
    dropZone.addEventListener(evt, (event) => {
        event.preventDefault();
        dropZone.classList.remove("drag-active");
    });
});
dropZone.addEventListener("drop", (event) => {
    const file = event.dataTransfer && event.dataTransfer.files ? event.dataTransfer.files[0] : null;
    handleSelectedFile(file);
});

// Verify Document button
verifyDocBtn.addEventListener("click", async () => {
    const ticketId = ticketInput.value.trim().toUpperCase();
    const rawAadhaar = aadhaarInput.value.trim();

    if (!ticketId) {
        showBanner(verifyFeedback, "err", "Ticket ID Required", "Enter the participant's Registration ID before verifying their document.");
        ticketInput.focus();
        return;
    }

    const digitsOnly = rawAadhaar.replace(/[\s-]+/g, "");
    if (!/^\d{12}$/.test(digitsOnly)) {
        showBanner(verifyFeedback, "err", "Invalid Aadhaar Number", "Enter all 12 digits (spaces allowed, e.g. 2345 6789 0123).");
        aadhaarInput.focus();
        return;
    }

    if (!selectedFile) {
        showBanner(verifyFeedback, "err", "Document Required", "Please upload or drag-and-drop a JPG, JPEG, PNG, or PDF document.");
        return;
    }

    const formData = new FormData();
    formData.append("registration_id", ticketId);
    formData.append("aadhaar_number", rawAadhaar);
    formData.append("document", selectedFile);

    clearVerificationState(false);
    setVerifying(true);

    try {
        const res = await fetch("/api/verify-aadhaar", {
            method: "POST",
            body: formData,
        });

        const payload = await res.json();
        if (!res.ok) {
            showBanner(verifyFeedback, "err", "Document Match Failed", payload.error || "Verification rejected.");
            return;
        }

        currentVerification = {
            ticketId: payload.registration_id,
            token: payload.verification_token,
            maskedNumber: payload.masked_number,
        };
        // Clear sensitive manual number immediately after successful match
        aadhaarInput.value = "";
        showBanner(
            verifyFeedback,
            "ok",
            "Number Match Verified",
            payload.message || `Verified ${payload.masked_number} for ${payload.registration_id}.`
        );
        syncCheckInButton();
    } catch {
        showBanner(verifyFeedback, "err", "Verification Error", "Could not reach the verification server.");
    } finally {
        setVerifying(false);
    }
});

// Check-in form submission
checkInForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const rawId = ticketInput.value.trim().toUpperCase();
    const staffId = organiserSelect.value || "U02";
    const mode = getVerifyMode();

    if (!rawId) {
        showBanner(feedbackBox, "err", "Ticket ID Required", "Please enter a Registration ID such as R001 or R006.");
        ticketInput.focus();
        return;
    }

    const body = {
        registration_id: rawId,
        checked_in_by: staffId,
        verification_mode: mode,
    };

    if (mode === "aadhaar") {
        if (!currentVerification || currentVerification.ticketId !== rawId) {
            showBanner(feedbackBox, "err", "Verification Required", "Please verify the Aadhaar document for this exact Ticket ID before checking in.");
            return;
        }
        body.verification_token = currentVerification.token;
    } else {
        body.alternative_method = altMethodSelect.value;
    }

    setLoading(true);
    try {
        const res = await fetch("/api/check-in", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });

        const payload = await res.json();
        if (!res.ok) {
            const isWarn = payload.code === "DUPLICATE_CHECK_IN" || payload.code === "CANCELLED_TICKET";
            const title = payload.code === "DUPLICATE_CHECK_IN"
                ? "Duplicate Check-in Blocked"
                : payload.code === "CANCELLED_TICKET"
                    ? "Cancelled Ticket Rejected"
                    : payload.code === "VERIFICATION_REQUIRED" || payload.code === "VERIFICATION_INVALID"
                        ? "Verification Required"
                        : "Check-in Rejected";
            showBanner(feedbackBox, isWarn ? "warn" : "err", title, payload.error || "Check-in rejected.");
            return;
        }

        const t = payload.ticket;
        const teamText = t.team_name ? ` (Team: ${t.team_name})` : "";
        const refText = t.masked_reference ? ` [${t.masked_reference}]` : "";
        showBanner(
            feedbackBox,
            "ok",
            "Check-in Confirmed",
            `${t.participant_name}${teamText} checked in for ${t.event_name} at ${t.venue}.${refText}`,
            t.team_members || []
        );

        // Reset ticket, file, and single-use verification token
        ticketInput.value = "";
        aadhaarInput.value = "";
        selectedFile = null;
        documentInput.value = "";
        dropZone.classList.remove("has-file");
        dropMeta.textContent = "Supports JPG, JPEG, PNG, PDF (max 5 MB). Deleted right after matching.";
        clearVerificationState(true);
        ticketInput.focus();
        await loadDashboard();
    } catch {
        showBanner(feedbackBox, "err", "Connection Error", "Could not reach the Check-in Desk server. Confirm Flask is running.");
    } finally {
        setLoading(false);
    }
});

document.querySelectorAll(".pill-btn[data-fill]").forEach((btn) => {
    btn.addEventListener("click", () => {
        ticketInput.value = btn.dataset.fill || "";
        clearVerificationState(true);
        ticketInput.focus();
    });
});

refreshBtn.addEventListener("click", loadDashboard);
categoryFilter.addEventListener("change", renderEvents);
activeOnlyFilter.addEventListener("change", renderEvents);

// Initial load
loadOcrStatus();
loadDashboard();
syncCheckInButton();
