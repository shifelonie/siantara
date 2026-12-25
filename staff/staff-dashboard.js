
// =====================================================
// SIANTARA - DASHBOARD STAFF
// File: staff-dashboard.js
// Database: Supabase
// =====================================================

import { createClient } from
    'https://esm.sh/@supabase/supabase-js@2';

// =====================================================
// KONFIGURASI SUPABASE
// =====================================================

const SUPABASE_URL =
    'https://psevzqihbvycdovnvarw.supabase.co';

const SUPABASE_KEY =
    'sb_publishable_6pRLla-iqrhUi9cX8HHHhw_ahAgGhVh';

const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

const $ = id => document.getElementById(id);

// =====================================================
// PENYIMPANAN DATA
// =====================================================

let allRequests = [];
let allStudents = [];
let allCourses = [];
let allLecturers = [];
let allVoting = [];
let allVotes = [];
let allSchedules = [];
let allRegistrationPeriods = [];

// DATA PEMBAYARAN
let allInvoices = [];
let allPayments = [];
let allInvoiceDetails = [];
let selectedInvoiceId = null;

// =====================================================
// FUNGSI BANTU
// =====================================================

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    }[char]));
}

function normalize(value) {
    return String(value ?? '').trim().toLowerCase();
}

function formatDate(value) {
    if (!value) return '-';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '-';

    return date.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    });
}

function statusBadge(status) {
    const value = status || 'Menunggu Review';
    const normalized = normalize(value);

    let className = 'pending';

    if (
        normalized.includes('setuju') ||
        normalized.includes('approved') ||
        normalized === 'lunas'
    ) {
        className = 'approved';
    } else if (
        normalized.includes('tolak') ||
        normalized.includes('rejected')
    ) {
        className = 'rejected';
    } else if (
        normalized.includes('ready') ||
        normalized.includes('siap')
    ) {
        className = 'ready';
    }

    return `
        <span class="status ${className}">
            ${escapeHTML(value)}
        </span>
    `;
}

function showMessage(message) {
    const toast = $('toast');

    if (!toast) {
        alert(message);
        return;
    }

    toast.textContent = message;
    toast.classList.add('show');

    clearTimeout(window.staffToastTimer);

    window.staffToastTimer = setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

function showError(container, message, colspan = null) {
    if (!container) return;

    if (container.tagName === 'TBODY') {
        container.innerHTML = `
            <tr>
                <td colspan="${colspan || 5}" class="empty">
                    ${escapeHTML(message)}
                </td>
            </tr>
        `;
    } else {
        container.innerHTML = `
            <div class="empty">
                ${escapeHTML(message)}
            </div>
        `;
    }
}

function setStat(id, value) {
    if ($(id)) {
        $(id).textContent = value;
    }
}

// =====================================================
// PROFIL STAFF
// =====================================================

async function loadStaffProfile() {
    try {
        const { data: sessionData, error: sessionError } =
            await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        const user = sessionData.session?.user;

        if (!user) return;

        const { data, error } = await supabase
            .from('profil_pengguna')
            .select('nama, role')
            .eq('id', user.id)
            .maybeSingle();

        if (error) throw error;

        if (data) {
            if ($('profileName')) {
                $('profileName').textContent = data.nama || 'Staff';
            }

            if ($('profileAvatar')) {
                $('profileAvatar').textContent =
                    (data.nama || 'ST')
                        .trim()
                        .substring(0, 2)
                        .toUpperCase();
            }
        }

    } catch (error) {
        console.error('Gagal mengambil profil staff:', error);
    }
}

// =====================================================
// AMBIL DATA PENGAJUAN
// Tabel: pengajuan
// =====================================================

async function loadRequests() {
    const { data, error } = await supabase
        .from('pengajuan')
        .select('*')
        .order('tanggal_pengajuan', {
            ascending: false
        });

    if (error) throw error;

    allRequests = data || [];
}

// =====================================================
// AMBIL DATA MAHASISWA
// Tabel: mahasiswa
// =====================================================

async function loadStudents() {
    const { data, error } = await supabase
        .from('mahasiswa')
        .select('*')
        .order('nama', {
            ascending: true
        });

    if (error) throw error;

    allStudents = data || [];
}

// =====================================================
// AMBIL DATA MATA KULIAH
// Tabel: mata_kuliah
// =====================================================

async function loadCourses() {
    const { data, error } = await supabase
        .from('mata_kuliah')
        .select('*')
        .order('semester', {
            ascending: true
        });

    if (error) throw error;

    allCourses = data || [];
}

// =====================================================
// AMBIL DATA DOSEN
// Tabel: profil_pengguna
// =====================================================


async function loadLecturers() {
    console.log('Memulai pengambilan data dosen...');

    const { data, error } = await supabase
        .from('profil_pengguna')
        .select('id, nama, role')
        .eq('role', 'Dosen')
        .order('nama', {
            ascending: true
        });

    if (error) {
        console.error('Gagal mengambil data dosen:', error);
        allLecturers = [];
        throw error;
    }

    allLecturers = (data || []).filter(lecturer =>
        lecturer.id && lecturer.nama
    );

    console.log('Jumlah dosen ditemukan:', allLecturers.length);
    console.table(allLecturers);

    renderScheduleOptions();
}



// =====================================================
// AMBIL DATA VOTING
// Data pengajuan berasal dari tabel pengajuan
// Data pemilih berasal dari tabel voting
// =====================================================

async function loadVoting() {
    const [requestResult, votesResult] = await Promise.all([
        supabase
            .from('pengajuan')
            .select('*')
            .in('status', [
                'Menunggu Voting',
                'Voting Berlangsung',
                'Ready for Approval'
            ])
            .order('tanggal_pengajuan', {
                ascending: false
            }),

        supabase
            .from('voting')
            .select('id, pengajuan_id, nim, tanggal_vote')
    ]);

    if (requestResult.error) throw requestResult.error;
    if (votesResult.error) throw votesResult.error;

    allVoting = requestResult.data || [];
    allVotes = votesResult.data || [];
}


// =====================================================
// PEMBAYARAN SEMESTER ANTARA
// =====================================================

async function loadPayments() {
    const [invoiceResult, paymentResult, detailResult] =
        await Promise.all([

            supabase
                .from('tagihan_semester_antara')
                .select('*')
                .order('created_at', { ascending: false }),

            supabase
                .from('pembayaran_semester_antara')
                .select('*')
                .order('created_at', { ascending: false }),

            supabase
                .from('detail_tagihan_semester_antara')
                .select('*')
        ]);

    if (invoiceResult.error) throw invoiceResult.error;
    if (paymentResult.error) throw paymentResult.error;
    if (detailResult.error) throw detailResult.error;

    allInvoices = invoiceResult.data || [];
    allPayments = paymentResult.data || [];
    allInvoiceDetails = detailResult.data || [];
}

// =====================================================
// PERIODE PENDAFTARAN SEMESTER ANTARA
// =====================================================

async function loadRegistrationPeriods() {
    const { data, error } = await supabase
        .from('periode_pendaftaran_semester_antara')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) throw error;

    allRegistrationPeriods = data || [];

    renderRegistrationPeriods();
}


// =====================================================
// RENDER STATUS DAN RIWAYAT PERIODE
// =====================================================
function getEffectiveRegistrationStatus(period) {
    const now = Date.now();

    const startValue =
        period.tanggal_buka || period.dibuka_at;

    const endValue =
        period.tanggal_tutup || period.ditutup_at;

    if (!startValue || !endValue) {
        return period.status || 'Ditutup';
    }

    function parseJakartaDate(value, isEnd = false) {
        const dateString = String(value);

        // Jika menggunakan kolom DATE,
        // periode berlaku sepanjang hari di Jakarta.
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
            return new Date(
                `${dateString}T${isEnd
                    ? '23:59:59.999'
                    : '00:00:00'
                }+07:00`
            ).getTime();
        }

        return Date.parse(dateString);
    }

    const start = parseJakartaDate(startValue);
    const end = parseJakartaDate(endValue, true);

    if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        end < start
    ) {
        return 'Ditutup';
    }

    if (now < start) return 'Terjadwal';

    if (now > end) return 'Ditutup';

    return 'Dibuka';
}

function renderRegistrationPeriods() {
    const statusContainer = $('registrationPeriodStatus');
    const historyBody = $('registrationPeriodsBody');

    const currentPeriod = allRegistrationPeriods.find(
        period =>
            getEffectiveRegistrationStatus(period) === 'Dibuka'
    );

    if (statusContainer) {
        if (currentPeriod) {
            const currentStatus =
                getEffectiveRegistrationStatus(currentPeriod);
            let statusClass = 'ready';

            if (currentStatus === 'Dibuka') {
                statusClass = 'approved';
            }

            statusContainer.innerHTML = `
                <div class="panel">

                    <div class="panel-head">
                        <h3>
                            ${escapeHTML(currentPeriod.nama_periode)}
                        </h3>

                        <span class="status ${statusClass}">
                            ${escapeHTML(currentStatus)}
                        </span>
                    </div>

                    <p>
                        Tanggal Pembukaan:
                        <strong>
                            ${formatDate(currentPeriod.tanggal_buka)}
                        </strong>
                    </p>

                    <p>
                        Tanggal Penutupan:
                        <strong>
                            ${formatDate(currentPeriod.tanggal_tutup)}
                        </strong>
                    </p>

                    <p class="sub">
                        ${
                            currentStatus === 'Dibuka'
                                ? 'Pendaftaran sedang dibuka untuk mahasiswa.'
                                : 'Periode sudah dijadwalkan dan akan dibuka otomatis pada tanggal yang ditentukan.'
                        }
                    </p>

                </div>
            `;
        } else {
            statusContainer.innerHTML = `
                <div class="empty">
                    Belum ada periode pendaftaran yang aktif
                    atau terjadwal.
                </div>
            `;
        }
    }

    if (historyBody) {
        if (!allRegistrationPeriods.length) {
            showError(
                historyBody,
                'Belum ada riwayat periode pendaftaran.',
                4
            );

            return;
        }

        historyBody.innerHTML = allRegistrationPeriods.map(period => {
            const effectiveStatus =
                getEffectiveRegistrationStatus(period);
            let statusClass = 'pending';

            if (period.status === 'Dibuka') {
                statusClass = 'approved';
            } else if (period.status === 'Terjadwal') {
                statusClass = 'ready';
            } else if (period.status === 'Ditutup') {
                statusClass = 'rejected';
            }

            return `
                <tr>
                    <td>
                        <strong>
                            ${escapeHTML(period.nama_periode)}
                        </strong>
                    </td>

                    <td>
                        ${formatDate(period.tanggal_buka)}
                    </td>

                    <td>
                        ${formatDate(period.tanggal_tutup)}
                    </td>

                    <td>
                        <span class="status ${statusClass}">
                            ${escapeHTML(period.status)}
                        </span>
                    </td>
                </tr>
            `;
        }).join('');
    }
}


// =====================================================
// TANGGAL HARI INI (ZONA WAKTU JAKARTA)
// =====================================================

function getJakartaDateString() {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date());

    const values = {};

    parts.forEach(part => {
        values[part.type] = part.value;
    });

    return `${values.year}-${values.month}-${values.day}`;
}


// =====================================================
// ATUR BATAS TANGGAL FORM PERIODE
// =====================================================

function setupRegistrationDateInputs() {
    const startInput = $('registrationStartDate');
    const endInput = $('registrationEndDate');

    if (!startInput || !endInput) return;

    const today = getJakartaDateString();

    startInput.min = today;
    endInput.min = today;

    startInput.addEventListener('change', () => {
        endInput.min = startInput.value || today;

        if (
            endInput.value &&
            startInput.value &&
            endInput.value < startInput.value
        ) {
            endInput.value = startInput.value;
        }
    });
}


// =====================================================
// MEMBUKA PERIODE PENDAFTARAN
// RPC: buka_periode_pendaftaran_semester_antara
// =====================================================

async function openRegistrationPeriod(event) {
    event.preventDefault();

    const form = $('registrationPeriodForm');
    const button = $('saveRegistrationPeriod');

    if (!form || !form.reportValidity()) return;

    const namaPeriode =
        $('registrationPeriodName').value.trim();

    const tanggalBuka =
        $('registrationStartDate').value;

    const tanggalTutup =
        $('registrationEndDate').value;

    if (!namaPeriode) {
        showMessage('Nama periode wajib diisi.');
        return;
    }

    if (!tanggalBuka || !tanggalTutup) {
        showMessage('Tanggal pembukaan dan penutupan wajib diisi.');
        return;
    }

    if (tanggalTutup < tanggalBuka) {
        showMessage(
            'Tanggal penutupan tidak boleh sebelum tanggal pembukaan.'
        );
        return;
    }

    if (tanggalTutup < getJakartaDateString()) {
        showMessage(
            'Tanggal penutupan tidak boleh berada di masa lalu.'
        );
        return;
    }

    const confirmation = confirm(
        `Buka periode "${namaPeriode}"?\n\n` +
        `Tanggal pembukaan: ${tanggalBuka}\n` +
        `Tanggal penutupan: ${tanggalTutup}\n\n` +
        `Periode ini berlaku untuk seluruh mahasiswa SIANTARA.`
    );

    if (!confirmation) return;

    button.disabled = true;
    button.textContent = 'Membuka Periode...';

    try {
        const { data, error } = await supabase.rpc(
            'buka_periode_pendaftaran_semester_antara',
            {
                p_tanggal_buka: tanggalBuka,
                p_tanggal_tutup: tanggalTutup,
                p_nama_periode: namaPeriode
            }
        );

        if (error) throw error;

        if (!data) {
            throw new Error(
                'Database tidak mengembalikan ID periode.'
            );
        }

        await loadRegistrationPeriods();

        form.reset();

        $('registrationPeriodName').value =
            'Pendaftaran Semester Antara';

        setupRegistrationDateInputs();

        showMessage(
            'Periode pendaftaran berhasil dibuat.'
        );

    } catch (error) {
        console.error(
            'Gagal membuka periode pendaftaran:',
            error
        );

        showMessage(
            error.message ||
            'Gagal membuka periode pendaftaran.'
        );

    } finally {
        button.disabled = false;
        button.textContent = 'Buka Periode Pendaftaran';
    }
}

// =====================================================
// FORMAT RUPIAH
// =====================================================

function formatRupiah(value) {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0
    }).format(Number(value || 0));
}


// =====================================================
// MENGAMBIL PEMBAYARAN TERBARU PER TAGIHAN
// =====================================================

function getLatestPayment(invoiceId) {
    return allPayments.find(payment =>
        String(payment.tagihan_id) === String(invoiceId)
    ) || null;
}


// =====================================================
// STATISTIK PEMBAYARAN
// =====================================================

function renderPaymentStatistics() {
    const pending = allPayments.filter(payment =>
        payment.status === 'Menunggu Verifikasi'
    ).length;

    const paid = allInvoices.filter(invoice =>
        invoice.status === 'Lunas'
    ).length;

    const totalAmount = allInvoices.reduce(
        (sum, invoice) =>
            sum + Number(invoice.total_tagihan || 0),
        0
    );

    setStat('paymentStatInvoices', allInvoices.length);
    setStat('paymentStatPending', pending);
    setStat('paymentStatPaid', paid);

    const amountElement = $('paymentStatAmount');

    if (amountElement) {
        amountElement.textContent = formatRupiah(totalAmount);
    }
}


// =====================================================
// RENDER DAFTAR TAGIHAN
// =====================================================

function renderPayments() {
    const body = $('paymentsBody');

    if (!body) return;

    renderPaymentStatistics();

    const keyword = normalize(
        $('paymentSearch')?.value || ''
    );

    const statusFilter =
        $('paymentStatusFilter')?.value || '';

    const filtered = allInvoices.filter(invoice => {

        const student = allStudents.find(item =>
            String(item.nim) === String(invoice.nim)
        );

        const latestPayment = getLatestPayment(invoice.id);

        const searchText = [
            invoice.nim,
            student?.nama,
            invoice.tahun_akademik,
            invoice.status,
            latestPayment?.status
        ].join(' ');

        const matchesSearch =
            normalize(searchText).includes(keyword);

        const matchesStatus =
            !statusFilter ||
            invoice.status === statusFilter ||
            latestPayment?.status === statusFilter;

        return matchesSearch && matchesStatus;
    });

    if (!filtered.length) {
        showError(
            body,
            allInvoices.length
                ? 'Tidak ditemukan tagihan yang sesuai.'
                : 'Belum ada tagihan mahasiswa.',
            6
        );

        return;
    }

    body.innerHTML = filtered.map(invoice => {

        const student = allStudents.find(item =>
            String(item.nim) === String(invoice.nim)
        );

        const latestPayment = getLatestPayment(invoice.id);

        const paymentStatus =
            latestPayment?.status || invoice.status;

        return `
            <tr>
                <td>
                    <strong>
                        ${escapeHTML(student?.nama || 'Nama tidak ditemukan')}
                    </strong>
                    <small>${escapeHTML(invoice.nim)}</small>
                </td>

                <td>
                    ${escapeHTML(invoice.tahun_akademik)}
                </td>

                <td>
                    ${escapeHTML(invoice.total_sks)} SKS
                </td>

                <td>
                    <strong>
                        ${formatRupiah(invoice.total_tagihan)}
                    </strong>
                </td>

                <td>
                    ${statusBadge(paymentStatus)}
                </td>

                <td>
                    <button
                        type="button"
                        class="btn btn-primary btn-sm"
                        data-payment-detail="${escapeHTML(invoice.id)}">
                        Detail
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}


// =====================================================
// DETAIL TAGIHAN DAN PEMBAYARAN
// =====================================================

function renderPaymentDetail(invoiceId) {

    const container = $('paymentDetail');

    if (!container) return;

    const invoice = allInvoices.find(item =>
        String(item.id) === String(invoiceId)
    );

    if (!invoice) {
        showError(container, 'Tagihan tidak ditemukan.');
        return;
    }

    selectedInvoiceId = invoice.id;

    const student = allStudents.find(item =>
        String(item.nim) === String(invoice.nim)
    );

    const details = allInvoiceDetails.filter(item =>
        String(item.tagihan_id) === String(invoice.id)
    );

    const payments = allPayments.filter(item =>
        String(item.tagihan_id) === String(invoice.id)
    );

    container.innerHTML = `
        <div class="panel">

            <h3>Informasi Mahasiswa</h3>

            <p>
                Nama:
                <strong>
                    ${escapeHTML(student?.nama || '-')}
                </strong>
            </p>

            <p>NIM: ${escapeHTML(invoice.nim)}</p>

            <p>
                Tahun Akademik:
                ${escapeHTML(invoice.tahun_akademik)}
            </p>

            <p>
                Periode:
                ${escapeHTML(invoice.periode)}
            </p>

            <p>
                Status Tagihan:
                ${statusBadge(invoice.status)}
            </p>

            <hr>

            <h3>Rincian Mata Kuliah</h3>

            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Kode MK</th>
                            <th>Mata Kuliah</th>
                            <th>SKS</th>
                            <th>Tarif/SKS</th>
                            <th>Subtotal</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${
                            details.length
                                ? details.map(detail => `
                                    <tr>
                                        <td>${escapeHTML(detail.kode_mk)}</td>
                                        <td>${escapeHTML(detail.nama_mk)}</td>
                                        <td>${escapeHTML(detail.sks)}</td>
                                        <td>${formatRupiah(detail.tarif_per_sks)}</td>
                                        <td>${formatRupiah(detail.subtotal)}</td>
                                    </tr>
                                `).join('')
                                : `
                                    <tr>
                                        <td colspan="5" class="empty">
                                            Tidak ada rincian mata kuliah.
                                        </td>
                                    </tr>
                                `
                        }
                    </tbody>
                </table>
            </div>

            <h3 style="margin-top:20px">
                Total Pembayaran
            </h3>

            <h2>
                ${formatRupiah(invoice.total_tagihan)}
            </h2>

            <hr>

            <h3>Riwayat Pembayaran</h3>

            ${
                payments.length
                    ? payments.map(payment => `
                        <div class="panel">

                            <p>
                                Metode:
                                ${escapeHTML(payment.metode)}
                            </p>

                            <p>
                                Bank:
                                ${escapeHTML(payment.bank_code)}
                            </p>

                            <p>
                                Nominal:
                                ${formatRupiah(payment.nominal)}
                            </p>

                            <p>
                                Kode Referensi:
                                ${escapeHTML(payment.kode_referensi)}
                            </p>

                            <p>
                                Status:
                                ${statusBadge(payment.status)}
                            </p>

                            <p>
                                Jenis transaksi:
                                ${
                                    payment.is_simulation
                                        ? '<strong>SIMULASI</strong>'
                                        : '<strong>Perlu diperiksa</strong>'
                                }
                            </p>

                            ${
                                payment.bukti_path
                                    ? `
                                        <button
                                            type="button"
                                            class="btn btn-outline btn-sm"
                                            data-open-proof="${escapeHTML(payment.id)}">
                                            Lihat Bukti Transfer
                                        </button>
                                    `
                                    : '<p class="sub">Tidak ada bukti transfer.</p>'
                            }

                            ${
                                payment.catatan_staff
                                    ? `
                                        <p>
                                            Catatan Staff:
                                            ${escapeHTML(payment.catatan_staff)}
                                        </p>
                                    `
                                    : ''
                            }

                            ${
                                payment.status === 'Menunggu Verifikasi'
                                    ? `
                                        <div class="course-list">

                                            <button
                                                type="button"
                                                class="btn btn-primary btn-sm"
                                                data-verify-payment="${escapeHTML(payment.id)}"
                                                data-decision="Lunas">
                                                Terima Pembayaran
                                            </button>

                                            <button
                                                type="button"
                                                class="btn btn-outline btn-sm"
                                                data-verify-payment="${escapeHTML(payment.id)}"
                                                data-decision="Ditolak">
                                                Tolak Pembayaran
                                            </button>

                                        </div>
                                    `
                                    : ''
                            }

                        </div>
                    `).join('')
                    : '<div class="empty">Belum ada transaksi pembayaran.</div>'
            }

        </div>
    `;
}


// =====================================================
// MEMBUKA BUKTI TRANSFER SECARA AMAN
// =====================================================

async function openPaymentProof(paymentId) {

    const payment = allPayments.find(item =>
        String(item.id) === String(paymentId)
    );

    if (!payment?.bukti_path) {
        showMessage('Bukti transfer tidak ditemukan.');
        return;
    }

    try {

        const { data, error } = await supabase
            .storage
            .from('bukti-pembayaran-semester-antara')
            .createSignedUrl(payment.bukti_path, 60);

        if (error) throw error;

        if (!data?.signedUrl) {
            throw new Error('Link bukti transfer tidak tersedia.');
        }

        window.open(
            data.signedUrl,
            '_blank',
            'noopener,noreferrer'
        );

    } catch (error) {

        console.error('Gagal membuka bukti transfer:', error);

        showMessage(
            error.message || 'Gagal membuka bukti transfer.'
        );
    }
}


// =====================================================
// VERIFIKASI PEMBAYARAN
// =====================================================

async function verifyPayment(paymentId, decision) {

    if (!['Lunas', 'Ditolak'].includes(decision)) {
        return;
    }

    const payment = allPayments.find(item =>
        String(item.id) === String(paymentId)
    );

    if (!payment) {
        showMessage('Data pembayaran tidak ditemukan.');
        return;
    }

    if (payment.status !== 'Menunggu Verifikasi') {
        showMessage('Pembayaran ini sudah tidak menunggu verifikasi.');
        return;
    }

    let note = null;

    if (decision === 'Ditolak') {
        note = prompt(
            'Masukkan alasan penolakan pembayaran:'
        );

        if (note === null) return;

        if (!note.trim()) {
            showMessage('Alasan penolakan wajib diisi.');
            return;
        }
    } else {
        if (!confirm('Yakin ingin menerima pembayaran ini?')) {
            return;
        }
    }

    try {

        const { data, error } = await supabase
            .from('pembayaran_semester_antara')
            .update({
                status: decision,
                catatan_staff: note
            })
            .eq('id', paymentId)
            .eq('status', 'Menunggu Verifikasi')
            .select('id')
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            throw new Error(
                'Pembayaran tidak berubah. Periksa kembali status transaksi.'
            );
        }

        await loadPayments();

        renderPayments();

        if (selectedInvoiceId) {
            renderPaymentDetail(selectedInvoiceId);
        }

        showMessage(
            decision === 'Lunas'
                ? 'Pembayaran berhasil diverifikasi.'
                : 'Pembayaran berhasil ditolak.'
        );

    } catch (error) {

        console.error('Gagal memverifikasi pembayaran:', error);

        showMessage(
            error.message || 'Gagal memproses pembayaran.'
        );
    }
}


// =====================================================
// STATISTIK DASHBOARD
// =====================================================

function renderStatistics() {
    const total = allRequests.length;

    // Pengajuan yang membutuhkan keputusan Staff/Admin
    const pending = allRequests.filter(request =>
        [
            'menunggu review',
            'ready for approval'
        ].includes(normalize(request.status))
    ).length;

    const approved = allRequests.filter(request =>
        normalize(request.status) === 'disetujui'
    ).length;

    const activeVoting = allVoting.filter(item =>
        [
            'menunggu voting',
            'voting berlangsung'
        ].includes(normalize(item.status))
    ).length;

    setStat('statRequests', total);
    setStat('statPending', pending);
    setStat('statApproved', approved);
    setStat('statVoting', activeVoting);
}

// =====================================================
// RENDER DATA MAHASISWA
// =====================================================

function renderStudents() {
    const container = $('studentsContent');

    if (!container) return;

    if (!allStudents.length) {
        showError(container, 'Belum ada data mahasiswa.');
        return;
    }

    container.innerHTML = `
        <div class="table-wrap">
            <table>
                <thead>
                    <tr>
                        <th>NIM</th>
                        <th>Nama</th>
                        <th>Program Studi</th>
                        <th>Semester</th>
                        <th>IPK</th>
                        <th>Kelas</th>
                    </tr>
                </thead>

                <tbody>
                    ${allStudents.map(student => `
                        <tr>
                            <td>${escapeHTML(student.nim)}</td>
                            <td>${escapeHTML(student.nama)}</td>
                            <td>${escapeHTML(student.program_studi)}</td>
                            <td>${escapeHTML(student.semester)}</td>
                            <td>${escapeHTML(student.ipk)}</td>
                            <td>${escapeHTML(student.kelas)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>

        <p class="sub">
            Total mahasiswa: ${allStudents.length}
        </p>
    `;
}

// =====================================================
// RENDER MATA KULIAH
// =====================================================


function renderCourses(searchText = '') {

    const body = $('coursesBody');
    const total = $('coursesTotal');

    if (!body) return;

    const keyword = normalize(searchText);

    const filtered = allCourses.filter(course => {

        const text = [
            course.kode_mk,
            course.nama_mk,
            course.program_studi,
            course.semester,
            course.sks
        ].join(' ');

        return normalize(text).includes(keyword);
    });

    if (!filtered.length) {

        showError(
            body,
            allCourses.length
                ? 'Mata kuliah tidak ditemukan.'
                : 'Belum ada data mata kuliah.',
            4
        );

        if (total) total.textContent = '';

        return;
    }

    body.innerHTML = filtered.map(course => `
        <tr>
            <td>${escapeHTML(course.kode_mk)}</td>
            <td>${escapeHTML(course.nama_mk)}</td>
            <td>${escapeHTML(course.sks)}</td>
            <td>${escapeHTML(course.semester)}</td>
        </tr>
    `).join('');

    if (total) {
        total.textContent =
            `Menampilkan ${filtered.length} dari ${allCourses.length} mata kuliah.`;
    }
}


// =====================================================
// RENDER SELURUH PENGAJUAN
// =====================================================

function renderRequests(searchText = '') {
    const body = $('requestsBody');

    if (!body) return;

    const keyword = normalize(searchText);

    const filtered = allRequests.filter(request => {
        const text = [
            request.nim,
            request.nama_mahasiswa,
            request.kode_mk,
            request.nama_mk,
            request.jenis_pengajuan,
            request.status
        ].join(' ');

        return normalize(text).includes(keyword);
    });

    if (!filtered.length) {
        showError(
            body,
            allRequests.length
                ? 'Pengajuan tidak ditemukan.'
                : 'Belum ada data pengajuan.',
            5
        );
        return;
    }

    body.innerHTML = filtered.map(request => `
        <tr>
            <td>
                <strong>${escapeHTML(request.nama_mahasiswa)}</strong>
                <small>${escapeHTML(request.nim)}</small>
            </td>

            <td>
                ${escapeHTML(request.nama_mk)}
                <small>${escapeHTML(request.kode_mk)}</small>
            </td>

            <td>${escapeHTML(request.jenis_pengajuan)}</td>

            <td>${formatDate(request.tanggal_pengajuan)}</td>

            <td>${statusBadge(request.status)}</td>
        </tr>
    `).join('');
}

// =====================================================
// RENDER PENGAJUAN TERBARU
// =====================================================

function renderRecentRequests() {
    const body = $('recentRequests');

    if (!body) return;

    const recent = allRequests.slice(0, 5);

    if (!recent.length) {
        showError(body, 'Belum ada pengajuan.', 4);
        return;
    }

    body.innerHTML = recent.map(request => `
        <tr>
            <td>
                ${escapeHTML(request.nama_mahasiswa)}
                <small>${escapeHTML(request.nim)}</small>
            </td>

            <td>${escapeHTML(request.nama_mk)}</td>

            <td>${escapeHTML(request.jenis_pengajuan)}</td>

            <td>${statusBadge(request.status)}</td>
        </tr>
    `).join('');
}

// =====================================================
// RENDER PERSETUJUAN STAFF / ADMIN
// Tahap Pengajuan dan Tahap Voting
// =====================================================

function renderApproval() {
    const body = $('approvalBody');

    if (!body) return;

    const pending = allRequests.filter(request =>
        normalize(request.status) === 'menunggu review'
    );

    if (!pending.length) {
        showError(
            body,
            'Tidak ada pengajuan yang menunggu pemeriksaan.',
            5
        );
        return;
    }

    body.innerHTML = pending.map(request => {
        const juniorFallback =
            request.jenis_pengajuan === 'Mengulang' &&
            request.jalur_pelaksanaan === 'Pembentukan Kelas Baru' &&
            request.batas_voting_at &&
            new Date(request.batas_voting_at) <= new Date() &&
            (request.catatan_status || '')
                .includes('Belum ditemukan kelas junior');

        const stage = juniorFallback
            ? 'Penempatan'
            : 'Pengajuan';

        const actionLabel = juniorFallback
            ? 'Pilih Kelas Junior'
            : 'Lanjutkan ke Voting';

        return `
            <tr>
                <td>
                    <strong>${escapeHTML(request.nama_mahasiswa)}</strong>
                    <small>${escapeHTML(request.nim)}</small>
                </td>

                <td>
                    ${escapeHTML(request.nama_mk)}
                    <small>${escapeHTML(request.kode_mk)}</small>
                </td>

                <td>${escapeHTML(request.jenis_pengajuan)}</td>

                <td>${statusBadge(request.status)}</td>

                <td>
                    <button
                        type="button"
                        class="btn btn-primary btn-sm"
                        data-approval-action="Disetujui"
                        data-approval-stage="${stage}"
                        data-request-id="${escapeHTML(request.id)}">
                        ${actionLabel}
                    </button>

                    <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        data-approval-action="Ditolak"
                        data-approval-stage="${stage}"
                        data-request-id="${escapeHTML(request.id)}">
                        Tolak
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

// =====================================================
// RENDER DATA VOTING
// =====================================================

function getVoteCount(requestId) {
    return allVotes.filter(vote =>
        String(vote.pengajuan_id) === String(requestId)
    ).length;
}


function renderVoting() {
    const preview = $('votingPreview');
    const content = $('votingContent');

    if (!allVoting.length) {
        const message = `
            <div class="empty">
                Belum ada data voting di database.
            </div>
        `;

        if (preview) preview.innerHTML = message;
        if (content) content.innerHTML = message;

        return;
    }

    const active = allVoting.filter(item =>
        [
            'menunggu voting',
            'voting berlangsung'
        ].includes(normalize(item.status))
    );

    const renderItems = items => items.map(item => {

        const count = getVoteCount(item.id);
        const minimum = 15;
        const remaining = Math.max(0, minimum - count);

        const ready =
            normalize(item.status) === 'ready for approval';

        return `
            <div class="panel">

                <div class="panel-head">
                    <h3>${escapeHTML(item.nama_mk)}</h3>
                    ${statusBadge(item.status)}
                </div>

                <p>
                    Kode MK:
                    ${escapeHTML(item.kode_mk || '-')}
                </p>

                <p>
                    Jenis:
                    ${escapeHTML(item.jenis_pengajuan || '-')}
                </p>

                <p>
                    SKS:
                    ${escapeHTML(item.sks ?? '-')}
                </p>

                <p>
                    Tahun Akademik:
                    ${escapeHTML(item.tahun_akademik || '-')}
                </p>

                <p>
                    Semester Akademik:
                    ${escapeHTML(item.semester_akademik || '-')}
                </p>

                <p>
                    Jumlah Voting:
                    <strong>${count}</strong> mahasiswa
                </p>

                <p>
                    ${
                        ready
                            ? 'Voting telah mencapai tahap pemeriksaan Staff/Admin.'
                            : count >= minimum
                                ? 'Target minimal 15 mahasiswa telah tercapai.'
                                : `Masih membutuhkan ${remaining} mahasiswa.`
                    }
                </p>

                ${
                    ready
                        ? `
                            <div class="course-list">
                                <button
                                    type="button"
                                    class="btn btn-primary btn-sm"
                                    data-approval-action="Disetujui"
                                    data-approval-stage="Voting"
                                    data-request-id="${escapeHTML(item.id)}">
                                    Setujui Hasil Voting
                                </button>

                                <button
                                    type="button"
                                    class="btn btn-outline btn-sm"
                                    data-approval-action="Ditolak"
                                    data-approval-stage="Voting"
                                    data-request-id="${escapeHTML(item.id)}">
                                    Tolak Hasil Voting
                                </button>
                            </div>
                        `
                        : ''
                }

            </div>
        `;
    }).join('');

    if (preview) {
        preview.innerHTML = active.length
            ? renderItems(active.slice(0, 3))
            : '<div class="empty">Tidak ada voting yang sedang berlangsung.</div>';
    }

    if (content) {
        content.innerHTML = renderItems(allVoting);
    }
}

// =====================================================
// RENDER DATA DOSEN
// =====================================================

function renderLecturers() {
    const container = $('lecturersContent');

    if (!container) return;

    if (!allLecturers.length) {
        showError(container, 'Belum ada data dosen.');
        return;
    }

    container.innerHTML = `
        <div class="table-wrap">
            <table>
                <thead>
                    <tr>
                        <th>Nama Dosen</th>
                        <th>Username</th>
                        <th>Role</th>
                    </tr>
                </thead>

                <tbody>
                    ${allLecturers.map(lecturer => `
                        <tr>
                            <td>${escapeHTML(lecturer.nama)}</td>
                            <td>${escapeHTML(lecturer.username)}</td>
                            <td>${escapeHTML(lecturer.role)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>

        <p class="sub">
            Total dosen: ${allLecturers.length}
        </p>
    `;
}


// =====================================================
// JADWAL KELAS SEMESTER ANTARA
// Tabel: jadwal_kelas
// =====================================================

// Mengambil mata kuliah yang sudah disetujui.
// Mata kuliah yang sama hanya ditampilkan satu kali
// untuk periode akademik yang sama.

function getApprovedCourses() {
    const approved = allRequests.filter(request =>
        normalize(request.status) === 'disetujui'
    );

    const unique = new Map();

    approved.forEach(request => {
        if (!request.kode_mk) return;

        const key = [
            request.kode_mk,
            request.tahun_akademik || '',
            request.semester_akademik || ''
        ].join('|');

        if (!unique.has(key)) {
            unique.set(key, {
                kode_mk: request.kode_mk,
                nama_mk: request.nama_mk,
                tahun_akademik: request.tahun_akademik,
                semester_akademik: request.semester_akademik
            });
        }
    });

    return Array.from(unique.values());
}


// =====================================================
// MEMUAT PILIHAN MATA KULIAH DAN DOSEN
// =====================================================



function renderScheduleOptions() {
    const courseSelect = $('scheduleCourse');
    const lecturerSelect = $('scheduleLecturer');

    if (!courseSelect || !lecturerSelect) return;

    const selectedCourse = courseSelect.value;
    const selectedLecturer = lecturerSelect.value;

    // Gabungkan mata kuliah disetujui dan yang sudah dijadwalkan.
    const courseMap = new Map();

    [...getApprovedCourses(), ...allSchedules].forEach(course => {
        if (!course.kode_mk) return;

        const key = [
            course.kode_mk,
            course.tahun_akademik || '',
            course.semester_akademik || ''
        ].join('|');

        if (!courseMap.has(key)) {
            courseMap.set(key, course);
        }
    });

    const courses = Array.from(courseMap.values());

    courseSelect.innerHTML = `
        <option value="">Pilih Mata Kuliah</option>
        ${courses.map(course => {
            const value = JSON.stringify({
                kode_mk: course.kode_mk,
                tahun_akademik: course.tahun_akademik || '',
                semester_akademik: course.semester_akademik || ''
            });

            return `
                <option value="${escapeHTML(value)}">
                    ${escapeHTML(course.nama_mk)}
                    (${escapeHTML(course.kode_mk)})
                    - ${escapeHTML(course.tahun_akademik || '-')}
                    ${escapeHTML(course.semester_akademik || '')}
                </option>
            `;
        }).join('')}
    `;

    if (selectedCourse) {
        courseSelect.value = selectedCourse;
    }

    // Tampilkan dosen dari tabel profil_pengguna.
    lecturerSelect.innerHTML = `
        <option value="">Pilih Dosen Pengampu</option>
        ${allLecturers.map(lecturer => `
            <option value="${escapeHTML(lecturer.id)}">
                ${escapeHTML(lecturer.nama)}
            </option>
        `).join('')}
    `;

    if (selectedLecturer) {
        lecturerSelect.value = selectedLecturer;
    }
}



// =====================================================
// OTOMATIS MENGISI TAHUN DAN SEMESTER
// =====================================================

function updateScheduleCourseInfo() {
    const value = $('scheduleCourse')?.value;

    if (!value) {
        $('scheduleYear').value = '';
        $('scheduleSemester').value = '';
        return;
    }

    try {
        const course = JSON.parse(value);

        $('scheduleYear').value =
            course.tahun_akademik || '';

        $('scheduleSemester').value =
            course.semester_akademik || '';

    } catch (error) {
        console.error('Pilihan mata kuliah tidak valid:', error);
    }
}


// =====================================================
// MEMUAT JADWAL DARI SUPABASE
// =====================================================

async function loadSchedules() {
    const { data, error } = await supabase
        .from('jadwal_kelas')
        .select('*')
        .order('hari', { ascending: true })
        .order('jam_mulai', { ascending: true });

    if (error) throw error;

    allSchedules = data || [];

    renderSchedules();
}

// =====================================================
// RENDER DAFTAR JADWAL
// =====================================================

function renderSchedules() {
    const body = $('schedulesBody');

    if (!body) return;

    if (!allSchedules.length) {
        showError(
            body,
            'Belum ada jadwal kelas yang dibuat.',
            7
        );
        return;
    }

    body.innerHTML = allSchedules.map(schedule => {
        const lecturer = allLecturers.find(item =>
            String(item.id) === String(schedule.dosen_id)
        );

        const lecturerName =
            schedule.nama_dosen ||
            lecturer?.nama ||
            'Belum ditentukan';

        return `
            <tr>
                <td>
                    <strong>${escapeHTML(schedule.nama_mk)}</strong>
                    <small>${escapeHTML(schedule.kode_mk)}</small>
                </td>

                <td>${escapeHTML(schedule.kelas)}</td>

                <td>${escapeHTML(schedule.hari)}</td>

                <td>
                    ${escapeHTML(String(schedule.jam_mulai).substring(0, 5))}
                    -
                    ${escapeHTML(String(schedule.jam_selesai).substring(0, 5))}
                </td>

                <td>
                    ${escapeHTML(schedule.gedung)}
                    <small>Ruang ${escapeHTML(schedule.ruangan)}</small>
                </td>

                <td>
                    ${escapeHTML(lecturerName)}
                </td>

                <td>
                    <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        data-edit-schedule="${escapeHTML(schedule.id)}">
                        Edit
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}


// =====================================================
// RESET FORM JADWAL
// =====================================================

function resetScheduleForm() {
    const form = $('scheduleForm');

    if (!form) return;

    form.reset();

    $('scheduleId').value = '';
    $('scheduleClass').value = 'SA';

    $('scheduleFormTitle').textContent =
        'Tambah Jadwal Kelas';

    $('saveScheduleButton').textContent =
        'Simpan Jadwal';

    $('cancelScheduleEdit').hidden = true;

    renderScheduleOptions();
    updateScheduleCourseInfo();
}


// =====================================================
// EDIT JADWAL
// =====================================================



async function editSchedule(scheduleId) {
    const schedule = allSchedules.find(item =>
        String(item.id) === String(scheduleId)
    );

    if (!schedule) {
        showMessage('Jadwal tidak ditemukan.');
        return;
    }

    try {
        // Pastikan data dosen sudah tersedia.
        if (!allLecturers.length) {
            await loadLecturers();
        }

        renderScheduleOptions();

        $('scheduleId').value = schedule.id;

        $('scheduleCourse').value = JSON.stringify({
            kode_mk: schedule.kode_mk,
            tahun_akademik: schedule.tahun_akademik || '',
            semester_akademik: schedule.semester_akademik || ''
        });

        updateScheduleCourseInfo();

        $('scheduleClass').value = schedule.kelas || '';
        $('scheduleDay').value = schedule.hari || '';

        const lecturerSelect = $('scheduleLecturer');

        // Jika dosen lama tidak ada di daftar hasil query,
        // tetap tampilkan nama dosen yang tersimpan pada jadwal.
        if (
            schedule.dosen_id &&
            !allLecturers.some(item =>
                String(item.id) === String(schedule.dosen_id)
            )
        ) {
            const option = document.createElement('option');

            option.value = schedule.dosen_id;
            option.textContent =
                schedule.nama_dosen || 'Dosen tersimpan';

            lecturerSelect.appendChild(option);
        }

        lecturerSelect.value = schedule.dosen_id || '';

        $('scheduleStart').value =
            String(schedule.jam_mulai || '').substring(0, 5);

        $('scheduleEnd').value =
            String(schedule.jam_selesai || '').substring(0, 5);

        $('scheduleBuilding').value = schedule.gedung || '';
        $('scheduleRoom').value = schedule.ruangan || '';

        $('scheduleFormTitle').textContent = 'Edit Jadwal Kelas';
        $('saveScheduleButton').textContent = 'Simpan Perubahan';
        $('cancelScheduleEdit').hidden = false;

        $('scheduleForm').scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });

    } catch (error) {
        console.error('Gagal membuka formulir edit jadwal:', error);
        showMessage('Gagal memuat daftar dosen. Periksa data dosen dan kebijakan RLS.');
    }
}


// =====================================================
// VALIDASI BENTROK JADWAL DAN RUANGAN
// =====================================================


function checkScheduleConflict(formData, currentId = '') {
    const start = formData.jam_mulai;
    const end = formData.jam_selesai;

    return allSchedules.find(schedule => {
        // Abaikan jadwal yang sedang diedit.
        if (String(schedule.id) === String(currentId)) {
            return false;
        }

        // Hanya periksa jadwal pada tahun dan semester yang sama.
        const sameAcademicPeriod =
            String(schedule.tahun_akademik) ===
                String(formData.tahun_akademik) &&
            String(schedule.semester_akademik) ===
                String(formData.semester_akademik);

        if (!sameAcademicPeriod) return false;

        const sameDay = schedule.hari === formData.hari;

        if (!sameDay) return false;

        const oldStart = String(schedule.jam_mulai).substring(0, 5);
        const oldEnd = String(schedule.jam_selesai).substring(0, 5);

        const overlap = start < oldEnd && end > oldStart;

        if (!overlap) return false;

        const sameRoom =
            normalize(schedule.gedung) === normalize(formData.gedung) &&
            normalize(schedule.ruangan) === normalize(formData.ruangan);

        const sameLecturer =
            formData.dosen_id &&
            schedule.dosen_id &&
            String(schedule.dosen_id) === String(formData.dosen_id);

        if (sameRoom) {
            return {
                schedule,
                type: 'room'
            };
        }

        if (sameLecturer) {
            return {
                schedule,
                type: 'lecturer'
            };
        }

        return false;
    });
}



// =====================================================
// SIMPAN JADWAL KE SUPABASE
// =====================================================


async function saveSchedule(event) {
    event.preventDefault();

    const form = $('scheduleForm');

    if (!form.reportValidity()) return;

    const scheduleId = $('scheduleId').value;

    let selectedCourse;

    try {
        selectedCourse = JSON.parse(
            $('scheduleCourse').value
        );
    } catch {
        showMessage('Pilih mata kuliah terlebih dahulu.');
        return;
    }

    // Cari mata kuliah yang sudah disetujui.
    const approvedCourse = getApprovedCourses().find(course =>
        String(course.kode_mk) === String(selectedCourse.kode_mk) &&
        String(course.tahun_akademik) === String(selectedCourse.tahun_akademik) &&
        String(course.semester_akademik) === String(selectedCourse.semester_akademik)
    );

    // Jika sedang mengedit, ambil data jadwal sebelumnya.
    const existingSchedule = scheduleId
        ? allSchedules.find(item =>
            String(item.id) === String(scheduleId)
        )
        : null;

    if (scheduleId && !existingSchedule) {
        showMessage('Jadwal yang akan diedit tidak ditemukan.');
        return;
    }

    // Jadwal baru wajib menggunakan mata kuliah disetujui.
    // Jadwal lama tetap boleh diedit jika mata kuliahnya
    // tidak lagi muncul pada daftar persetujuan.
    const sameExistingCourse =
        existingSchedule &&
        String(existingSchedule.kode_mk) === String(selectedCourse.kode_mk) &&
        String(existingSchedule.tahun_akademik) === String(selectedCourse.tahun_akademik) &&
        String(existingSchedule.semester_akademik) === String(selectedCourse.semester_akademik);

    if (!approvedCourse && !sameExistingCourse) {
        showMessage('Mata kuliah belum disetujui.');
        return;
    }

    const courseData = approvedCourse || existingSchedule;

    const start = $('scheduleStart').value;
    const end = $('scheduleEnd').value;

    if (!start || !end || end <= start) {
        showMessage('Jam selesai harus setelah jam mulai.');
        return;
    }

    const selectedLecturer = allLecturers.find(lecturer =>
        String(lecturer.id) === String($('scheduleLecturer').value)
    );

    if (!selectedLecturer) {
        showMessage('Pilih dosen pengampu terlebih dahulu.');
        return;
    }

    const formData = {
        kode_mk: courseData.kode_mk,
        nama_mk: courseData.nama_mk,
        tahun_akademik: courseData.tahun_akademik,
        semester_akademik: courseData.semester_akademik,
        kelas: $('scheduleClass').value.trim(),
        hari: $('scheduleDay').value,
        jam_mulai: start,
        jam_selesai: end,
        gedung: $('scheduleBuilding').value.trim(),
        ruangan: $('scheduleRoom').value.trim(),
        dosen_id: selectedLecturer.id,
        nama_dosen: selectedLecturer.nama
    };

    if (
        !formData.kelas ||
        !formData.hari ||
        !formData.gedung ||
        !formData.ruangan
    ) {
        showMessage('Semua informasi jadwal wajib diisi.');
        return;
    }

    // Periksa bentrok ruangan dan dosen.
    const conflict = checkScheduleConflict(
        formData,
        scheduleId
    );

    if (conflict) {
        if (conflict.type === 'room') {
            showMessage(
                `Ruangan ${conflict.schedule.ruangan} di ${conflict.schedule.gedung} sudah digunakan pada waktu tersebut.`
            );
        } else {
            showMessage(
                `Dosen ${conflict.schedule.nama_dosen || 'tersebut'} sudah memiliki jadwal pada waktu tersebut.`
            );
        }

        return;
    }

    const button = $('saveScheduleButton');

    button.disabled = true;
    button.textContent = 'Menyimpan...';

    try {
        const { data: sessionData, error: sessionError } =
            await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        const user = sessionData.session?.user;

        if (!user) {
            throw new Error('Sesi login tidak ditemukan.');
        }

        let result;

        if (scheduleId) {
            result = await supabase
                .from('jadwal_kelas')
                .update({
                    ...formData,
                    updated_at: new Date().toISOString()
                })
                .eq('id', scheduleId)
                .select()
                .single();

        } else {
            result = await supabase
                .from('jadwal_kelas')
                .insert({
                    ...formData,
                    created_by: user.id
                })
                .select()
                .single();
        }

        if (result.error) throw result.error;

        await loadSchedules();

        resetScheduleForm();

        showMessage(
            scheduleId
                ? 'Jadwal berhasil diperbarui.'
                : 'Jadwal berhasil disimpan.'
        );

    } catch (error) {
        console.error('Gagal menyimpan jadwal:', error);

        if (error.code === '23505') {
            showMessage(
                'Jadwal dengan data tersebut sudah tersedia.'
            );
        } else {
            showMessage(
                error.message || 'Gagal menyimpan jadwal.'
            );
        }

    } finally {
        button.disabled = false;

        button.textContent = scheduleId
            ? 'Simpan Perubahan'
            : 'Simpan Jadwal';
    }
}



// =====================================================
// RENDER SEMUA DATA
// =====================================================

function renderAll() {
    renderStatistics();
    renderStudents();
    renderCourses($('courseSearch')?.value || '');
    renderRequests($('requestSearch')?.value || '');
    renderRecentRequests();
    renderApproval();
    renderVoting();
    renderLecturers();
    renderRegistrationPeriods();
    renderPayments();
}

// =====================================================
// PROSES KEPUTUSAN STAFF / ADMIN
// RPC: proses_keputusan_staff
// =====================================================

// =====================================================
// PROSES KEPUTUSAN STAFF / ADMIN
// RPC:
// - proses_pengajuan_staff untuk pemeriksaan awal
// - proses_keputusan_staff untuk keputusan hasil voting
// =====================================================

async function chooseScheduleClass(request) {
    const { data: schedules, error } = await supabase
        .from('jadwal_kelas')
        .select(`
            id,
            kode_mk,
            nama_mk,
            kelas,
            hari,
            jam_mulai,
            jam_selesai,
            gedung,
            ruangan,
            nama_dosen,
            tahun_akademik,
            semester_akademik
        `)
        .eq('kode_mk', request.kode_mk)
        .eq('tahun_akademik', request.tahun_akademik)
        .eq('semester_akademik', request.semester_akademik)
        .order('kelas', { ascending: true });

    if (error) throw error;

    if (!schedules || schedules.length === 0) {
        throw new Error(
            'Tidak ditemukan jadwal kelas yang sesuai. Buat jadwal kelas terlebih dahulu.'
        );
    }

    // Pastikan setiap pilihan kelas hanya satu jadwal.
    const classMap = new Map();

    schedules.forEach(schedule => {
        if (!schedule.kelas) return;

        if (classMap.has(schedule.kelas)) {
            throw new Error(
                `Kelas ${schedule.kelas} memiliki lebih dari satu jadwal untuk mata kuliah ini. Periksa data jadwal terlebih dahulu.`
            );
        }

        classMap.set(schedule.kelas, schedule);
    });

    const availableClasses = Array.from(classMap.values());

    if (!availableClasses.length) {
        throw new Error('Tidak ada kelas yang dapat dipilih.');
    }

    // Jika hanya satu kelas, langsung gunakan kelas tersebut.
    if (availableClasses.length === 1) {
        return availableClasses[0].kelas;
    }

    return new Promise(resolve => {
        const dialog = document.createElement('dialog');

        dialog.style.cssText = `
            width: min(540px, 92%);
            max-height: 85vh;
            overflow-y: auto;
            border: none;
            border-radius: 16px;
            padding: 24px;
            box-shadow: 0 20px 60px rgba(0,0,0,.2);
        `;

        const options = availableClasses.map(schedule => `
            <option value="${escapeHTML(schedule.kelas)}">
                Kelas ${escapeHTML(schedule.kelas)}
                | ${escapeHTML(schedule.hari || '-')}
                | ${escapeHTML(String(schedule.jam_mulai || '-').substring(0, 5))}
                - ${escapeHTML(String(schedule.jam_selesai || '-').substring(0, 5))}
                | ${escapeHTML(schedule.gedung || '-')}
                ${escapeHTML(schedule.ruangan || '')}
                | ${escapeHTML(schedule.nama_dosen || 'Dosen belum ditentukan')}
            </option>
        `).join('');

        dialog.innerHTML = `
            <form method="dialog">

                <h3 style="margin-top:0">
                    Pilih Kelas Mahasiswa
                </h3>

                <p>
                    Mahasiswa:
                    <strong>
                        ${escapeHTML(request.nama_mahasiswa)}
                    </strong>
                </p>

                <p>
                    NIM: ${escapeHTML(request.nim)}
                </p>

                <p>
                    Mata Kuliah:
                    <strong>
                        ${escapeHTML(request.nama_mk)}
                    </strong>
                </p>

                <p>
                    Tahun Akademik:
                    ${escapeHTML(request.tahun_akademik || '-')}
                </p>

                <div style="margin:18px 0">
                    <label for="approvalClass">
                        Pilih kelas tujuan
                    </label>

                    <select
                        id="approvalClass"
                        required
                        style="
                            width:100%;
                            padding:12px;
                            margin-top:8px;
                            border:1px solid #ccc;
                            border-radius:8px;
                        ">

                        <option value="">
                            Pilih kelas
                        </option>

                        ${options}

                    </select>
                </div>

                <div style="
                    display:flex;
                    justify-content:flex-end;
                    gap:10px;
                    margin-top:20px;
                ">

                    <button
                        type="button"
                        class="btn btn-outline"
                        id="cancelClassSelection">
                        Batal
                    </button>

                    <button
                        type="submit"
                        class="btn btn-primary"
                        value="confirm">
                        Gunakan Kelas
                    </button>

                </div>

            </form>
        `;

        document.body.appendChild(dialog);

        const form = dialog.querySelector('form');
        const select = dialog.querySelector('#approvalClass');

        form.addEventListener('submit', event => {
            if (!select.value) {
                event.preventDefault();
                select.reportValidity();
            }
        });

        dialog.querySelector('#cancelClassSelection')
            .addEventListener('click', () => {
                dialog.close('cancel');
            });

        dialog.addEventListener('close', () => {
            const result =
                dialog.returnValue === 'confirm'
                    ? select.value
                    : null;

            dialog.remove();
            resolve(result);
        }, { once: true });

        dialog.showModal();
    });
}

async function chooseJuniorScheduleClass(request) {
    // Ambil seluruh pemilih pengajuan.
    const { data: votes, error: voteError } = await supabase
        .from('voting')
        .select('nim')
        .eq('pengajuan_id', request.id);

    if (voteError) throw voteError;

    const participantNims = [
        ...new Set([
            request.nim,
            ...(votes || []).map(v => v.nim)
        ])
    ];

    // Cari semester seluruh peserta.
    const { data: students, error: studentError } = await supabase
        .from('mahasiswa')
        .select('nim, semester')
        .in('nim', participantNims);

    if (studentError) throw studentError;

    if (!students || students.length !== participantNims.length) {
        throw new Error(
            'Data akademik salah satu peserta belum ditemukan.'
        );
    }

    const minSemester = Math.min(
        ...students.map(s => Number(s.semester))
    );

    // Ambil jadwal Semester Antara untuk mata kuliah tersebut.
    const { data: schedules, error: scheduleError } = await supabase
        .from('jadwal_kelas')
        .select(`
            id,
            kode_mk,
            nama_mk,
            kelas,
            hari,
            jam_mulai,
            jam_selesai,
            gedung,
            ruangan,
            nama_dosen,
            tahun_akademik,
            semester_akademik
        `)
        .eq('kode_mk', request.kode_mk)
        .eq('tahun_akademik', request.tahun_akademik)
        .eq('semester_akademik', 'Semester Antara');

    if (scheduleError) throw scheduleError;

    if (!schedules || !schedules.length) {
        throw new Error('Tidak ditemukan jadwal kelas Semester Antara.');
    }

    const { data: classes, error: classError } = await supabase
        .from('kelas_kuliah')
        .select('kode_mk, kelas, semester, kuota')
        .eq('kode_mk', request.kode_mk);

    if (classError) throw classError;

    const scheduleIds = schedules.map(s => s.id);

    const { data: enrolled, error: enrolledError } = await supabase
        .from('peserta_kelas')
        .select('jadwal_kelas_id, nim')
        .in('jadwal_kelas_id', scheduleIds)
        .eq('status', 'Terdaftar');

    if (enrolledError) throw enrolledError;

    // Saring kelas junior yang benar-benar memiliki kursi cukup.
    const availableClasses = schedules
        .map(schedule => {
            const classData = (classes || []).find(k =>
                k.kode_mk === schedule.kode_mk &&
                k.kelas === schedule.kelas
            );

            if (!classData) return null;

            if (Number(classData.semester) >= minSemester) {
                return null;
            }

            const currentStudents = (enrolled || []).filter(p =>
                p.jadwal_kelas_id === schedule.id
            );

            const enrolledNims = new Set(
                currentStudents.map(p => p.nim)
            );

            const studentsToAdd = participantNims.filter(nim =>
                !enrolledNims.has(nim)
            ).length;

            const remainingSeats =
                Number(classData.kuota || 0) -
                currentStudents.length;

            if (remainingSeats < studentsToAdd) {
                return null;
            }

            return {
                ...schedule,
                semesterKurikulum: Number(classData.semester),
                remainingSeats,
                studentsToAdd
            };
        })
        .filter(Boolean);

    if (!availableClasses.length) {
        throw new Error(
            'Tidak ditemukan kelas junior yang memiliki kuota cukup.'
        );
    }

    // Tampilkan pilihan kepada Staff.
    return new Promise(resolve => {
        const dialog = document.createElement('dialog');

        dialog.style.cssText = `
            width: min(540px, 92%);
            max-height: 85vh;
            overflow-y: auto;
            border: none;
            border-radius: 16px;
            padding: 24px;
            box-shadow: 0 20px 60px rgba(0,0,0,.2);
        `;

        const options = availableClasses.map(schedule => `
            <option value="${escapeHTML(schedule.kelas)}">
                ${escapeHTML(schedule.kelas)}
                | Semester ${schedule.semesterKurikulum}
                | Sisa ${schedule.remainingSeats} kursi
                | ${escapeHTML(schedule.hari)}
                | ${escapeHTML(schedule.ruangan)}
            </option>
        `).join('');

        dialog.innerHTML = `
            <form method="dialog">
                <h3>Pilih Kelas Junior</h3>

                <p>
                    Mata Kuliah:
                    <strong>${escapeHTML(request.nama_mk)}</strong>
                </p>

                <p>
                    Jumlah peserta:
                    <strong>${participantNims.length} mahasiswa</strong>
                </p>

                <label for="juniorClass">
                    Kelas tujuan
                </label>

                <select
                    id="juniorClass"
                    required
                    style="width:100%;padding:12px;margin-top:8px">
                    <option value="">Pilih kelas</option>
                    ${options}
                </select>

                <div style="
                    display:flex;
                    justify-content:flex-end;
                    gap:10px;
                    margin-top:20px">

                    <button
                        type="button"
                        class="btn btn-outline"
                        id="cancelJuniorClass">
                        Batal
                    </button>

                    <button
                        type="submit"
                        class="btn btn-primary"
                        value="confirm">
                        Gunakan Kelas
                    </button>
                </div>
            </form>
        `;

        document.body.appendChild(dialog);

        const select = dialog.querySelector('#juniorClass');

        dialog.querySelector('form').addEventListener(
            'submit',
            event => {
                if (!select.value) {
                    event.preventDefault();
                    select.reportValidity();
                }
            }
        );

        dialog.querySelector('#cancelJuniorClass')
            .addEventListener('click', () => {
                dialog.close('cancel');
            });

        dialog.addEventListener('close', () => {
            const result =
                dialog.returnValue === 'confirm'
                    ? select.value
                    : null;

            dialog.remove();
            resolve(result);
        }, { once: true });

        dialog.showModal();
    });
}

async function updateApproval(
    requestId,
    newStatus,
    stageOverride = null
) {

    if (!['Disetujui', 'Ditolak'].includes(newStatus)) {
        return;
    }

    const request = allRequests.find(item =>
        String(item.id) === String(requestId)
    );

    if (!request) {
        showMessage('Data pengajuan tidak ditemukan.');
        return;
    }

    const currentStatus = normalize(request.status);

    let tahap;

    if (stageOverride === 'Penempatan') {
        tahap = 'Penempatan';
    } else if (stageOverride === 'Voting') {
        tahap = 'Voting';
    } else if (currentStatus === 'menunggu review') {
        tahap = 'Pengajuan';
    } else if (currentStatus === 'ready for approval') {
        tahap = 'Voting';
    } else {
        showMessage('Status pengajuan tidak dapat diproses.');
        return;
    }

    let selectedClass = null;

    try {

        // Pilih kelas saat menyetujui hasil voting.
        if (newStatus === 'Disetujui') {
            if (tahap === 'Voting') {
                selectedClass = await chooseScheduleClass(request);
            } else if (tahap === 'Penempatan') {
                selectedClass = await chooseJuniorScheduleClass(request);
            }

            if (
                (tahap === 'Voting' || tahap === 'Penempatan') &&
                !selectedClass
            ) {
                showMessage('Pemilihan kelas dibatalkan.');
                return;
            }
        }

        let confirmationText;

        if (newStatus === 'Ditolak') {
            confirmationText =
                `Yakin ingin menolak pengajuan ${request.nama_mahasiswa}?`;
        } else if (tahap === 'Pengajuan') {
            confirmationText =
                `Lanjutkan pengajuan ${request.nama_mahasiswa} ke tahap voting?`;
        } else {
            confirmationText =
                `Setujui pengajuan ${request.nama_mahasiswa} dan tempatkan pada kelas ${selectedClass}?`;
        }

        if (newStatus === 'Ditolak') {
            confirmationText =
                `Yakin ingin menolak pengajuan ${request.nama_mahasiswa}?`;

        } else if (tahap === 'Pengajuan') {
            confirmationText =
                `Lanjutkan pengajuan ${request.nama_mahasiswa} ke tahap voting?`;

        } else {
            confirmationText =
                `Setujui pengajuan ${request.nama_mahasiswa} dan tempatkan pada kelas ${selectedClass}?`;
        }

        if (!confirm(confirmationText)) return;

        const { error } = await supabase.rpc(
            'proses_keputusan_staff',
            {
                p_pengajuan_id: request.id,
                p_tahap: tahap,
                p_keputusan: newStatus,
                p_catatan: null,
                p_kelas: selectedClass
            }
        );

        if (error) throw error;

        if (newStatus === 'Disetujui' && tahap === 'Penempatan') {
            showMessage(
                `Peserta berhasil ditempatkan ke kelas junior ${selectedClass}.`
            );

        } else if (newStatus === 'Disetujui' && tahap === 'Voting') {
            showMessage(
                `Pengajuan disetujui. Mahasiswa ditempatkan di kelas ${selectedClass}.`
            );

        } else if (newStatus === 'Disetujui' && tahap === 'Pengajuan') {
            showMessage(
                'Pengajuan berhasil dilanjutkan ke tahap voting.'
            );

        } else {
            showMessage('Pengajuan berhasil ditolak.');
        }

        // Muat ulang data setelah keputusan berhasil.
        await loadStaffDashboard();

        if (newStatus === 'Disetujui' && tahap === 'Voting') {
            showMessage(
                `Pengajuan disetujui. Mahasiswa ditempatkan di kelas ${selectedClass}.`
            );
        } else if (
            newStatus === 'Disetujui' &&
            tahap === 'Pengajuan'
        ) {
            showMessage(
                'Pengajuan berhasil dilanjutkan ke tahap voting.'
            );
        } else {
            showMessage(
                'Pengajuan berhasil ditolak.'
            );
        }

    } catch (error) {

        console.error(
            'Gagal memproses keputusan Staff:',
            error
        );

        showMessage(
            error.message ||
            'Terjadi kesalahan saat memproses pengajuan.'
        );
    }
}

// =====================================================
// LOAD SELURUH DATA
// =====================================================

async function loadStaffDashboard() {
    showMessage('Memuat data dashboard Staff...');

    const jobs = [
        ['Pengajuan', loadRequests],
        ['Mahasiswa', loadStudents],
        ['Mata Kuliah', loadCourses],
        ['Dosen', loadLecturers],
        ['Voting', loadVoting],
        ['Pembayaran', loadPayments],
        ['Periode Pendaftaran', loadRegistrationPeriods]
    ];

    const results = await Promise.allSettled(
        jobs.map(job => job[1]())
    );

    const failed = [];

    results.forEach((result, index) => {
        if (result.status === 'rejected') {
            console.error(
                `Gagal memuat ${jobs[index][0]}:`,
                result.reason
            );

            failed.push(jobs[index][0]);

            // Kosongkan data bagian yang gagal
            if (index === 0) allRequests = [];
            if (index === 1) allStudents = [];
            if (index === 2) allCourses = [];
            if (index === 3) allLecturers = [];
            if (index === 4) {
                allVoting = [];
                allVotes = [];
            }
            if (index === 5) {
                allInvoices = [];
                allPayments = [];
                allInvoiceDetails = [];
            }
            if (index === 6) {
                allRegistrationPeriods = [];
            }
        }
    });

    renderAll();

    if (failed.length) {
        showMessage(
            'Gagal memuat: ' + failed.join(', ') +
            '. Periksa Console dan kebijakan RLS.'
        );
    } else {
        showMessage('Seluruh data dashboard berhasil dimuat.');
    }
}

// =====================================================
// EVENT LISTENER
// =====================================================

document.addEventListener('DOMContentLoaded', async () => {

    // =====================================================
    // NAVIGASI HALAMAN STAFF
    // =====================================================

    const pageTitles = {
        dashboard: 'Dashboard',
        students: 'Data Mahasiswa',
        courses: 'Mata Kuliah',
        semester: 'Semester & SKS',
        registration: 'Periode Pendaftaran',
        requests: 'Semua Pengajuan',
        voting: 'Voting Kelas',
        approval: 'Persetujuan Pengajuan',
        schedules: 'Jadwal Kelas',
        payments: 'Tagihan & Pembayaran'
    };

    // =====================================================
    // NAVIGASI ANTARHALAMAN
    // =====================================================

    document.addEventListener('click', event => {
        const button = event.target.closest('[data-page]');

        if (!button) return;

        const pageId = button.dataset.page;

        // Pastikan halaman tujuan tersedia.
        if (!pageTitles[pageId]) return;

        const targetPage = document.getElementById(pageId);

        if (!targetPage || !targetPage.classList.contains('page')) {
            return;
        }

        // Sembunyikan seluruh halaman.
        document.querySelectorAll('.main .page').forEach(page => {
            page.classList.remove('active');
        });

        // Tampilkan halaman yang dipilih.
        targetPage.classList.add('active');

        // Perbarui menu aktif pada sidebar.
        document.querySelectorAll('#navigation [data-page]').forEach(item => {
            item.classList.toggle(
                'active',
                item.dataset.page === pageId
            );
        });

        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    });

    // Tanggal dashboard
    if ($('dashboardDate')) {
        $('dashboardDate').textContent =
            new Date().toLocaleDateString('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric'
            });
    }

    // Profil Staff
    await loadStaffProfile();

    // Pencarian mahasiswa belum memiliki input di HTML.
    // Pencarian mata kuliah
    $('courseSearch')?.addEventListener('input', event => {
        renderCourses(event.target.value);
    });

    // Pencarian pengajuan
    $('requestSearch')?.addEventListener('input', event => {
        renderRequests(event.target.value);
    });

    // =====================================================
    // EVENT KEPUTUSAN STAFF / ADMIN
    // =====================================================

    document.addEventListener('click', event => {

        const button = event.target.closest(
            '[data-approval-action]'
        );

        if (!button) return;

        if (button.disabled) return;

        button.disabled = true;

        updateApproval(
            button.dataset.requestId,
            button.dataset.approvalAction,
            button.dataset.approvalStage
        ).finally(() => {
            button.disabled = false;
        });
    });

    // Refresh jika tombol refresh tersedia
    $('refreshRequests')?.addEventListener(
        'click',
        loadStaffDashboard
    );

    // Logout ditangani oleh dashboard-auth.js
    // agar tidak terjadi dua proses logout.

    // Ambil semua data
    // =====================================================
    // EVENT JADWAL KELAS
    // =====================================================

    // Pilihan mata kuliah
    $('scheduleCourse')?.addEventListener(
        'change',
        updateScheduleCourseInfo
    );

    // Simpan jadwal
    $('scheduleForm')?.addEventListener(
        'submit',
        saveSchedule
    );

    // Batal edit
    $('cancelScheduleEdit')?.addEventListener(
        'click',
        resetScheduleForm
    );

    // Edit jadwal
    document.addEventListener('click', event => {
        const button = event.target.closest(
            '[data-edit-schedule]'
        );

        if (!button) return;

        editSchedule(button.dataset.editSchedule);
    });

    // Refresh jadwal
    $('refreshSchedules')?.addEventListener(
        'click',
        async () => {
            try {
                await loadSchedules();
                showMessage('Data jadwal berhasil diperbarui.');
            } catch (error) {
                console.error(error);
                showMessage('Gagal memuat jadwal.');
            }
        }
    );

    // =====================================================
    // EVENT PEMBAYARAN
    // =====================================================

    $('paymentSearch')?.addEventListener('input', () => {
        renderPayments();
    });

    $('paymentStatusFilter')?.addEventListener('change', () => {
        renderPayments();
    });

    $('refreshPayments')?.addEventListener('click', async () => {
        try {
            await loadPayments();
            renderPayments();
            showMessage('Data pembayaran berhasil diperbarui.');
        } catch (error) {
            console.error(error);
            showMessage('Gagal memuat data pembayaran.');
        }
    });

    document.addEventListener('click', async event => {

        const detailButton = event.target.closest(
            '[data-payment-detail]'
        );

        if (detailButton) {
            renderPaymentDetail(
                detailButton.dataset.paymentDetail
            );
            return;
        }

        const proofButton = event.target.closest(
            '[data-open-proof]'
        );

        if (proofButton) {
            await openPaymentProof(
                proofButton.dataset.openProof
            );
            return;
        }

        const verifyButton = event.target.closest(
            '[data-verify-payment]'
        );

        if (verifyButton) {
            if (verifyButton.disabled) return;

            verifyButton.disabled = true;

            try {
                await verifyPayment(
                    verifyButton.dataset.verifyPayment,
                    verifyButton.dataset.decision
                );
            } finally {
                verifyButton.disabled = false;
            }
        }
    });

    // =====================================================
    // EVENT PERIODE PENDAFTARAN
    // =====================================================

    setupRegistrationDateInputs();

    $('registrationPeriodForm')?.addEventListener(
        'submit',
        openRegistrationPeriod
    );

    $('refreshRegistrationPeriod')?.addEventListener(
        'click',
        async () => {
            const button = $('refreshRegistrationPeriod');

            button.disabled = true;
            button.textContent = 'Memuat...';

            try {
                await loadRegistrationPeriods();

                showMessage(
                    'Status periode pendaftaran berhasil diperbarui.'
                );

            } catch (error) {
                console.error(
                    'Gagal memuat periode pendaftaran:',
                    error
                );

                showMessage(
                    error.message ||
                    'Gagal memuat periode pendaftaran.'
                );

            } finally {
                button.disabled = false;
                button.textContent = 'Refresh';
            }
        }
    );

    // Ambil semua data dashboard
    await loadStaffDashboard();

    // Siapkan pilihan mata kuliah dan dosen
    renderScheduleOptions();

    // Ambil jadwal kelas
    try {
        await loadSchedules();

    } catch (error) {
        console.error('Gagal memuat jadwal:', error);

        showError(
            $('schedulesBody'),
            'Gagal mengambil jadwal dari database.',
            7
        );
    }
});


// =====================================================
// DEBUGGING
// =====================================================

window.loadStaffRequests = loadRequests;
window.loadStaffDashboard = loadStaffDashboard;


/* =========================================
   SIDEBAR COLLAPSIBLE
========================================= */

const sidebarToggle = document.getElementById('sidebarToggle');
const appContainer = document.querySelector('.app');

if (sidebarToggle && appContainer) {
    const navigationButtons = document.querySelectorAll(
        '#navigation button[data-page]'
    );

    // Tambahkan tooltip pada setiap menu
    navigationButtons.forEach(button => {
        const label = button.querySelector('span:not(.ico)');

        if (label) {
            button.title = label.textContent.trim();
        }
    });

    sidebarToggle.addEventListener('click', () => {
        const isCollapsed = appContainer.classList.toggle(
            'sidebar-collapsed'
        );

        sidebarToggle.textContent = isCollapsed ? '›' : '‹';
        sidebarToggle.setAttribute(
            'aria-expanded',
            String(!isCollapsed)
        );

        sidebarToggle.setAttribute(
            'aria-label',
            isCollapsed ? 'Buka sidebar' : 'Tutup sidebar'
        );

        sidebarToggle.title = isCollapsed
            ? 'Buka sidebar'
            : 'Tutup sidebar';
    });
}
