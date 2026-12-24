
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
        normalized.includes('approved')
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
    const { data, error } = await supabase
        .from('profil_pengguna')
        .select('*')
        .ilike('role', 'dosen')
        .order('nama', {
            ascending: true
        });

    if (error) throw error;

    allLecturers = data || [];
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

    body.innerHTML = pending.map(request => `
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
                    data-request-id="${escapeHTML(request.id)}">
                    Lanjutkan ke Voting
                </button>

                <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    data-approval-action="Ditolak"
                    data-request-id="${escapeHTML(request.id)}">
                    Tolak
                </button>
            </td>
        </tr>
    `).join('');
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

    const courses = getApprovedCourses();

    courseSelect.innerHTML = `
        <option value="">Pilih Mata Kuliah</option>
        ${courses.map(course => {
            const value = JSON.stringify({
                kode_mk: course.kode_mk,
                tahun_akademik: course.tahun_akademik || '',
                semester_akademik: course.semester_akademik || ''
            });

            return `
                <option
                    value="${escapeHTML(value)}"
                    ${value === selectedCourse ? 'selected' : ''}>
                    ${escapeHTML(course.nama_mk)}
                    (${escapeHTML(course.kode_mk)})
                    - ${escapeHTML(course.tahun_akademik || '-')}
                    ${escapeHTML(course.semester_akademik || '')}
                </option>
            `;
        }).join('')}
    `;

    lecturerSelect.innerHTML = `
        <option value="">Pilih Dosen</option>
        ${allLecturers.map(lecturer => `
            <option
                value="${escapeHTML(lecturer.id)}"
                ${String(lecturer.id) === selectedLecturer ? 'selected' : ''}>
                ${escapeHTML(lecturer.nama)}
            </option>
        `).join('')}
    `;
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

function editSchedule(scheduleId) {
    const schedule = allSchedules.find(item =>
        String(item.id) === String(scheduleId)
    );

    if (!schedule) {
        showMessage('Jadwal tidak ditemukan.');
        return;
    }

    const course = getApprovedCourses().find(item =>
        item.kode_mk === schedule.kode_mk &&
        item.tahun_akademik === schedule.tahun_akademik &&
        item.semester_akademik === schedule.semester_akademik
    );

    if (!course) {
        showMessage(
            'Mata kuliah ini tidak lagi ditemukan pada daftar persetujuan.'
        );
        return;
    }

    renderScheduleOptions();

    $('scheduleId').value = schedule.id;

    $('scheduleCourse').value = JSON.stringify({
        kode_mk: schedule.kode_mk,
        tahun_akademik: schedule.tahun_akademik,
        semester_akademik: schedule.semester_akademik
    });

    updateScheduleCourseInfo();

    $('scheduleClass').value = schedule.kelas;
    $('scheduleDay').value = schedule.hari;
    $('scheduleLecturer').value = schedule.dosen_id || '';

    $('scheduleStart').value =
        String(schedule.jam_mulai).substring(0, 5);

    $('scheduleEnd').value =
        String(schedule.jam_selesai).substring(0, 5);

    $('scheduleBuilding').value = schedule.gedung;
    $('scheduleRoom').value = schedule.ruangan;

    $('scheduleFormTitle').textContent =
        'Edit Jadwal Kelas';

    $('saveScheduleButton').textContent =
        'Simpan Perubahan';

    $('cancelScheduleEdit').hidden = false;

    document.getElementById('scheduleForm').scrollIntoView({
        behavior: 'smooth',
        block: 'start'
    });
}


// =====================================================
// VALIDASI BENTROK JADWAL DAN RUANGAN
// =====================================================

function checkScheduleConflict(formData, currentId = '') {
    const start = formData.jam_mulai;
    const end = formData.jam_selesai;

    return allSchedules.find(schedule => {
        if (String(schedule.id) === String(currentId)) {
            return false;
        }

        const sameDay =
            schedule.hari === formData.hari;

        const sameRoom =
            normalize(schedule.gedung) === normalize(formData.gedung) &&
            normalize(schedule.ruangan) === normalize(formData.ruangan);

        const oldStart =
            String(schedule.jam_mulai).substring(0, 5);

        const oldEnd =
            String(schedule.jam_selesai).substring(0, 5);

        const overlap =
            start < oldEnd && end > oldStart;

        return sameDay && sameRoom && overlap;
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

    const approvedCourse = getApprovedCourses().find(course =>
        course.kode_mk === selectedCourse.kode_mk &&
        course.tahun_akademik === selectedCourse.tahun_akademik &&
        course.semester_akademik === selectedCourse.semester_akademik
    );

    if (!approvedCourse) {
        showMessage('Mata kuliah belum disetujui.');
        return;
    }

    const start = $('scheduleStart').value;
    const end = $('scheduleEnd').value;

    if (end <= start) {
        showMessage('Jam selesai harus setelah jam mulai.');
        return;
    }

    const selectedLecturer = allLecturers.find(lecturer =>
        String(lecturer.id) === String($('scheduleLecturer').value)
    );

    const formData = {
        kode_mk: approvedCourse.kode_mk,
        nama_mk: approvedCourse.nama_mk,
        tahun_akademik: approvedCourse.tahun_akademik,
        semester_akademik: approvedCourse.semester_akademik,
        kelas: $('scheduleClass').value.trim(),
        hari: $('scheduleDay').value,
        jam_mulai: start,
        jam_selesai: end,
        gedung: $('scheduleBuilding').value.trim(),
        ruangan: $('scheduleRoom').value.trim(),
        dosen_id: selectedLecturer?.id || null,
        nama_dosen: selectedLecturer?.nama || null
    };

    if (
        !formData.kelas ||
        !formData.gedung ||
        !formData.ruangan
    ) {
        showMessage('Semua informasi wajib diisi.');
        return;
    }

    const conflict = checkScheduleConflict(
        formData,
        scheduleId
    );

    if (conflict) {
        showMessage(
            `Ruangan ${conflict.ruangan} di ${conflict.gedung} sudah digunakan pada waktu tersebut.`
        );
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
                'Kelas tersebut sudah memiliki jadwal. Gunakan fitur Edit.'
            );
        } else {
            showMessage(
                error.message || 'Gagal menyimpan jadwal.'
            );
        }

    } finally {
        button.disabled = false;

        if (button.textContent === 'Menyimpan...') {
            button.textContent = scheduleId
                ? 'Simpan Perubahan'
                : 'Simpan Jadwal';
        }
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
            tahun_akademik
        `)
        .eq('kode_mk', request.kode_mk)
        .eq('tahun_akademik', request.tahun_akademik)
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

async function updateApproval(requestId, newStatus) {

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

    if (currentStatus === 'menunggu review') {
        tahap = 'Pengajuan';
    } else if (currentStatus === 'ready for approval') {
        tahap = 'Voting';
    } else {
        showMessage(
            'Status pengajuan tidak dapat diproses.'
        );
        return;
    }

    let selectedClass = null;

    try {

        // Pilih kelas saat menyetujui hasil voting.
        if (
            newStatus === 'Disetujui' &&
            tahap === 'Voting'
        ) {
            selectedClass = await chooseScheduleClass(request);

            if (!selectedClass) {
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
        ['Voting', loadVoting]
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
        requests: 'Semua Pengajuan',
        voting: 'Voting Kelas',
        approval: 'Persetujuan Pengajuan',
        schedules: 'Jadwal Kelas'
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
            button.dataset.approvalAction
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

