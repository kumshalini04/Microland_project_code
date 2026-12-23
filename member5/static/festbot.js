// FestFlow Member 5 — Phase 2 FestBot Frontend

const botStatusBadge = document.getElementById("botStatusBadge");
const chatLog = document.getElementById("chatLog");
const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");
const sendBtn = document.getElementById("sendBtn");
const sendSpinner = document.getElementById("sendSpinner");
const sendLabel = document.getElementById("sendLabel");
const typingRow = document.getElementById("typingRow");
const chatError = document.getElementById("chatError");
const clearChatBtn = document.getElementById("clearChatBtn");
const liveSnapshotList = document.getElementById("liveSnapshotList");
const snapshotMeta = document.getElementById("snapshotMeta");
const refreshSnapBtn = document.getElementById("refreshSnapBtn");

function appendMessage(role, label, text) {
    const wrapper = document.createElement("div");
    wrapper.className = `chat-msg ${role === "user" ? "chat-user" : "chat-bot"}`;

    const meta = document.createElement("div");
    meta.className = "chat-meta";
    meta.textContent = label;

    const bubble = document.createElement("div");
    bubble.className = "chat-bubble";
    bubble.textContent = text;

    wrapper.append(meta, bubble);
    chatLog.appendChild(wrapper);
    chatLog.scrollTop = chatLog.scrollHeight;
}

function showChatError(message) {
    chatError.textContent = message;
    chatError.classList.remove("hidden");
}

function clearChatError() {
    chatError.textContent = "";
    chatError.classList.add("hidden");
}

function setSending(isSending) {
    chatInput.disabled = isSending;
    sendBtn.disabled = isSending;
    sendSpinner.classList.toggle("hidden", !isSending);
    sendLabel.textContent = isSending ? "Sending…" : "Send";
    typingRow.classList.toggle("hidden", !isSending);
}

async function loadStatus() {
    try {
        const res = await fetch("/api/festbot/status");
        const data = await res.json();
        if (data.configured) {
            botStatusBadge.textContent = `Gemini Ready (${data.model})`;
            botStatusBadge.className = "tag tag-live";
        } else {
            botStatusBadge.textContent = "API Key Missing";
            botStatusBadge.className = "tag tag-err";
        }
    } catch {
        botStatusBadge.textContent = "Offline";
        botStatusBadge.className = "tag tag-err";
    }
}

async function loadSnapshot() {
    try {
        const res = await fetch("/api/festbot/events");
        if (!res.ok) throw new Error("Unable to load live event availability.");
        const data = await res.json();

        snapshotMeta.textContent = `${data.total_available_seats} open seats across ${data.events.length} events.`;
        liveSnapshotList.innerHTML = "";

        // Show full events and events with active bookings first for quick visibility
        const sorted = [...data.events].sort((a, b) => {
            if (a.is_full !== b.is_full) return a.is_full ? -1 : 1;
            return b.booked_participants - a.booked_participants;
        });

        sorted.slice(0, 6).forEach((ev) => {
            const row = document.createElement("div");
            row.className = "snapshot-item";

            const left = document.createElement("div");
            const title = document.createElement("div");
            title.className = "snapshot-title";
            title.textContent = `${ev.event_id} · ${ev.event_name}`;
            const sub = document.createElement("div");
            sub.className = "subtext";
            sub.textContent = `${ev.booked_participants} / ${ev.capacity} seats booked`;
            left.append(title, sub);

            const badge = document.createElement("span");
            badge.className = ev.is_full ? "tag tag-err" : "tag tag-live";
            badge.textContent = ev.is_full ? "FULL" : `${ev.available_seats} left`;

            row.append(left, badge);
            liveSnapshotList.appendChild(row);
        });
    } catch {
        liveSnapshotList.innerHTML = "";
        const err = document.createElement("div");
        err.className = "empty-cell";
        err.textContent = "Could not load live availability.";
        liveSnapshotList.appendChild(err);
    }
}

async function sendMessage(rawText) {
    const message = rawText.trim();
    if (!message) {
        showChatError("Please type a question before sending.");
        chatInput.focus();
        return;
    }

    clearChatError();
    appendMessage("user", "You", message);
    chatInput.value = "";
    setSending(true);

    try {
        const res = await fetch("/api/festbot/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message }),
        });

        let payload = null;
        try {
            payload = await res.json();
        } catch {
            payload = null;
        }

        if (!res.ok) {
            const errText = (payload && payload.error) || `Server error (HTTP ${res.status}).`;
            showChatError(errText);
            return;
        }

        if (!payload || typeof payload.reply !== "string" || !payload.reply.trim()) {
            showChatError("Received an invalid response from FestBot. Please try again.");
            return;
        }

        appendMessage("bot", `FestBot · ${payload.model}`, payload.reply);
        await loadSnapshot();
    } catch {
        showChatError("Could not reach FestBot server. Make sure Flask is running on localhost:5000.");
    } finally {
        setSending(false);
        chatInput.focus();
    }
}

chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage(chatInput.value);
});

document.querySelectorAll(".prompt-chip[data-prompt]").forEach((chip) => {
    chip.addEventListener("click", () => {
        sendMessage(chip.dataset.prompt || "");
    });
});

clearChatBtn.addEventListener("click", () => {
    clearChatError();
    chatLog.innerHTML = "";
    appendMessage(
        "bot",
        "FestBot · Live Dataset",
        "Chat cleared! Ask me about event schedules, venues, categories, fees, or live available seats."
    );
});

refreshSnapBtn.addEventListener("click", loadSnapshot);

// Initialize
loadStatus();
loadSnapshot();
