if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}

window.scrollTo(0, 0);

if (window.location.hash) {
  history.replaceState(null, "", window.location.pathname + window.location.search);
}
window.scrollTo(0, 0);

// Varsayılan randevu saatleri (index.html veya üst kısımda tanımlı değilse kullanılır)
const defaultSlots = [
    "09:00", "10:00", "11:00", "12:00",
    "14:00", "15:00", "16:00", "17:00", "18:00"
];
const slotsList = (typeof allSlots !== "undefined" && Array.isArray(allSlots))
    ? allSlots
    : defaultSlots;

const TRAINER_PASSWORD = (typeof TRAINER_PASS !== "undefined")
    ? TRAINER_PASS
    : "1234";

// DOM Elementleri
const bookingDateInput = document.getElementById("bookingDate") || document.querySelector('input[type="date"]');
const bookingNameInput = document.getElementById("memberNameInput") || document.getElementById("fullName");
const bookingForm = document.getElementById("bookingName");
const timeSlotsContainer = document.getElementById("timeSlots") || document.getElementById("timeSlotsContainer");
const trainerSlotManager = document.getElementById("trainerSlotManager");

const memberStatusCard = document.getElementById("memberStatusCard");
const statusBadge = document.getElementById("statusBadge");
const statusDetails = document.getElementById("statusDetails");
const joinCallBtn = document.getElementById("joinCallBtn");

const notifBadge = document.getElementById("notifBadge");
const emptyRequestMsg = document.getElementById("emptyRequestMsg");
const incomingRequestCard = document.getElementById("incomingRequestCard");
const requestInfo = document.getElementById("requestInfo");
const approveBtn = document.getElementById("approveBtn");
const rejectBtn = document.getElementById("rejectBtn");

const trainerLoginBtn = document.getElementById("trainerLoginBtn");
const trainerPanelBox = document.getElementById("trainerPanelBox");
const bookingGrid = document.getElementById("bookingGrid");

// Görüntülü Görüşme Modal Elementleri
const videoModal = document.getElementById("videoModal");
const closeModalBtn = document.getElementById("closeModalBtn");

let selectedTime = null;
let currentAppointmentId = null;
let isTrainerLoggedIn = false;
let unsubscribeBlocked = null;
let unsubscribeAppointments = null;

// Başlangıç tarihi ayarla
if (bookingDateInput && !bookingDateInput.value) {
    bookingDateInput.valueAsDate = new Date();
}

// 1. Saatleri Veritabanından Canlı Dinle ve Randevu Durumlarını Takip Et
function listenSlotsAndBookings() {
    if (!bookingDateInput) return;
    const selectedDate = bookingDateInput.value;
    selectedTime = null;
    renderSlots([]);

    if (typeof unsubscribeBlocked === "function") {
        unsubscribeBlocked();
    }
    if (typeof unsubscribeAppointments === "function") {
        unsubscribeAppointments();
    }


    if (selectedDate && typeof db !== "undefined") {
        unsubscribeBlocked = db.collection("blockedSlots")
            .doc(selectedDate)
            .onSnapshot((doc) => {
                const blocked = doc.exists ? (doc.data().times || []) : [];
                renderSlots(blocked);
            }, (error) => {
                console.warn("Saatler okunamadı, varsayılan gösteriliyor:", error);
                renderSlots([]);
            });
    }

    if (typeof db !== "undefined") {
        unsubscribeAppointments = db.collection("appointments")
            .orderBy("createdAt", "desc")
            .limit(1)
            .onSnapshot((snapshot) => {
                if (snapshot.empty) {
                    if (memberStatusCard) {
                        memberStatusCard.classList.add("hidden");
                        memberStatusCard.style.display = "none";
                    }
                    if (notifBadge) notifBadge.classList.add("hidden");
                    if (incomingRequestCard) incomingRequestCard.classList.add("hidden");
                    if (emptyRequestMsg) {
                        emptyRequestMsg.textContent = "Henüz bekleyen randevu talebi yok.";
                        emptyRequestMsg.classList.remove("hidden");
                    }
                    return;
                }

                const doc = snapshot.docs[0];
                const data = doc.data();
                currentAppointmentId = doc.id;

                if (memberStatusCard) {
                    memberStatusCard.classList.remove("hidden");
                    memberStatusCard.style.display = "block";
                }

                if (data.status === "pending") {
                    if (statusBadge) {
                        statusBadge.className = "status-badge pending";
                        statusBadge.textContent = "Onay Bekleniyor";
                    }
                    if (statusDetails) {
                        statusDetails.textContent = `${data.date} tarihinde saat ${data.time} için talebiniz eğitmene iletildi.`;
                    }
                    if (joinCallBtn) joinCallBtn.classList.add("hidden");

                    if (notifBadge) notifBadge.classList.remove("hidden");
                    if (emptyRequestMsg) emptyRequestMsg.classList.add("hidden");
                    if (incomingRequestCard) incomingRequestCard.classList.remove("hidden");
                    if (requestInfo) {
                        requestInfo.innerHTML = `<strong>${data.name || "Üye"}</strong> adlı üye <strong>${data.date}</strong> günü saat <strong>${data.time}</strong> için ön görüşme talep ediyor.`;
                    }
                } else if (data.status === "approved") {
                    if (statusBadge) {
                        statusBadge.className = "status-badge approved";
                        statusBadge.textContent = "Onaylandı";
                    }
                    if (statusDetails) {
                        statusDetails.textContent = `Randevunuz eğitmen tarafından onaylandı! Görüşme saati: ${data.date} - ${data.time}`;
                    }
                    if (joinCallBtn) joinCallBtn.classList.remove("hidden");

                    if (notifBadge) notifBadge.classList.add("hidden");
                    if (incomingRequestCard) incomingRequestCard.classList.add("hidden");
                    if (emptyRequestMsg) {
                        emptyRequestMsg.textContent = "Son randevu onaylandı.";
                        emptyRequestMsg.classList.remove("hidden");
                    }
                } else if (data.status === "rejected") {
                    if (statusBadge) {
                        statusBadge.className = "status-badge rejected";
                        statusBadge.textContent = "Müsait Değil";
                    }
                    if (statusDetails) {
                        statusDetails.textContent = "Seçtiğiniz saat şu an uygun değil. Lütfen farklı bir saat seçin veya WhatsApp üzerinden iletişime geçin.";
                    }
                    if (joinCallBtn) joinCallBtn.classList.add("hidden");

                    if (notifBadge) notifBadge.classList.add("hidden");
                    if (incomingRequestCard) incomingRequestCard.classList.add("hidden");
                    if (emptyRequestMsg) {
                        emptyRequestMsg.textContent = "Randevu talebi reddedildi.";
                        emptyRequestMsg.classList.remove("hidden");
                    }
                }
            });
    }
}

// 2. Saat Butonlarını Ekrana Bas
function renderSlots(blockedTimes = []) {
    if (timeSlotsContainer) {
        timeSlotsContainer.innerHTML = "";
    }
    if (trainerSlotManager) {
        trainerSlotManager.innerHTML = "";
    }

    slotsList.forEach((time) => {
        const isBlocked = blockedTimes.includes(time);

        if (timeSlotsContainer) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `slot-btn ${isBlocked ? "disabled" : ""} ${selectedTime === time ? "selected" : ""}`;
            btn.textContent = isBlocked ? `${time} (Dolu)` : time;
            btn.disabled = isBlocked;

            btn.addEventListener("click", () => {
                selectedTime = time;
                renderSlots(blockedTimes);
            });

            timeSlotsContainer.appendChild(btn);
        }

        if (trainerSlotManager) {
            const manageBtn = document.createElement("button");
            manageBtn.type = "button";
            manageBtn.className = `slot-btn ${isBlocked ? "blocked" : ""}`;
            manageBtn.textContent = isBlocked ? `${time} (Kapalı)` : `${time} (Açık)`;
            manageBtn.addEventListener("click", () => toggleSlotBlock(time, blockedTimes));
            trainerSlotManager.appendChild(manageBtn);
        }
    });
}

// Eğitmen panelinden saat açma/kapatma
function toggleSlotBlock(time, currentBlocked) {
    if (!bookingDateInput || typeof db === "undefined") return;
    const dateKey = bookingDateInput.value;
    if (!dateKey) return;

    const updated = currentBlocked.includes(time)
        ? currentBlocked.filter((t) => t !== time)
        : [...currentBlocked, time];

    db.collection("blockedSlots").doc(dateKey).set({ times: updated }, { merge: true });
}

// 3. Randevu Talebi Oluşturma
const createBookingBtn = document.getElementById("createBookingBtn");

if (createBookingBtn) {
    createBookingBtn.addEventListener("click", () => {
        const name = memberNameInput ? memberNameInput.value.trim() : "";
        const date = bookingDateInput ? bookingDateInput.value : "";

        if (!name || !date) {
            alert("Lütfen adınızı ve tarih bilgisini girin.");
            return;
        }
        if (!selectedTime) {
            alert("Lütfen müsait saatlerden birini seçin.");
            return;
        }
        const kvkkCheck = document.getElementById("kvkkCheck");
    const paymentPrivacyCheck = document.getElementById("paymentPrivacyCheck");

    if ((kvkkCheck && !kvkkCheck.checked) || (paymentPrivacyCheck && !paymentPrivacyCheck.checked)) {
      alert("Lütfen KVKK ve ödeme gizliliği onay kutucuklarını işaretleyin.");
      return;
    }

        // Google E-Tablo'ya (Apps Script) veri gönder
        fetch("https://script.google.com/macros/s/AKfycbyEkYQ-SR7ic0cK5b_tvl1Lwh4wqGBsB_OWVnNUO_FoB2agL0E8aNUK4VuDN8y9oJ6f/exec", {
            method: "POST",
            mode: "no-cors",
            body: JSON.stringify({
          name: name,
          date: date,
          time: selectedTime,
          phone: memberPhoneInput ? memberPhoneInput.value.trim() : "",
          age: memberAgeInput ? memberAgeInput.value.trim() : "",
          height: memberHeightInput ? memberHeightInput.value.trim() : "",
          weight: memberWeightInput ? memberWeightInput.value.trim() : "",
          email: document.getElementById("clientEmail")
            ? document.getElementById("clientEmail").value.trim()
            : ""

            })
        }).catch((webhookErr) => {
            console.warn("E-tablo bildirimi gönderilemedi:", webhookErr);
        });

        // Firebase yapılandırıldıysa kaydet
        if (typeof db !== "undefined") {
            db.collection("appointments").add({
                name: name,
                date: date,
                time: selectedTime,
                status: "pending",
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            }).catch((err) => {
                console.warn("Firebase kaydı atlandı:", err);
            });
        }

        alert("Randevu talebiniz alındı, eğitmen onayı bekleniyor.");
    });
}

// 4. Eğitmen Onay / Red İşlemleri
if (approveBtn) {
    approveBtn.addEventListener("click", () => {
        if (!currentAppointmentId) return;
        db.collection("appointments").doc(currentAppointmentId).update({
            status: "approved"
        });
    });
}

if (rejectBtn) {
    rejectBtn.addEventListener("click", () => {
        if (!currentAppointmentId) return;
        db.collection("appointments").doc(currentAppointmentId).update({
            status: "rejected"
        });
    });
}

// 5. Görüntülü Görüşme Modalı
if (joinCallBtn && videoModal) {
    joinCallBtn.addEventListener("click", () => {
        videoModal.classList.remove("hidden");
        videoModal.style.display = "flex";
    });
}

if (closeModalBtn && videoModal) {
    closeModalBtn.addEventListener("click", () => {
        videoModal.classList.add("hidden");
        videoModal.style.display = "none";
    });
}

// 6. Sayfa Yüklendiğinde ve Tarih Değiştiğinde Dinleyicileri Başlat
document.addEventListener("DOMContentLoaded", () => {
    listenSlotsAndBookings();

    if (bookingDateInput) {
        bookingDateInput.addEventListener("change", () => {
            listenSlotsAndBookings();
        });
    }

    if (trainerLoginBtn && trainerPanelBox) {
        trainerLoginBtn.addEventListener("click", () => {
            if (!isTrainerLoggedIn) {
                const enteredPass = prompt("Eğitmen paneli şifresini girin:");
                if (enteredPass === TRAINER_PASSWORD) {
                    isTrainerLoggedIn = true;
                    trainerPanelBox.classList.remove("hidden");
                    if (bookingGrid) bookingGrid.classList.remove("single-view");
                    trainerLoginBtn.textContent = "Eğitmen Çıkışı";
                    trainerLoginBtn.style.borderColor = "#ef4444";
                    trainerLoginBtn.style.color = "#ef4444";

                    const panelEl = document.getElementById("randevu") || trainerPanelBox;
                    if (panelEl) {
                        panelEl.scrollIntoView({ behavior: "smooth" });
                    }
                } else if (enteredPass !== null) {
                    alert("Hatalı şifre! Bu alana yalnızca yetkili eğitmen erişebilir.");
                }
            } else {
                // Çıkış yapıldığında paneli tekrar gizle
                isTrainerLoggedIn = false;
                trainerPanelBox.classList.add("hidden");
                if (bookingGrid) bookingGrid.classList.add("single-view");
                trainerLoginBtn.textContent = "Eğitmen Girişi";
                trainerLoginBtn.style.borderColor = "";
                trainerLoginBtn.style.color = "";
            }
        });
    }
});
let jitsiApi = null;

function startVideoCall(roomName = "FitCoachCanliGorusme") {
  const container = document.getElementById("jitsiContainer");
  if (!container) return;

  container.innerHTML = "";
  if (jitsiApi) {
    jitsiApi.dispose();
    jitsiApi = null;
  }

  if (typeof JitsiMeetExternalAPI === "function") {
    jitsiApi = new JitsiMeetExternalAPI("meet.jit.si", {
      roomName: roomName,
      parentNode: container,
      width: "100%",
      height: "100%",
      configOverwrite: {
        prejoinPageEnabled: false
      }
    });
  } else {
    container.innerHTML = "<p style='color:#fff;padding:20px;'>Görüntülü görüşme servisi yüklenemedi.</p>";
  }
}

function stopVideoCall() {
  if (jitsiApi) {
    jitsiApi.dispose();
    jitsiApi = null;
  }
  const container = document.getElementById("jitsiContainer");
  if (container) container.innerHTML = "";

  if (videoModal) {
    videoModal.classList.add("hidden");
    videoModal.style.display = "none";
  }
}

if (joinCallBtn) {
  joinCallBtn.addEventListener("click", () => {
    if (videoModal) {
      videoModal.classList.remove("hidden");
      videoModal.style.display = "flex";
    }
    startVideoCall();
  });
}

if (closeModalBtn) {
  closeModalBtn.addEventListener("click", stopVideoCall);
}

// KVKK & Gizlilik Modal Kontrolü
const openLegalModalBtn = document.getElementById("openLegalModalBtn");
const legalModal = document.getElementById("legalModal");
const closeLegalModalBtn = document.getElementById("closeLegalModalBtn");
const acceptLegalBtn = document.getElementById("acceptLegalBtn");
const kvkkCheck = document.getElementById("kvkkCheck");

if (openLegalModalBtn && legalModal) {
  openLegalModalBtn.addEventListener("click", (e) => {
    e.preventDefault();
    legalModal.classList.remove("hidden");
  });
}

if (closeLegalModalBtn && legalModal) {
  closeLegalModalBtn.addEventListener("click", () => {
    legalModal.classList.add("hidden");
  });
}

if (acceptLegalBtn && legalModal) {
  acceptLegalBtn.addEventListener("click", () => {
    if (kvkkCheck) kvkkCheck.checked = true;
    legalModal.classList.add("hidden");
  });
}

// Eğitmen Hakkında Modal Kontrolü
const openTrainerModalLink = document.querySelector('.nav-links a[href="#egitmen"]');
const trainerModal = document.getElementById("trainerModal");
const closeTrainerModalBtn = document.getElementById("closeTrainerModalBtn");
const trainerBookBtn = document.getElementById("trainerBookBtn");

if (openTrainerModalLink && trainerModal) {
  openTrainerModalLink.addEventListener("click", (e) => {
    e.preventDefault();
    trainerModal.classList.remove("hidden");
  });
}

if (closeTrainerModalBtn && trainerModal) {
  closeTrainerModalBtn.addEventListener("click", () => {
    trainerModal.classList.add("hidden");
  });
}

if (trainerModal) {
  trainerModal.addEventListener("click", (e) => {
    if (e.target === trainerModal) {
      trainerModal.classList.add("hidden");
    }
  });
}

if (trainerBookBtn && trainerModal) {
  trainerBookBtn.addEventListener("click", () => {
    trainerModal.classList.add("hidden");
  });
}

const memberNameInput = document.getElementById("memberNameInput");
const extraBookingFields = document.getElementById("extraBookingFields");
const memberPhoneInput = document.getElementById("memberPhone");
const memberAgeInput = document.getElementById("memberAge");
const memberHeightInput = document.getElementById("memberHeight");
const memberWeightInput = document.getElementById("memberWeight");

function toggleExtraBookingFields() {
  if (!memberNameInput || !extraBookingFields) return;
  const hasName = memberNameInput.value.trim().length > 0;
  extraBookingFields.style.display = hasName ? "block" : "none";
}

if (memberNameInput) {
  memberNameInput.addEventListener("input", toggleExtraBookingFields);
  memberNameInput.addEventListener("change", toggleExtraBookingFields);
}

toggleExtraBookingFields();

toggleExtraBookingFields();

(function initWhatsAppContactLink() {
  const WHATSAPP_PHONE = "905011580454"; // Başında + veya 0 olmadan ülke koduyla yaz
  const DEFAULT_MESSAGE =
    "Merhaba, randevu ve ön görüşme talebim için yazıyorum. En kısa sürede dönüş yapacağız.";

  function buildContactWhatsAppUrl(customText) {
    const cleanPhone = String(WHATSAPP_PHONE || "").replace(/\D/g, "");
    const text = customText && customText.trim() ? customText.trim() : DEFAULT_MESSAGE;
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
  }

  const waBtn = document.getElementById("whatsappContactBtn");
  if (!waBtn) return;

  waBtn.href = buildContactWhatsAppUrl(DEFAULT_MESSAGE);

  waBtn.addEventListener("click", () => {
    const nameInput =
      document.querySelector('input[name="name"], input[name="ad"], #name, #adSoyad');
    const nameVal = nameInput && nameInput.value ? nameInput.value.trim() : "";

    const finalMessage = nameVal
      ? `Merhaba, ben ${nameVal}. ${DEFAULT_MESSAGE}`
      : DEFAULT_MESSAGE;

    waBtn.href = buildContactWhatsAppUrl(finalMessage);
  });
})();

(function initClientMeetingScreen() {
  const MEETING_WEB_APP_URL ="https://script.google.com/macros/s/AKfycbw64jglCto3VFJvpQkIHBtApRE4nQt-LA4mbOTyUDobWYiOMD5wEtcUOyZm4PHzxr4Z/exec";
    "https://script.google.com/macros/s/AKfycbw64jglCto3VFJvpQkIHBtApRE4nQt-LA4mbOTyUDx578iT-L7mQ4d1t5Z4r8dG_u4A/exec";

  const phoneInput = document.getElementById("clientLookupPhone");
  const joinBtn = document.getElementById("clientJoinRoomBtn");
  const leaveBtn = document.getElementById("clientLeaveRoomBtn");
  const statusEl = document.getElementById("clientMeetingStatus");
  const videoContainer = document.getElementById("clientVideoContainer");

  if (!phoneInput || !joinBtn || !statusEl || !videoContainer) return;

  function normalizePhone10(raw) {
    const digits = String(raw || "").replace(/\D/g, "");
    return digits.length > 10 ? digits.slice(-10) : digits;
  }

  function renderClientJitsiRoom(roomName, clientName) {
    const safeRoom = encodeURIComponent(roomName);
    const displayName = encodeURIComponent(clientName || "Danışan");
    videoContainer.style.display = "block";
    videoContainer.innerHTML = `
      <div style="margin-bottom: 8px; font-weight: 600;">
        Aktif Oda: ${roomName}
      </div>
      <iframe
        src="https://meet.jit.si/${safeRoom}#userInfo.displayName=%22${displayName}%22"
        style="width: 100%; height: 460px; border: 0; border-radius: 10px;"
        allow="camera; microphone; fullscreen; display-capture; autoplay"
        allowfullscreen
      ></iframe>
    `;
    if (leaveBtn) leaveBtn.style.display = "inline-block";
  }

  function closeClientJitsiRoom() {
    videoContainer.innerHTML = "";
    videoContainer.style.display = "none";
    if (leaveBtn) leaveBtn.style.display = "none";
  }

  joinBtn.addEventListener("click", async () => {
    const targetPhone = normalizePhone10(phoneInput.value);
    if (targetPhone.length < 10) {
      statusEl.textContent = "Lütfen başında 0 olmadan 10 haneli telefon numaranızı girin.";
      return;
    }

    statusEl.textContent = "Görüşme durumu kontrol ediliyor...";
    closeClientJitsiRoom();

    try {
      const res = await fetch(MEETING_WEB_APP_URL);
      const data = await res.json();
      const rows = Array.isArray(data.rows) ? data.rows : [];

      const matchingRows = rows.filter(
        (item) => normalizePhone10(item.phone) === targetPhone
      );
      const activeRecord = [...matchingRows]
        .reverse()
        .find((item) => Boolean(item.callActive) && Boolean(item.roomName));

      if (!activeRecord) {
        statusEl.textContent =
          "Şu an bu numara için aktif bir canlı görüşme odası görünmüyor. Eğitmeniniz görüşmeyi başlattığında tekrar deneyin.";
        return;
      }

      statusEl.textContent = `Görüşme aktif. ${activeRecord.name || "Danışan"} için odaya bağlanıldı.`;
      renderClientJitsiRoom(activeRecord.roomName, activeRecord.name);
    } catch (err) {
      statusEl.textContent = "Bağlantı kontrol edilirken bir hata oluştu: " + err.message;
    }
  });

  if (leaveBtn) {
    leaveBtn.addEventListener("click", () => {
      closeClientJitsiRoom();
      statusEl.textContent = "Görüşme ekranından ayrıldınız.";
    });
  }
})();



document.addEventListener("DOMContentLoaded", () => {
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const navLinks = document.getElementById("navLinks");

  if (mobileMenuBtn && navLinks) {
    mobileMenuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      navLinks.classList.toggle("active");
    });

    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("active");
      });
    });

    document.addEventListener("click", (e) => {
      if (!navLinks.contains(e.target) && !mobileMenuBtn.contains(e.target)) {
        navLinks.classList.remove("active");
      }
    });
  }
});

document.addEventListener("DOMContentLoaded", () => {
  const trainerModal = document.getElementById("trainerModal");
  const closeTrainerModalBtn = document.getElementById("closeTrainerModalBtn");
  const egitmenLinks = document.querySelectorAll('a[href="#egitmen"]');

  if (trainerModal) {
    egitmenLinks.forEach((link) => {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        trainerModal.classList.remove("hidden");
        trainerModal.classList.add("active");
        trainerModal.style.display = "flex";
      });
    });

    if (closeTrainerModalBtn) {
      closeTrainerModalBtn.addEventListener("click", () => {
        trainerModal.classList.add("hidden");
        trainerModal.classList.remove("active");
        trainerModal.style.display = "none";
      });
    }

    trainerModal.addEventListener("click", (e) => {
      if (e.target === trainerModal) {
        trainerModal.classList.add("hidden");
        trainerModal.classList.remove("active");
        trainerModal.style.display = "none";
      }
    });
  }
});

document.addEventListener("DOMContentLoaded", () => {
  const btn = document.getElementById("mobileMenuBtn") || document.querySelector(".mobile-menu-btn");
  const nav = document.getElementById("navLinks") || document.querySelector(".nav-links");

  if (!btn || !nav) return;

  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    nav.classList.toggle("active");
  });

  nav.querySelectorAll("a").forEach((item) => {
    item.addEventListener("click", () => {
      nav.classList.remove("active");
    });
  });

  document.addEventListener("click", (e) => {
    if (!nav.contains(e.target) && !btn.contains(e.target)) {
      nav.classList.remove("active");
    }
  });
});

function getSmartBookingDate() {
  const now = new Date();
  const target = new Date(now);

  // Saat 12:00 ve sonrasındaysa bir sonraki güne geç
  if (now.getHours() >= 12) {
    target.setDate(target.getDate() + 1);
  }

  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, "0");
  const dd = String(target.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

document.addEventListener("DOMContentLoaded", () => {
  const dateInput = document.querySelector('#randevu input[type="date"]');
  if (dateInput) {
    const smartDate = getSmartBookingDate();
    dateInput.value = smartDate;
    dateInput.dispatchEvent(new Event("change", { bubbles: true }));
  }
});

document.addEventListener("click", function (e) {
  const btn = e.target.closest("#mobileMenuBtn, .mobile-menu-btn");
  const nav = document.getElementById("navLinks") || document.querySelector(".nav-links");
  if (!nav) return;

  if (btn) {
    e.preventDefault();
    e.stopImmediatePropagation();
    nav.classList.toggle("active");
    nav.classList.toggle("menu-acik");
    return;
  }

  if (!e.target.closest("#navLinks, .nav-links")) {
    nav.classList.remove("active");
    nav.classList.remove("menu-acik");
  }
}, true);

(function () {
  function initMenu() {
    const btn = document.getElementById("mobileMenuBtn") || document.querySelector(".mobile-menu-btn");
    const nav = document.getElementById("navLinks") || document.querySelector(".nav-links");
    if (!btn || !nav) return;

    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      nav.classList.toggle("active");
      nav.classList.toggle("menu-acik");
    });

    nav.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        nav.classList.remove("active");
        nav.classList.remove("menu-acik");
      });
    });

    document.addEventListener("click", function (e) {
      if (!nav.contains(e.target) && !btn.contains(e.target)) {
        nav.classList.remove("active");
        nav.classList.remove("menu-acik");
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initMenu);
  } else {
    initMenu();
  }
})();