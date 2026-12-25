// =============================================
// SIANTARA - DASHBOARD MAHASISWA / DOSEN / STAFF
// File: siantara.js
// =============================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// KONFIGURASI SUPABASE
const SUPABASE_URL = 'https://psevzqihbvycdovnvarw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_6pRLla-iqrhUi9cX8HHHhw_ahAgGhVh';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// KONFIGURASI APLIKASI
const MAX_SKS = 9;
const STORAGE_PREFIX = 'siantara_v2';
const ACTIVE_USER_KEY = `${STORAGE_PREFIX}_active_user`;

// STATE APLIKASI
let authUserId = null;
let authUserEmail = '';
let profile = null;
let studentAcademicProfile = null;
let studentGrades = [];
let profileDataLoaded = false;
let profileDataError = null;
let gradeDataError = null;
let courses = [];
let classSections = [];
let classSchedules = [];
let schedulesLoaded = false;
let schedulesLoadError = null;
let selectedCourse = null;
let selectedOffering = null;
let currentRole = 'student';

let myRequests = [];
let requestsLoaded = false;
let requestsLoadError = null;
let myVotingCount = 0;
let availableVotingRequests = [];
let votingRows = [];
let votingLoaded = false;
let votingLoadError = null;

let adminRequests = [];
let adminRequestsLoaded = false;
let adminRequestsError = null;
// PERIODE PENDAFTARAN MAHASISWA
let registrationPeriod = null;
let registrationPeriodLoaded = false;
let registrationPeriodError = null;

// =============================================
// HELPER
// =============================================

const $ = (id) => document.getElementById(id);

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    }[char]));
}

function getUserScope() {
    const nim = String(profile?.nim || profile?.npm || '').trim();
    if (authUserId && nim) return `${authUserId}_${nim}`;
    if (authUserId) return authUserId;
    if (nim) return `nim_${nim}`;
    return 'guest';
}

function getProfileStorageKey(userId = authUserId) {
    return `${STORAGE_PREFIX}_profile_${userId || 'guest'}`;
}

function getVoteStorageKey() {
    return `${STORAGE_PREFIX}_votes_${getUserScope()}`;
}

function readJSON(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (raw === null) return fallback;
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
}

function writeJSON(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
        console.warn(`Gagal menyimpan ${key}:`, error);
    }
}

function clearLegacyAndScopedStorage() {
    const legacyKeys = [
        'siantara_requests',
        'siantara_voted_courses',
        'siantara_profile'
    ];
    legacyKeys.forEach((k) => localStorage.removeItem(k));

    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith(`${STORAGE_PREFIX}_`)) {
            keysToRemove.push(key);
        }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
}

function resetUserState({ clearStorage = false } = {}) {
    profile = null;
    studentAcademicProfile = null;
    studentGrades = [];
    profileDataLoaded = false;
    profileDataError = null;
    gradeDataError = null;
    myRequests = [];
    requestsLoaded = false;
    requestsLoadError = null;
    myVotingCount = 0;
    adminRequests = [];
    adminRequestsLoaded = false;
    adminRequestsError = null;
    selectedCourse = null;
    authUserEmail = '';

    if (clearStorage) {
        clearLegacyAndScopedStorage();
    }
}

function getMyNIM() {
    return String(profile?.nim || profile?.npm || profile?.username || '').trim();
}

function getMyRequests() {
    return myRequests;
}

function getVotes() {
    const data = readJSON(getVoteStorageKey(), []);
    return Array.isArray(data) ? data.map(String) : [];
}

function setVotes(votes) {
    writeJSON(getVoteStorageKey(), votes.map(String));
}

function isRejectedStatus(status) {
    return ['Ditolak', 'Rejected', 'Dibatalkan'].includes(
        String(status || '').trim()
    );
}

function getTotalSKS() {
    return getMyRequests()
        .filter(req => !isRejectedStatus(req.status))
        .reduce((sum, req) => sum + Number(req.sks || 0), 0);
}

function getCurrentSemesterAkademik() {
    const month = new Date().getMonth() + 1;

    // Juli–Desember = Ganjil
    // Januari–Juni = Genap
    return month >= 7 ? 'Ganjil' : 'Genap';
}
function getCurrentTahunAkademik() {
    const selectVal = $('tahunAkademik')?.value?.trim();
    if (selectVal) return selectVal;

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    return month >= 7 ? `${year}/${year + 1}` : `${year - 1}/${year}`;
}

function toast(message) {
    const el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');

    clearTimeout(window.siantaraToastTimer);
    window.siantaraToastTimer = setTimeout(() => {
        el.classList.remove('show');
    }, 3000);
}

function formatDate(dateValue) {
    if (!dateValue) return '-';
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    });
}

function statusClass(status) {
    if (status === 'Disetujui') return 'approved';
    if (status === 'Ditolak' || status === 'Rejected') return 'rejected';
    if (status === 'Ready for Approval') return 'ready';
    return 'pending';
}

function normalizeRole(rawRole) {
    const val = String(rawRole || '').toLowerCase().trim();
    if (val === 'staff' || val === 'admin') return 'staff';
    if (val === 'dosen' || val === 'lecturer') return 'lecturer';
    return 'student';
}

// =============================================
// NAVIGASI & ROLE
// =============================================

function go(pageName) {
    const page = $(`page-${pageName}`);
    if (!page) {
        toast('Halaman tidak ditemukan.');
        return;
    }

    if (pageName === 'admin' && currentRole !== 'staff') {
        toast('Menu ini hanya untuk Staff Prodi.');
        return;
    }

    document.querySelectorAll('.page').forEach((el) => el.classList.remove('active'));
    page.classList.add('active');

    document.querySelectorAll('.nav button[data-page]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.page === pageName);
    });

    const crumb = $('breadcrumb') || $('crumb');
    if (crumb) {
        const labels = {
            dashboard: 'Dashboard',
            catalog: 'Katalog Mata Kuliah',
            requests: 'Pengajuan Saya',
            voting: 'Voting Kelas',
            admin: 'Kelola Pengajuan',
            profile: 'Profil Saya'
        };
        crumb.textContent = labels[pageName] || pageName;
    }

    if (pageName === 'dashboard') renderDashboard();
    if (pageName === 'profile') renderStudentProfile();
    if (pageName === 'catalog') renderCatalog($('courseSearch')?.value || '');
    if (pageName === 'requests') renderRequests();
    if (pageName === 'voting') renderVoting();
    if (pageName === 'admin') {
        loadAdminRequests();
        renderAdmin();
    }
}

window.go = go;

function applyRole(role) {
    currentRole = normalizeRole(role);

    document.querySelectorAll('.admin-only').forEach((el) => {
        el.style.display = currentRole === 'staff' ? '' : 'none';
    });

    const greeting = $('greeting');
    if (greeting && profile) {
        const name = profile.nama || profile.nama_lengkap || 'Pengguna';
        if (currentRole === 'staff') {
            greeting.textContent = `Mode Staff Prodi aktif, ${name}.`;
        } else if (currentRole === 'lecturer') {
            greeting.textContent = `Mode Dosen aktif, ${name}.`;
        } else {
            greeting.textContent = `Selamat datang kembali, ${name}.`;
        }
    }

    if ($('roleSelect')) {
        $('roleSelect').value = currentRole;
    }

    if ($('page-admin')?.classList.contains('active') && currentRole !== 'staff') {
        go('dashboard');
    }

    renderAll();
}

// =============================================
// PROFIL & AUTH SYNC
// =============================================

// =============================================
// PROFIL AKADEMIK & RIWAYAT NILAI
// =============================================


async function loadStudentProfile() {
    const nim = getMyNIM();

    studentAcademicProfile = null;
    studentGrades = [];
    profileDataLoaded = false;
    profileDataError = null;
    gradeDataError = null;

    renderStudentProfile();

    if (!nim) {
        profileDataLoaded = true;
        profileDataError = 'NIM akun belum tersedia.';
        renderStudentProfile();
        return;
    }

    try {
        const { data: student, error } = await supabase
            .from('mahasiswa')
            .select('nim,nama,program_studi,semester,ipk,kelas')
            .eq('nim', nim)
            .maybeSingle();

        if (error) throw error;

        // Data profil tetap ditampilkan meskipun data akademik belum tersedia.
        studentAcademicProfile = student || {};

        if (!student) {
            profileDataError = `Data mahasiswa dengan NIM ${nim} tidak ditemukan.`;
        }
    } catch (error) {
        console.error('Gagal memuat identitas akademik:', error);
        studentAcademicProfile = {};
        profileDataError = error.message || 'Data akademik belum dapat dimuat.';
    }

    profileDataLoaded = true;

    try {
        const { data: grades, error } = await supabase
            .from('nilai_mahasiswa')
            .select('kode_mk,nilai_huruf,nilai_angka')
            .eq('nim', nim)
            .order('kode_mk', { ascending: true });

        if (error) throw error;

        const gradeRows = Array.isArray(grades) ? grades : [];
        const courseCodes = [
            ...new Set(
                gradeRows
                    .map(row => String(row.kode_mk || '').trim())
                    .filter(Boolean)
            )
        ];

        let courseMap = {};

        if (courseCodes.length) {
            const { data: courseData, error: courseError } = await supabase
                .from('mata_kuliah')
                .select('kode_mk,nama_mk')
                .in('kode_mk', courseCodes);

            if (courseError) throw courseError;

            courseMap = Object.fromEntries(
                (courseData || []).map(course => [
                    String(course.kode_mk).trim(),
                    course.nama_mk
                ])
            );
        }

        studentGrades = gradeRows.map(row => ({
            ...row,
            nama_mk:
                courseMap[String(row.kode_mk || '').trim()] ||
                'Mata kuliah tidak ditemukan'
        }));

    } catch (error) {
        console.error('Gagal memuat riwayat nilai:', error);
        gradeDataError = error.message || 'Gagal memuat riwayat nilai.';
        studentGrades = [];
    }

    renderStudentProfile();
}

function getProfileValue(value) {
    if (value === null || value === undefined || String(value).trim() === '') {
        return 'Belum tersedia';
    }

    return String(value);
}

function renderStudentProfile() {
    const loading = $('profileLoading');
    const identityGrid = $('profileIdentityGrid');
    const gradeLoading = $('profileGradeLoading');
    const gradeError = $('profileGradeError');
    const gradeEmpty = $('profileGradeEmpty');
    const gradeTableWrap = $('profileGradeTableWrap');
    const gradeBody = $('profileGradeBody');

    if (!profileDataLoaded) {
        if (loading) {
            loading.textContent = 'Memuat data identitas...';
            loading.classList.remove('hidden');
        }

        identityGrid?.classList.add('hidden');
        gradeLoading?.classList.remove('hidden');
        gradeError?.classList.add('hidden');
        gradeEmpty?.classList.add('hidden');
        gradeTableWrap?.classList.add('hidden');
        return;
    }

    const student = studentAcademicProfile || {};
    const name =
        student.nama ||
        profile?.nama ||
        profile?.nama_lengkap ||
        'Pengguna';

    const nim = student.nim || getMyNIM();
    const role = profile?.role || currentRole;
    const roleLabel = role
        ? String(role).charAt(0).toUpperCase() + String(role).slice(1)
        : 'Belum tersedia';

    const semester = student.semester ?? profile?.semester;
    const ipk = student.ipk ?? profile?.ipk;

    const semesterIPK = [
        semester !== null && semester !== undefined
            ? `Semester ${semester}`
            : 'Semester belum tersedia',
        ipk !== null && ipk !== undefined && ipk !== ''
            ? `IPK ${Number(ipk).toFixed(2)}`
            : 'IPK belum tersedia'
    ].join(' • ');

    const fields = {
        profileFullName: name,
        profileIdentityNim: `NIM: ${getProfileValue(nim)}`,
        profileNim: getProfileValue(nim),
        profileName: getProfileValue(name),

        profileStudyProgram: getProfileValue(
            student.program_studi
        ),

        profileSemester: getProfileValue(semester),

        profileIPK:
            ipk !== null && ipk !== undefined && ipk !== ''
                ? Number(ipk).toFixed(2)
                : 'Belum tersedia',

        profileClass: getProfileValue(student.kelas),

        profileAcademicAdvisor: getProfileValue(
            profile?.dosen_pembimbing_akademik
        ),

        profileInstitutionEmail: getProfileValue(
            authUserEmail || profile?.email
        ),

        profileAccountRole: roleLabel,

        profileLargeAvatar:
            name.trim().charAt(0).toUpperCase() || 'M'
    };

    Object.entries(fields).forEach(([id, value]) => {
        const element = $(id);
        if (element) element.textContent = value;
    });

    // Foto profil di halaman Profil Saya.
    updateProfilePhotoUI(profile?.foto_profil_url || '');

    if (loading) {
        loading.textContent = profileDataError || '';
        loading.classList.toggle('hidden', !profileDataError);
    }

    identityGrid?.classList.remove('hidden');

    gradeLoading?.classList.add('hidden');

    if (gradeError) {
        gradeError.textContent = gradeDataError || '';
        gradeError.classList.toggle('hidden', !gradeDataError);
    }

    if ($('profileGradeCount')) {
        $('profileGradeCount').textContent =
            `${studentGrades.length} mata kuliah`;
    }

    if (gradeDataError) {
        gradeEmpty?.classList.add('hidden');
        gradeTableWrap?.classList.add('hidden');
        return;
    }

    if (!studentGrades.length) {
        gradeEmpty?.classList.remove('hidden');
        gradeTableWrap?.classList.add('hidden');
        return;
    }

    gradeEmpty?.classList.add('hidden');
    gradeTableWrap?.classList.remove('hidden');

    if (gradeBody) {
        gradeBody.innerHTML = studentGrades.map((grade, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>${escapeHTML(grade.kode_mk || '-')}</td>
                <td>${escapeHTML(grade.nama_mk || '-')}</td>
                <td>
                    <span class="profile-grade-badge">
                        ${escapeHTML(grade.nilai_huruf || '-')}
                    </span>
                </td>
                <td>${escapeHTML(grade.nilai_angka ?? '-')}</td>
            </tr>
        `).join('');
    }
}



function setAvatarElement(element, name, photoUrl) {
    if (!element) return;

    if (photoUrl) {
        const img = document.createElement('img');
        img.src = photoUrl;
        img.alt = 'Foto profil';
        img.onerror = () => {
            element.textContent = getInitials(name);
        };

        element.replaceChildren(img);
        return;
    }

    element.textContent = getInitials(name);
}

function getInitials(name) {
    return String(name || 'Pengguna')
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(word => word[0] || '')
        .join('')
        .toUpperCase() || 'M';
}

function updateProfilePhotoUI(photoUrl) {
    const photo = document.getElementById('profilePhoto');
    const initial = document.getElementById('profileLargeAvatar');

    if (!photo || !initial) return;

    if (photoUrl) {
        photo.src = photoUrl;
        photo.hidden = false;
        initial.hidden = true;
    } else {
        photo.removeAttribute('src');
        photo.hidden = true;
        initial.hidden = false;
    }
}


async function uploadProfilePhoto(file) {
    const message = $('profilePhotoMessage');

    const showMessage = (text, type = '') => {
        if (!message) return;
        message.textContent = text;
        message.className = type;
    };

    if (!file) return;

    const allowedTypes = [
        'image/jpeg',
        'image/png',
        'image/webp'
    ];

    if (!allowedTypes.includes(file.type)) {
        showMessage('Format foto harus JPG, PNG, atau WebP.', 'error');
        return;
    }

    if (file.size > 2 * 1024 * 1024) {
        showMessage('Ukuran foto maksimal 2 MB.', 'error');
        return;
    }

    const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

    const userId = sessionData?.session?.user?.id;

    if (sessionError || !userId || userId !== authUserId) {
        showMessage('Sesi login tidak valid. Silakan login kembali.', 'error');
        return;
    }

    const extensionMap = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp'
    };

    const extension = extensionMap[file.type];
    const filePath = `${userId}/avatar-${Date.now()}.${extension}`;
    const input = $('profilePhotoInput');

    try {
        if (input) input.disabled = true;

        showMessage('Mengunggah foto...', '');

        const { error: uploadError } = await supabase
            .storage
            .from('profile-photos')
            .upload(filePath, file, {
                cacheControl: '3600',
                upsert: false,
                contentType: file.type
            });

        if (uploadError) throw uploadError;

        const { data: publicData } = supabase
            .storage
            .from('profile-photos')
            .getPublicUrl(filePath);

        const photoUrl = publicData?.publicUrl;

        if (!photoUrl) {
            throw new Error('URL foto tidak berhasil dibuat.');
        }

        // Simpan hanya kolom foto milik akun yang sedang login.
        const { data: updatedProfile, error: updateError } = await supabase
            .from('profil_pengguna')
            .update({ foto_profil_url: photoUrl })
            .eq('id', userId)
            .select('foto_profil_url')
            .maybeSingle();

        if (updateError) throw updateError;

        if (!updatedProfile) {
            throw new Error('Profil tidak ditemukan atau izin update ditolak.');
        }

        profile = {
            ...profile,
            foto_profil_url: updatedProfile.foto_profil_url
        };

        writeJSON(getProfileStorageKey(userId), profile);

        applyProfileUI(profile);
        renderStudentProfile();

        showMessage('Foto profil berhasil diperbarui.', 'success');
        toast('Foto profil berhasil diperbarui.');

    } catch (error) {
        console.error('Gagal mengunggah foto profil:', error);

        showMessage(
            error.message || 'Gagal mengunggah foto profil.',
            'error'
        );
    } finally {
        if (input) {
            input.disabled = false;
            input.value = '';
        }
    }
}


function applyProfileUI(prof) {
    const name =
        prof?.nama ||
        prof?.nama_lengkap ||
        prof?.full_name ||
        'Pengguna';

    const nim = String(
        prof?.nim ||
        prof?.npm ||
        prof?.username ||
        ''
    ).trim();

    if ($('sidebarName')) {
        $('sidebarName').textContent = name;
    }

    if ($('studentNim')) {
        $('studentNim').value = nim;
    }

    updateProfilePhotoUI(prof?.foto_profil_url || '');
}


async function setActiveProfile(newProfile, userId = null) {
    if (!newProfile || typeof newProfile !== 'object') return;

    const incomingUserId = userId || newProfile.id || newProfile.user_id || authUserId;
    if (authUserId && incomingUserId && authUserId !== incomingUserId) {
        resetUserState({ clearStorage: false });
    }

    authUserId = incomingUserId || authUserId;
    profile = newProfile;

    if (authUserId) {
        localStorage.setItem(ACTIVE_USER_KEY, authUserId);
        writeJSON(getProfileStorageKey(authUserId), profile);
    }

    applyProfileUI(profile);
    applyRole(profile.role || currentRole);

    if (currentRole === 'student') {
        await loadStudentProfile();
    } else {
        profileDataLoaded = true;
        studentAcademicProfile = {};
        renderStudentProfile();
    }

    await loadMyRequests();

    if (currentRole === 'student') {
        await loadRegistrationPeriod();
    }

    if (currentRole === 'staff') {
        await loadAdminRequests();
    }
}

async function syncAuthSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
        console.warn('Gagal cek sesi Auth:', error);
        return;
    }

    const sessionUser = data.session?.user || null;
    if (!sessionUser) {
        resetUserState({ clearStorage: true });
        authUserId = null;
        renderAll();
        return;
    }

    if (authUserId && authUserId !== sessionUser.id) {
        resetUserState({ clearStorage: false });
    }
    authUserId = sessionUser.id;
    authUserEmail = sessionUser.email || '';

    const cached = readJSON(getProfileStorageKey(authUserId), null);
    if (cached) {
        profile = cached;
        applyProfileUI(profile);
    }

    const { data: profData, error: profError } = await supabase
        .from('profil_pengguna')
        .select('*')
        .eq('id', authUserId)
        .maybeSingle();

    if (!profError && profData) {
        await setActiveProfile(profData, authUserId);
    } else {
        await loadMyRequests();
    }
}

// =============================================
// DATA SUPABASE: MATA KULIAH, KELAS & PENGAJUAN
// =============================================

async function loadCourses() {
    const body = $('catalogBody');
    if (body) {
        body.innerHTML = `
            <tr><td colspan="6" class="empty">Memuat mata kuliah...</td></tr>
        `;
    }

    try {
        const { data, error } = await supabase
            .from('mata_kuliah')
            .select('kode_mk,nama_mk,sks,semester,program_studi')
            .eq('program_studi', 'Teknik Informatika')
            .order('semester', { ascending: true });

        if (error) throw error;
        courses = Array.isArray(data) ? data : [];
        renderAll();
    } catch (error) {
        console.error('Gagal memuat mata kuliah:', error);
        courses = [];
        if (body) {
            body.innerHTML = `
                <tr><td colspan="6" class="empty">Gagal memuat data mata kuliah.</td></tr>
            `;
        }
        renderDashboardCourses();
        renderVoting();
        toast('Data mata kuliah gagal dimuat dari Supabase.');
    }
}

async function loadClassSections() {
    try {
        const { data, error } = await supabase
            .from('kelas_kuliah')
            .select('kode_mk, nama_dosen, kelas, sifat, kuota, semester')
            .order('semester', { ascending: true });

        if (error) throw error;
        classSections = Array.isArray(data) ? data : [];
    } catch (error) {
        console.warn('Gagal memuat kelas_kuliah:', error);
        classSections = [];
    }
    renderCatalog($('courseSearch')?.value || '');
    renderVoting();
}

async function loadSchedules() {
    schedulesLoaded = false;
    schedulesLoadError = null;
    classSchedules = [];

    try {
        const { data, error } = await supabase
            .from('jadwal_kelas')
            .select(`
                id,
                kode_mk,
                nama_mk,
                tahun_akademik,
                semester_akademik,
                kelas,
                hari,
                jam_mulai,
                jam_selesai,
                gedung,
                ruangan,
                nama_dosen
            `)
            .eq('tahun_akademik', getCurrentTahunAkademik())
            .eq('semester_akademik', 'Semester Antara');

        if (error) throw error;

        const urutanHari = {
            Senin: 1,
            Selasa: 2,
            Rabu: 3,
            Kamis: 4,
            Jumat: 5,
            Sabtu: 6,
            Minggu: 7
        };

        classSchedules = (data || []).sort((a, b) => {
            const hariA = urutanHari[a.hari] || 99;
            const hariB = urutanHari[b.hari] || 99;

            if (hariA !== hariB) return hariA - hariB;

            return String(a.jam_mulai || '')
                .localeCompare(String(b.jam_mulai || ''));
        });

        schedulesLoaded = true;

    } catch (error) {
        schedulesLoadError = error.message || 'Gagal memuat jadwal.';
        console.error('Gagal memuat jadwal:', error);
    }

    renderCatalog($('courseSearch')?.value || '');
}

function formatScheduleTime(time) {
    if (!time) return '-';

    return String(time).slice(0, 5);
}

function normalizeClassName(value) {
    return String(value || '')
        .toUpperCase()
        .replace(/[\s-]/g, '');
}

function getOfferingSection(schedule) {
    const sameCourse = classSections.filter(section =>
        String(section.kode_mk).trim() === String(schedule.kode_mk).trim()
    );

    const exactClass = sameCourse.find(section =>
        normalizeClassName(section.kelas) ===
        normalizeClassName(schedule.kelas)
    );

    return exactClass || sameCourse[0] || null;
}

function getOfferingType(value) {
    const type = String(value || '').trim().toLowerCase();

    if (type === 'w' || type.includes('wajib')) return 'W';
    if (type === 'p' || type.includes('pilihan')) return 'P';

    return value || '-';
}

// =============================================
// DATA SUPABASE: JADWAL KELAS SEMESTER ANTARA
// =============================================

function getDosenByCourse(courseCode) {
    const code = String(courseCode || '').trim();
    const matches = classSections.filter((row) => String(row.kode_mk) === code);

    const seen = new Set();
    return matches.filter((row) => {
        const key = String(row.nama_dosen || '').trim();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

function getCourseSectionSummary(courseCode) {
    const code = String(courseCode || '').trim();
    const matches = classSections.filter((row) => String(row.kode_mk) === code);
    if (!matches.length) {
        return { dosenText: '-', kuotaText: '-' };
    }

    const dosenList = Array.from(
        new Set(matches.map((r) => String(r.nama_dosen || '').trim()).filter(Boolean))
    );
    const kuotaList = matches
        .map((r) => Number(r.kuota))
        .filter((n) => Number.isFinite(n) && n > 0);

    const dosenText = dosenList.length ? dosenList.join(', ') : '-';
    const kuotaText = kuotaList.length
        ? (Math.min(...kuotaList) === Math.max(...kuotaList)
            ? `${Math.min(...kuotaList)}`
            : `${Math.min(...kuotaList)}–${Math.max(...kuotaList)}`)
        : '-';

    return { dosenText, kuotaText };
}

function populateDosenSelect(courseCode) {
    const select = $('dosenSelect');
    if (!select) return;

    const options = getDosenByCourse(courseCode);
    select.innerHTML = `<option value="">Pilih dosen pengampu...</option>`;

    options.forEach((row) => {
        const namaDosen = String(row.nama_dosen || '').trim();
        const kelasLabel = row.kelas ? ` (${row.kelas})` : '';
        const opt = document.createElement('option');
        opt.value = namaDosen;
        opt.textContent = `${namaDosen}${kelasLabel}`;
        select.appendChild(opt);
    });
}

async function loadMyRequests() {
    myRequests = [];
    requestsLoaded = false;
    requestsLoadError = null;

    const nim = String(getMyNIM() || '').trim();

    if (!nim) {
        requestsLoaded = true;
        console.warn('NIM mahasiswa belum tersedia.');

        renderDashboard();
        renderRequests();
        renderApprovedCourses();
        return;
    }

    try {
        const { data, error } = await supabase
            .from('pengajuan')
            .select('*')
            .eq('nim', nim)
            .order('updated_at', { ascending: false });

        if (error) {
            throw error;
        }

        // Simpan data asli dari Supabase.
        // Tambahkan alias agar kompatibel dengan tampilan lama.
        myRequests = (Array.isArray(data) ? data : []).map(item => ({
            ...item,
            nama: item.nama_mahasiswa || item.nama || '',
            jenis: item.jenis_pengajuan || item.jenis || '',
            tanggal: item.tanggal_pengajuan || item.updated_at || null
        }));

        requestsLoaded = true;
        requestsLoadError = null;

        console.log(
            'Pengajuan berhasil dimuat:',
            myRequests.length,
            'data'
        );

    } catch (error) {
        requestsLoadError =
            error?.message || 'Gagal mengambil data pengajuan.';

        requestsLoaded = true;

        console.error('Gagal memuat pengajuan mahasiswa:', {
            message: error?.message,
            code: error?.code,
            details: error?.details,
            hint: error?.hint
        });
    }

    // Muat jumlah voting langsung dari Supabase.
    await loadMyVotingCount();

    // Render setelah data selesai dimuat.
    renderDashboard();
    renderRequests();
    renderApprovedCourses();
}

async function loadMyVotingCount() {
    const nim = getMyNIM();

    availableVotingRequests = [];
    votingRows = [];
    myVotingCount = 0;
    votingLoaded = false;
    votingLoadError = null;

    if (!nim) {
        votingLoaded = true;
        return;
    }

    try {
        // 1. Ambil jumlah seluruh vote milik mahasiswa sendiri.
        const { count, error: countError } = await supabase
            .from('voting')
            .select('id', {
                count: 'exact',
                head: true
            })
            .eq('nim', nim);

        if (countError) throw countError;

        myVotingCount = Number(count || 0);

        // 2. Ambil daftar pengajuan yang sedang membuka voting.
        // Fungsi RPC ini sudah tersedia di Supabase.
        const { data: requests, error: requestError } = await supabase
            .rpc('daftar_pengajuan_voting');

        if (requestError) throw requestError;

        availableVotingRequests = Array.isArray(requests)
            ? requests
            : [];

        // 3. Ambil hanya suara milik mahasiswa yang sedang login.
        const requestIds = availableVotingRequests
            .map(item => item.id)
            .filter(Boolean);

        if (requestIds.length > 0) {
            const { data: votes, error: voteError } = await supabase
                .from('voting')
                .select('id, pengajuan_id, nim')
                .eq('nim', nim)
                .in('pengajuan_id', requestIds);

            if (voteError) throw voteError;

            votingRows = Array.isArray(votes) ? votes : [];
        }

        votingLoaded = true;
        votingLoadError = null;

    } catch (error) {
        console.error('Gagal memuat data voting:', error);

        votingLoaded = true;
        votingLoadError =
            error.message || 'Gagal mengambil data voting dari Supabase.';
    }

    renderVoting();
    renderStatistics();
}

async function loadAdminRequests() {
    if (currentRole !== 'staff') return;

    const body = $('adminBody');
    adminRequestsLoaded = false;
    adminRequestsError = null;

    if (body) {
        body.innerHTML = `
            <tr><td colspan="5" class="empty">Memuat pengajuan dari Supabase...</td></tr>
        `;
    }

    try {
        const { data, error } = await supabase
            .from('pengajuan')
            .select('*')
            .order('updated_at', { ascending: false });

        if (error) throw error;

        adminRequests = Array.isArray(data) ? data : [];
        adminRequestsLoaded = true;
        renderAdmin();
    } catch (error) {
        adminRequestsError = error.message || 'Gagal memuat pengajuan.';
        console.error('Gagal memuat pengajuan admin:', error);
        adminRequests = [];
        adminRequestsLoaded = true;
        renderAdmin();
    }
}

function renderDashboardCourses() {
    const container = $('dashboardCourses');
    if (!container) return;

    if (!courses.length) {
        container.innerHTML = `
            <div class="empty">
                Belum ada mata kuliah tersedia.
            </div>
        `;
        return;
    }

    const topCourses = courses.slice(0, 5);

    container.innerHTML = topCourses.map(course => `
        <div class="course">
            <div>
                <strong>${escapeHTML(course.kode_mk)}</strong>

                <p>${escapeHTML(course.nama_mk)}</p>

                <small>
                    Semester ${escapeHTML(course.semester ?? '-')}
                    &bull;
                    ${escapeHTML(course.sks ?? 0)} SKS
                </small>
            </div>

            <div class="course-right">
                <button
                    class="btn btn-primary btn-sm"
                    type="button"
                    data-request-course="${escapeHTML(course.kode_mk)}">
                    Ajukan
                </button>
            </div>
        </div>
    `).join('');
}

// =====================================================
// PERIODE PENDAFTARAN SEMESTER ANTARA - MAHASISWA
// =====================================================

function getEffectiveRegistrationStatus(period) {
    if (!period) return 'Belum Dijadwalkan';

    const start = Date.parse(period.dibuka_at);
    const end = Date.parse(period.ditutup_at);
    const now = Date.now();

    if (!Number.isFinite(start) || !Number.isFinite(end)) {
        return period.status || 'Tidak Diketahui';
    }

    if (now < start) return 'Terjadwal';
    if (now >= end) return 'Ditutup';

    return 'Dibuka';
}


function renderRegistrationPeriod() {
    const containers = [
        $('registrationPeriodStatusDashboard'),
        $('registrationPeriodStatusRequests')
    ].filter(Boolean);

    if (!containers.length) return;

    let html = '';

    if (registrationPeriodError) {
        html = `
            <div class="empty">
                Informasi periode belum dapat dimuat.
                Silakan muat ulang halaman.
            </div>
        `;
    } else if (!registrationPeriodLoaded) {
        html = `
            <div class="empty">
                Memuat informasi periode pendaftaran...
            </div>
        `;
    } else if (!registrationPeriod) {
        html = `
            <div class="panel-head">
                <div>
                    <h3>Periode Pengajuan Semester Antara</h3>
                    <p class="muted">
                        Informasi pembukaan dan penutupan pengajuan.
                    </p>
                </div>
                <span class="status pending">
                    Belum Dijadwalkan
                </span>
            </div>

            <p class="muted">
                Belum ada periode pendaftaran yang sedang aktif
                atau terjadwal. Silakan periksa kembali halaman ini.
            </p>
        `;
    } else {
        const status = getEffectiveRegistrationStatus(
            registrationPeriod
        );

        const statusClass =
            status === 'Dibuka'
                ? 'approved'
                : status === 'Terjadwal'
                    ? 'ready'
                    : 'rejected';

        let description = '';

        if (status === 'Dibuka') {
            description =
                'Pendaftaran sedang dibuka. Anda dapat mengajukan mata kuliah selama periode berlangsung.';
        } else if (status === 'Terjadwal') {
            description =
                'Pendaftaran belum dibuka. Silakan mengajukan mata kuliah mulai tanggal yang telah ditentukan.';
        } else {
            description =
                'Periode pendaftaran telah berakhir. Pengajuan baru tidak dapat dikirim.';
        }

        html = `
            <div class="panel-head">
                <div>
                    <h3>
                        ${escapeHTML(
                            registrationPeriod.nama_periode ||
                            'Periode Pengajuan Semester Antara'
                        )}
                    </h3>
                    <p class="muted">
                        Informasi jadwal pengajuan Semester Antara.
                    </p>
                </div>

                <span class="status ${statusClass}">
                    ${escapeHTML(status)}
                </span>
            </div>

            <div style="
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
                gap: 12px;
                margin-top: 16px;
            ">
                <div class="notice">
                    <small>Tanggal Pembukaan</small>
                    <h3>
                        ${formatDate(registrationPeriod.tanggal_buka)}
                    </h3>
                </div>

                <div class="notice">
                    <small>Tanggal Penutupan</small>
                    <h3>
                        ${formatDate(registrationPeriod.tanggal_tutup)}
                    </h3>
                </div>
            </div>

            <p class="muted" style="margin-top: 16px;">
                ${description}
            </p>
        `;
    }

    containers.forEach(container => {
        container.innerHTML = html;
    });
}


async function loadRegistrationPeriod() {
    registrationPeriodError = null;

    try {
        const { data, error } = await supabase
            .from('periode_pendaftaran_semester_antara')
            .select(`
                id,
                nama_periode,
                tanggal_buka,
                tanggal_tutup,
                dibuka_at,
                ditutup_at,
                status
            `)
            .order('dibuka_at', {
                ascending: false
            })
            .limit(1);

        if (error) throw error;

        registrationPeriod = data?.[0] || null;

    } catch (error) {
        console.error(
            'Gagal memuat periode pendaftaran:',
            error
        );

        registrationPeriod = null;
        registrationPeriodError = error;

    } finally {
        registrationPeriodLoaded = true;
        renderRegistrationPeriod();
    }
}

// =============================================
// MODAL & SUBMIT PENGAJUAN
// =============================================

function openRequest(
    courseCode,
    className = '',
    lecturerName = '',
    scheduleId = ''
) {
    const course = courses.find(
        item => String(item.kode_mk) === String(courseCode)
    );

    if (!course) {
        toast('Mata kuliah tidak ditemukan.');
        return;
    }

    selectedCourse = course;

    // Cari kelas yang dipilih.
    const matchingSections = classSections.filter(section =>
        String(section.kode_mk).trim() ===
        String(course.kode_mk).trim()
    );

    const selectedSection = matchingSections.find(section =>
        normalizeClassName(section.kelas) ===
        normalizeClassName(className)
    ) || matchingSections[0] || null;

    const requestedClass =
        className && className !== '-'
            ? className
            : '';

    const resolvedClass =
        requestedClass ||
        selectedSection?.kelas ||
        '';

    const requestedLecturer =
        lecturerName && lecturerName !== '-'
            ? lecturerName
            : '';

    const resolvedLecturer =
        requestedLecturer ||
        selectedSection?.nama_dosen ||
        '';
    // Cari jadwal kelas yang sesuai.
    const schedule = classSchedules.find(item =>
        String(item.id) === String(scheduleId)
    ) || classSchedules.find(item =>
        String(item.kode_mk).trim() ===
        String(course.kode_mk).trim() &&
        normalizeClassName(item.kelas) ===
        normalizeClassName(resolvedClass)
    ) || null;

    selectedOffering = {
        ...(schedule || {}),
        kelas: resolvedClass,
        nama_dosen: resolvedLecturer
    };

    if ($('courseId')) {
        $('courseId').value = course.kode_mk;
    }

    if ($('studentNim')) {
        $('studentNim').value = getMyNIM();
    }

    populateDosenSelect(course.kode_mk);

    const dosenSelect = $('dosenSelect');

    if (dosenSelect && resolvedLecturer) {
        const option = Array.from(dosenSelect.options).find(
            item => item.value.trim() === resolvedLecturer.trim()
        );

        if (option) {
            dosenSelect.value = option.value;
        }
    }

    if ($('selectedCourse')) {
        $('selectedCourse').innerHTML = `
            <strong>${escapeHTML(course.kode_mk)}</strong>
            — ${escapeHTML(course.nama_mk)}
            <br>
            <small>
                Kelas: ${escapeHTML(resolvedClass || '-')}
                &bull;
                Dosen: ${escapeHTML(resolvedLecturer || '-')}
                <br>
                ${schedule
                    ? `${escapeHTML(schedule.hari || '-')},
                       ${escapeHTML(formatScheduleTime(schedule.jam_mulai))}
                       -
                       ${escapeHTML(formatScheduleTime(schedule.jam_selesai))}`
                    : 'Jadwal belum tersedia'}
                <br>
                Semester ${escapeHTML(course.semester ?? '-')}
                &bull;
                ${escapeHTML(course.sks ?? 0)} SKS
            </small>
        `;
    }

    $('requestModal')?.classList.add('show', 'active');
}

window.openRequest = openRequest;

window.openRequest = openRequest;

function closeRequestModal() {
    $('requestModal')?.classList.remove('show', 'active');
    selectedCourse = null;
    selectedOffering = null;
    $('requestForm')?.reset();
    if ($('courseId')) $('courseId').value = '';
    if ($('dosenSelect')) {
        $('dosenSelect').innerHTML = `<option value="">Pilih dosen pengampu...</option>`;
    }
    if ($('selectedCourse')) $('selectedCourse').textContent = 'Belum dipilih';
}

async function submitRequest(event) {
    event.preventDefault();

    const submitButton = $('requestForm')?.querySelector(
        'button[type="submit"]'
    );

    if (submitButton?.disabled) return;

    try {
        const { data: sessionData, error: sessionError } =
            await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        if (!sessionData?.session) {
            toast('Sesi login tidak ditemukan. Silakan login kembali.');
            return;
        }

        const nim = getMyNIM();

        if (!nim) {
            toast('Profil mahasiswa belum berhasil dimuat.');
            return;
        }

        if (!selectedCourse) {
            toast('Pilih mata kuliah terlebih dahulu.');
            return;
        }

        // VALIDASI PERIODE PENDAFTARAN
        await loadRegistrationPeriod();

        if (registrationPeriodError) {
            toast(
                'Jadwal pendaftaran tidak dapat diperiksa. Pengajuan belum dapat dikirim.'
            );
            return;
        }

        const periodStatus = getEffectiveRegistrationStatus(
            registrationPeriod
        );

        if (periodStatus !== 'Dibuka') {
            if (periodStatus === 'Terjadwal') {
                toast(
                    `Pendaftaran belum dibuka. Mulai ${formatDate(registrationPeriod.tanggal_buka)}.`
                );
            } else {
                toast(
                    'Tidak ada periode pendaftaran yang sedang dibuka. Periksa informasi periode pada Dashboard.'
                );
            }

            return;
        }

        if (!requestsLoaded) {
            await loadMyRequests();
        }

        if (requestsLoadError) {
            toast('Data pengajuan gagal dimuat. Coba kembali.');
            return;
        }

        const selectedType = String(
            $('requestType')?.value || ''
        ).trim();

        const reason = String(
            $('reason')?.value || ''
        ).trim();

        if (!selectedType || !reason) {
            toast('Jenis dan alasan pengajuan wajib diisi.');
            return;
        }

        // Samakan pilihan pada HTML dengan nilai database.
        const typeMap = {
            'Mengulang': 'Mengulang',
            'Mengulang Mata Kuliah': 'Mengulang',
            'Semester Atas': 'Semester Atas',
            'Mengambil Semester Atas': 'Semester Atas'
        };

        const normalizedType = typeMap[selectedType];

        if (!normalizedType) {
            toast('Jenis pengajuan tidak valid.');
            return;
        }

        if (submitButton) submitButton.disabled = true;

        // Ambil data akademik terbaru.
        const { data: mahasiswaData, error: mahasiswaError } =
            await supabase
                .from('mahasiswa')
                .select('nim, nama, semester, ipk')
                .eq('nim', nim)
                .maybeSingle();

        if (mahasiswaError) throw mahasiswaError;

        if (!mahasiswaData) {
            toast('Data mahasiswa tidak ditemukan.');
            return;
        }

        const semesterMahasiswa = Number(mahasiswaData.semester);
        const semesterMataKuliah = Number(selectedCourse.semester);
        const sks = Number(selectedCourse.sks || 0);

        if (!Number.isFinite(semesterMahasiswa) || semesterMahasiswa < 1) {
            toast('Semester mahasiswa belum valid.');
            return;
        }

        if (!Number.isFinite(sks) || sks <= 0) {
            toast('SKS mata kuliah tidak valid.');
            return;
        }

        // Validasi Semester Atas.
        if (normalizedType === 'Semester Atas') {
            if (semesterMahasiswa < 3) {
                toast(
                    'Pengajuan Semester Atas hanya tersedia untuk mahasiswa semester 3 ke atas.'
                );
                return;
            }

            if (semesterMataKuliah <= semesterMahasiswa) {
                toast(
                    'Mata kuliah Semester Atas harus berasal dari semester yang lebih tinggi.'
                );
                return;
            }
        }

        // Validasi Mengulang.
        if (normalizedType === 'Mengulang') {
            if (semesterMataKuliah >= semesterMahasiswa) {
                toast(
                    'Mata kuliah yang diulang harus berasal dari semester sebelumnya.'
                );
                return;
            }

            // Ambil nilai terbaru agar tidak gagal ketika ada
            // lebih dari satu riwayat nilai untuk mata kuliah ini.
            const { data: gradeData, error: gradeError } =
                await supabase
                    .from('nilai_mahasiswa')
                    .select('nilai_huruf, created_at')
                    .eq('nim', nim)
                    .eq('kode_mk', selectedCourse.kode_mk)
                    .order('created_at', { ascending: false })
                    .limit(1)
                    .maybeSingle();

            if (gradeError) throw gradeError;

            const nilai = String(
                gradeData?.nilai_huruf || ''
            ).trim().toUpperCase();

            if (!['C', 'D', 'E'].includes(nilai)) {
                toast(
                    'Mata kuliah hanya dapat diajukan untuk mengulang jika nilai terakhir C, D, atau E.'
                );
                return;
            }
        }

        // Validasi batas SKS.
        if (getTotalSKS() + sks > MAX_SKS) {
            toast(`Pengajuan melebihi batas ${MAX_SKS} SKS.`);
            return;
        }

        // Cegah pengajuan mata kuliah yang sama dua kali.
        const duplicate = getMyRequests().some(req =>
            String(req.kode_mk) === String(selectedCourse.kode_mk) &&
            !isRejectedStatus(req.status)
        );

        if (duplicate) {
            toast('Mata kuliah ini sudah pernah diajukan.');
            return;
        }

        const schedule = selectedOffering || {};

        const selectedDosen =
            String($('dosenSelect')?.value || '').trim() ||
            String(schedule.nama_dosen || '').trim() ||
            null;

        const selectedClass =
            String(schedule.kelas || '').trim() || null;

        // Kelas yang sudah tersedia menggunakan jalur Kelas Tersedia.
        // Jika tidak ada kelas, pengajuan mengulang memerlukan pembentukan kelas baru.
        const jalurPelaksanaan = selectedClass
            ? 'Kelas Tersedia'
            : (
                normalizedType === 'Mengulang'
                    ? 'Pembentukan Kelas Baru'
                    : null
            );

        const payload = {
            nim: nim,

            nama_mahasiswa:
                mahasiswaData.nama ||
                profile?.nama ||
                profile?.nama_lengkap ||
                'Mahasiswa',

            semester_mahasiswa: semesterMahasiswa,
            ipk_saat_pengajuan: mahasiswaData.ipk ?? null,

            kode_mk: selectedCourse.kode_mk,
            nama_mk: selectedCourse.nama_mk,

            jenis_pengajuan: normalizedType,
            alasan: reason,
            sks: sks,

            tahun_akademik: getCurrentTahunAkademik(),
            semester_akademik: getCurrentSemesterAkademik(),

            jalur_pelaksanaan: jalurPelaksanaan,

            kelas: selectedClass,
            nama_dosen: selectedDosen,

            hari: schedule.hari || null,
            jam_mulai: schedule.jam_mulai || null,
            jam_selesai: schedule.jam_selesai || null,
            gedung: schedule.gedung || null,
            ruangan: schedule.ruangan || null,

            status: 'Menunggu Review'
        };

        const { error: insertError } = await supabase
            .from('pengajuan')
            .insert(payload);

        if (insertError) throw insertError;

        await loadMyRequests();

        closeRequestModal();

        toast('Pengajuan berhasil dikirim.');

    } catch (error) {
        console.error('Gagal menyimpan pengajuan:', {
            message: error.message,
            code: error.code,
            details: error.details,
            hint: error.hint
        });

        toast(
            `Pengajuan gagal: ${error.message || 'Terjadi kesalahan.'}`
        );

    } finally {
        if (submitButton) submitButton.disabled = false;
    }
}

// =============================================
// RENDER
// =============================================



function renderCatalog(searchText = '') {
    const container = $('semesterCatalogs');
    const tableBody = $('catalogBody');

    const query = String(searchText || '').toLowerCase().trim();

    // Dukungan untuk HTML yang menggunakan tabel catalogBody.
    if (!container && tableBody) {
        const filteredCourses = courses.filter(course => {
            const searchable = [
                course.kode_mk,
                course.nama_mk,
                course.semester,
                course.sks
            ].join(' ').toLowerCase();

            return searchable.includes(query);
        });

        if (!filteredCourses.length) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="5" class="empty">
                        ${query
                            ? 'Mata kuliah tidak ditemukan.'
                            : 'Belum ada mata kuliah tersedia.'}
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = filteredCourses.map(course => `
            <tr>
                <td>${escapeHTML(course.kode_mk)}</td>
                <td>${escapeHTML(course.nama_mk)}</td>
                <td>${escapeHTML(course.semester ?? '-')}</td>
                <td>${escapeHTML(course.sks ?? 0)}</td>
                <td>
                    <button
                        class="btn btn-primary btn-sm"
                        type="button"
                        data-request-course="${escapeHTML(course.kode_mk)}">
                        Ajukan
                    </button>
                </td>
            </tr>
        `).join('');

        return;
    }

    if (!container) return;

    // Katalog selalu menyediakan paket semester 1-6
    const semesters = [1, 2, 3, 4, 5, 6];

    container.innerHTML = semesters.map(semester => {

        // Ambil mata kuliah berdasarkan semester
        const semesterCourses = courses.filter(course =>
            Number(course.semester) === semester
        );

        // Gabungkan mata kuliah dengan kelas_kuliah
        let offerings = [];

        semesterCourses.forEach(course => {

            const sections = classSections.filter(section =>
                String(section.kode_mk || '').trim() ===
                String(course.kode_mk || '').trim()
            );

            // Jika mata kuliah belum memiliki kelas
            if (!sections.length) {
                offerings.push({
                    ...course,
                    kelas: '-',
                    nama_dosen: '-',
                    sifat: '-',
                    kuota: '-',
                    jadwal: null
                });
                return;
            }

            // Tampilkan setiap kelas yang tersedia
            sections.forEach(section => {

                // Cari jadwal berdasarkan kode MK dan kelas
                const schedule = classSchedules.find(item =>
                    String(item.kode_mk || '').trim() ===
                    String(course.kode_mk || '').trim() &&
                    normalizeClassName(item.kelas) ===
                    normalizeClassName(section.kelas)
                );

                offerings.push({
                    ...course,
                    kelas: section.kelas || '-',
                    nama_dosen: section.nama_dosen || '-',
                    sifat: section.sifat || '-',
                    kuota: section.kuota ?? '-',
                    jadwal: schedule || null
                });
            });
        });

        // Pencarian katalog
        const filtered = offerings.filter(item => {
            const searchable = [
                item.kode_mk,
                item.nama_mk,
                item.nama_dosen,
                item.kelas,
                item.hari,
                item.gedung,
                item.ruangan
            ].join(' ').toLowerCase();

            return searchable.includes(query);
        });

        const jumlahMK = new Set(
            filtered.map(item => item.kode_mk)
        ).size;

        const jumlahKelas = filtered.filter(
            item => item.kelas !== '-'
        ).length;

        const rows = filtered.length
            ? filtered.map((item, index) => {

                const schedule = item.jadwal;

                let waktuTempat = '';

                if (schedule) {
                    const waktu =
                        `${formatScheduleTime(schedule.jam_mulai)} - ${formatScheduleTime(schedule.jam_selesai)}`;

                    const tempat = [
                        schedule.gedung,
                        schedule.ruangan
                    ].filter(Boolean).join(', ');

                    waktuTempat = `
                        <div>
                            <i class="fa-regular fa-clock"></i>
                            ${escapeHTML(schedule.hari || '-')},
                            ${escapeHTML(waktu)} WIB
                        </div>
                        <small>
                            <i class="fa-solid fa-location-dot"></i>
                            ${escapeHTML(tempat || 'Tempat belum ditentukan')}
                        </small>
                    `;
                } else {
                    waktuTempat = `
                        <small>
                            <i class="fa-solid fa-calendar-xmark"></i>
                            ${schedulesLoadError
                                ? 'Jadwal gagal dimuat'
                                : schedulesLoaded
                                    ? 'Jadwal belum ditentukan'
                                    : 'Memuat jadwal...'}
                        </small>
                    `;
                }

                return `
                    <tr>
                        <td>${index + 1}.</td>

                        <td>
                            <strong>${escapeHTML(item.kode_mk)}</strong>
                            <small class="catalog-prodi">
                                Teknik Informatika
                            </small>
                        </td>

                        <td>
                            <strong>${escapeHTML(item.nama_mk)}</strong>
                        </td>

                        <td class="catalog-schedule">
                            ${waktuTempat}
                        </td>

                        <td>
                            <div class="catalog-lecturer">
                                <i class="fa-regular fa-user"></i>
                                ${escapeHTML(item.nama_dosen)}
                            </div>
                        </td>

                        <td>
                            <span class="catalog-class">
                                ${escapeHTML(item.kelas)}
                            </span>
                        </td>

                        <td>
                            <span class="catalog-wp">
                                ${escapeHTML(getOfferingType(item.sifat))}
                            </span>
                        </td>

                        <td class="catalog-sks">
                            ${escapeHTML(item.sks)}
                        </td>

                        <td>
                            <strong>${escapeHTML(item.kuota)}</strong>
                        </td>

                        <td>
                            <button
                                class="btn btn-primary btn-sm"
                                type="button"
                                data-request-course="${escapeHTML(item.kode_mk)}"
                                data-offering-class="${escapeHTML(item.kelas)}"
                                data-offering-dosen="${escapeHTML(item.nama_dosen)}"
                                data-offering-schedule-id="${escapeHTML(item.jadwal?.id || '')}">
                                Ajukan
                            </button>
                        </td>
                    </tr>
                `;
            }).join('')
            : `
                <tr>
                    <td colspan="10" class="empty">
                        ${semesterCourses.length === 0
                            ? 'Belum ada data mata kuliah untuk paket semester ini.'
                            : query
                                ? 'Mata kuliah tidak ditemukan.'
                                : 'Belum ada kelas tersedia.'}
                    </td>
                </tr>
            `;

        return `
            <details class="semester-accordion">
                <summary class="semester-summary">
                    <div>
                        <strong>Paket Semester ${semester}</strong>
                        <small>
                            ${jumlahMK} mata kuliah
                            &bull;
                            ${jumlahKelas} kelas tersedia
                        </small>
                    </div>

                    <i class="fa-solid fa-chevron-down"></i>
                </summary>

                <div class="semester-content">
                    <div class="table-wrap catalog-table-wrap">
                        <table class="catalog-table">
                            <thead>
                                <tr>
                                    <th>NO.</th>
                                    <th>KODE</th>
                                    <th>MATA KULIAH</th>
                                    <th>WAKTU & TEMPAT</th>
                                    <th>NAMA DOSEN</th>
                                    <th>KELAS</th>
                                    <th>W/P</th>
                                    <th>SKS</th>
                                    <th>KUOTA KELAS</th>
                                    <th>AKSI</th>
                                </tr>
                            </thead>

                            <tbody>
                                ${rows}
                            </tbody>
                        </table>
                    </div>
                </div>
            </details>
        `;
    }).join('');
}

function renderApprovedCourses() {
    const container = $('approvedCourses');
    if (!container) return;

    if (requestsLoadError) {
        container.innerHTML = `
            <div class="empty">
                Gagal memuat data pengajuan.
            </div>
        `;
        return;
    }

    if (!requestsLoaded) {
        container.innerHTML = `
            <div class="empty">Memuat data...</div>
        `;
        return;
    }

    const approved = getMyRequests().filter(
        req => String(req.status || '').trim() === 'Disetujui'
    );

    if (!approved.length) {
        container.innerHTML = `
            <div class="empty">
                Belum ada mata kuliah yang disetujui.
            </div>
        `;
        return;
    }

    container.innerHTML = approved.map(req => {
        const hasSchedule = Boolean(
            req.hari ||
            req.jam_mulai ||
            req.jam_selesai ||
            req.gedung ||
            req.ruangan
        );

        const scheduleHTML = hasSchedule
            ? `
                <div style="
                    margin-top:12px;
                    padding:12px;
                    background:#f4f7fc;
                    border-radius:10px;
                    line-height:1.8;
                ">
                    <small>
                        <i class="fa-solid fa-users"></i>
                        Kelas: ${escapeHTML(req.kelas || '-')}
                    </small><br>

                    <small>
                        <i class="fa-solid fa-calendar-day"></i>
                        ${escapeHTML(req.hari || '-')}
                    </small><br>

                    <small>
                        <i class="fa-solid fa-clock"></i>
                        ${escapeHTML(formatScheduleTime(req.jam_mulai))}
                        -
                        ${escapeHTML(formatScheduleTime(req.jam_selesai))}
                    </small><br>

                    <small>
                        <i class="fa-solid fa-building"></i>
                        ${escapeHTML(req.gedung || '-')}
                    </small><br>

                    <small>
                        <i class="fa-solid fa-door-open"></i>
                        ${escapeHTML(req.ruangan || '-')}
                    </small><br>

                    <small>
                        <i class="fa-regular fa-user"></i>
                        Dosen: ${escapeHTML(req.nama_dosen || '-')}
                    </small>
                </div>
            `
            : `
                <div style="
                    margin-top:12px;
                    padding:12px;
                    background:#fff7e8;
                    border-radius:10px;
                ">
                    <small>
                        Jadwal belum tersimpan pada pengajuan ini.
                        Silakan konfirmasi kepada Staff Prodi.
                    </small>
                </div>
            `;

        return `
            <div class="course">
                <div style="width:100%;">
                    <strong>${escapeHTML(req.kode_mk || '-')}</strong>
                    <p>${escapeHTML(req.nama_mk || '-')}</p>

                    <small>
                        ${escapeHTML(req.sks ?? 0)} SKS
                        &bull;
                        ${escapeHTML(req.jenis_pengajuan || req.jenis || '-')}
                    </small>

                    ${scheduleHTML}
                </div>

                <div class="course-right">
                    <span class="status approved">Disetujui</span>
                </div>
            </div>
        `;
    }).join('');
}




function renderRequests() {
    const body = $('requestsBody');
    if (!body) return;

    if (requestsLoadError) {
        body.innerHTML = `<tr><td colspan="6" class="empty">Gagal memuat data: ${escapeHTML(requestsLoadError)}</td></tr>`;
        return;
    }
    if (!requestsLoaded) {
        body.innerHTML = `<tr><td colspan="6" class="empty">Memuat pengajuan...</td></tr>`;
        return;
    }

    const list = getMyRequests();
    if (!list.length) {
        body.innerHTML = `<tr><td colspan="6" class="empty">Belum ada pengajuan mata kuliah.</td></tr>`;
        return;
    }

    body.innerHTML = list.map((req) => `
        <tr>
            <td>${escapeHTML(req.kode_mk || '-')}</td>
            <td>
                ${escapeHTML(req.nama_mk || '-')}
                ${req.nama_dosen ? `<br><small>Dosen: ${escapeHTML(req.nama_dosen)}</small>` : ''}
            </td>
            <td>${escapeHTML(req.sks ?? 0)}</td>
            <td>${escapeHTML(req.jenis || '-')}</td>
            <td>${escapeHTML(formatDate(req.tanggal))}</td>
            <td><span class="status ${statusClass(req.status)}">${escapeHTML(req.status || 'Menunggu Review')}</span></td>
        </tr>
    `).join('');
}

function renderVoting() {
    const container = $('votingList');
    if (!container) return;

    if (!votingLoaded) {
        container.innerHTML = `
            <div class="empty">Memuat data voting...</div>
        `;
        return;
    }

    if (votingLoadError) {
        container.innerHTML = `
            <div class="empty">
                Gagal memuat voting:
                ${escapeHTML(votingLoadError)}
            </div>
        `;
        return;
    }

    if (!availableVotingRequests.length) {
        container.innerHTML = `
            <div class="empty">
                Belum ada pengajuan kelas yang sedang membuka voting.
            </div>
        `;
        return;
    }

    const nim = getMyNIM();

    container.innerHTML = availableVotingRequests.map(request => {
        const requestId = String(request.id);

        const voted = votingRows.some(vote =>
            String(vote.pengajuan_id) === requestId &&
            String(vote.nim) === String(nim)
        );

        const totalVotes = Number(request.jumlah_vote || 0);
        const remaining = Math.max(0, 15 - totalVotes);

        return `
            <div class="course">
                <div>
                    <strong>${escapeHTML(request.kode_mk || '-')}</strong>

                    <p>${escapeHTML(request.nama_mk || '-')}</p>

                    <small>
                        Jenis:
                        ${escapeHTML(request.jenis_pengajuan || '-')}
                        &bull;
                        ${escapeHTML(request.sks ?? 0)} SKS
                    </small>

                    <small>
                        Total suara:
                        <strong>${totalVotes} / 15</strong>
                    </small>

                    <small>
                        ${remaining > 0
                            ? `Membutuhkan ${remaining} suara lagi.`
                            : 'Batas suara telah tercapai.'}
                    </small>
                </div>

                <div class="course-right">
                    <button
                        class="btn ${voted ? 'btn-soft' : 'btn-primary'}"
                        type="button"
                        data-vote-request="${escapeHTML(requestId)}">
                        ${voted ? 'Batalkan Vote' : 'Ikut Voting'}
                    </button>
                </div>
            </div>
        `;
    }).join('');
}


async function toggleVote(requestId) {
    const nim = getMyNIM();
    const id = String(requestId || '').trim();

    if (!nim || !id) {
        toast('Data mahasiswa atau pengajuan tidak valid.');
        return;
    }

    const request = availableVotingRequests.find(
        item => String(item.id) === id
    );

    if (!request) {
        toast('Pengajuan ini tidak tersedia untuk voting.');
        return;
    }

    const existingVote = votingRows.find(vote =>
        String(vote.pengajuan_id) === id &&
        String(vote.nim) === String(nim)
    );

    try {
        if (existingVote) {
            // Hapus suara milik mahasiswa yang sedang login.
            const { error } = await supabase
                .from('voting')
                .delete()
                .eq('pengajuan_id', id)
                .eq('nim', nim);

            if (error) throw error;

            toast('Vote berhasil dibatalkan.');

        } else {
            // Simpan suara ke database.
            const { error } = await supabase
                .from('voting')
                .insert({
                    pengajuan_id: id,
                    nim: nim
                });

            if (error) throw error;

            toast('Vote berhasil disimpan.');
        }

        // Ambil ulang data dari Supabase.
        await loadMyVotingCount();

    } catch (error) {
        console.error('Gagal memproses voting:', error);

        if (error.code === '23505') {
            toast('Kamu sudah memberikan vote untuk pengajuan ini.');
        } else {
            toast(`Voting gagal: ${error.message || 'Terjadi kesalahan.'}`);
        }
    }
}

function renderActivity() {
    const container = $('activityList');
    if (!container) return;

    const list = getMyRequests().slice(0, 5);
    if (!list.length) {
        container.innerHTML = `<div class="empty">Belum ada aktivitas.</div>`;
        return;
    }

    container.innerHTML = list.map((req) => `
        <div class="activity-item">
            <span class="dot"></span>
            <div>
                <b>${escapeHTML(req.nama_mk)}</b>
                <small>Pengajuan ${escapeHTML(req.jenis)} &bull; ${escapeHTML(formatDate(req.tanggal))}</small>
                <small>Status: ${escapeHTML(req.status)}</small>
            </div>
        </div>
    `).join('');
}

function renderStatistics() {
    const list = getMyRequests();

    const approved = list.filter(
        req => String(req.status || '').trim() === 'Disetujui'
    ).length;

    if ($('statRequests')) {
        $('statRequests').textContent = list.length;
    }

    if ($('statVoting')) {
        $('statVoting').textContent = myVotingCount;
    }

    if ($('statSks')) {
        $('statSks').textContent = getTotalSKS();
    }

    if ($('statApproved')) {
        $('statApproved').textContent = approved;
    }
}

function renderDashboard() {
    renderRegistrationPeriod();
    renderDashboardCourses();
    renderApprovedCourses();
    renderActivity();
    renderStatistics();
}

function renderAdmin() {
    const body = $('adminBody');
    const pending = adminRequests.filter((r) => r.status === 'Menunggu Review' || r.status === 'Menunggu Persetujuan').length;
    const ready = adminRequests.filter((r) => r.status === 'Ready for Approval').length;
    const approved = adminRequests.filter((r) => r.status === 'Disetujui').length;

    if ($('adminPending')) $('adminPending').textContent = pending;
    if ($('adminReady')) $('adminReady').textContent = ready;
    if ($('adminApproved')) $('adminApproved').textContent = approved;
    if ($('adminTotal')) $('adminTotal').textContent = adminRequests.length;

    if (!body) return;
    if (adminRequestsError) {
        body.innerHTML = `<tr><td colspan="5" class="empty">Gagal memuat: ${escapeHTML(adminRequestsError)}</td></tr>`;
        return;
    }
    if (!adminRequestsLoaded) {
        body.innerHTML = `<tr><td colspan="5" class="empty">Memuat pengajuan...</td></tr>`;
        return;
    }
    if (!adminRequests.length) {
        body.innerHTML = `<tr><td colspan="5" class="empty">Belum ada pengajuan.</td></tr>`;
        return;
    }

    body.innerHTML = adminRequests.map((req) => {
        const actionable = ['Menunggu Review', 'Menunggu Persetujuan', 'Ready for Approval'].includes(req.status);
        return `
            <tr>
                <td>${escapeHTML(req.nama_mahasiswa || req.nim || '-')}</td>
                <td>
                    ${escapeHTML(req.nama_mk || req.kode_mk)}
                    ${req.nama_dosen ? `<br><small>Dosen: ${escapeHTML(req.nama_dosen)}</small>` : ''}
                </td>
                <td>${escapeHTML(req.sks ?? 0)}</td>
                <td><span class="status ${statusClass(req.status)}">${escapeHTML(req.status)}</span></td>
                <td>
                    ${actionable ? `
                        <button type="button" class="btn btn-primary btn-sm" data-admin-action="approve" data-request-id="${escapeHTML(req.id)}">Setujui</button>
                        <button type="button" class="btn btn-outline btn-sm" data-admin-action="reject" data-request-id="${escapeHTML(req.id)}">Tolak</button>
                    ` : '-'}
                </td>
            </tr>
        `;
    }).join('');
}

async function processAdminRequest(requestId, action) {
    if (currentRole !== 'staff') {
        toast('Aksi ini hanya untuk Staff Prodi.');
        return;
    }

    const request = adminRequests.find(
        item => String(item.id) === String(requestId)
    );

    if (!request) {
        toast('Data pengajuan tidak ditemukan.');
        return;
    }

    let nextStatus;

    if (action === 'reject') {
        nextStatus = 'Ditolak';
    } else if (
        action === 'approve' &&
        request.status === 'Menunggu Review' &&
        request.jenis_pengajuan === 'Mengulang' &&
        request.jalur_pelaksanaan === 'Pembentukan Kelas Baru'
    ) {
        // Persetujuan awal: buka voting kelas baru.
        nextStatus = 'Menunggu Voting';
    } else if (action === 'approve') {
        // Persetujuan akhir atau kelas yang sudah tersedia.
        nextStatus = 'Disetujui';
    } else {
        toast('Tindakan tidak valid.');
        return;
    }

    try {
        const { data: updated, error } = await supabase
            .from('pengajuan')
            .update({
                status: nextStatus,
                updated_at: new Date().toISOString()
            })
            .eq('id', requestId)
            .select('id, status')
            .maybeSingle();

        if (error) throw error;

        if (!updated) {
            throw new Error(
                'Pengajuan tidak berubah. Periksa izin akses Staff.'
            );
        }

        await loadAdminRequests();
        await loadMyRequests();

        if (nextStatus === 'Menunggu Voting') {
            toast('Pengajuan disetujui untuk masuk tahap voting.');
        } else if (nextStatus === 'Disetujui') {
            toast('Pengajuan berhasil disetujui.');
        } else {
            toast('Pengajuan berhasil ditolak.');
        }

    } catch (error) {
        console.error('Gagal memproses pengajuan:', error);

        toast(
            `Gagal memproses pengajuan: ${error.message || 'Terjadi kesalahan.'}`
        );
    }
}

// =============================================
// EVENT & INIT
// =============================================

function setupEvents() {
    document.addEventListener('click', (event) => {
        const navBtn = event.target.closest('.nav button[data-page], #navigation button[data-page]');
        if (navBtn) {
            event.preventDefault();
            go(navBtn.dataset.page);
            return;
        }

        const goBtn = event.target.closest('[data-go]');
        if (goBtn) {
            event.preventDefault();
            go(goBtn.dataset.go);
            return;
        }

        const reqBtn = event.target.closest('[data-request-course]');
        if (reqBtn) {
            openRequest(
                reqBtn.dataset.requestCourse,
                reqBtn.dataset.offeringClass || '',
                reqBtn.dataset.offeringDosen || '',
                reqBtn.dataset.offeringScheduleId || ''
            );
            return;
        }

        const voteBtn = event.target.closest('[data-vote-request]');
        if (voteBtn) {
            toggleVote(voteBtn.dataset.voteRequest);
            return;
        }

        const adminBtn = event.target.closest('[data-admin-action]');
        if (adminBtn) {
            processAdminRequest(adminBtn.dataset.requestId, adminBtn.dataset.adminAction);
        }
    });

    $('roleSelect')?.addEventListener('change', (e) => applyRole(e.target.value));
    $('courseSearch')?.addEventListener('input', (e) => renderCatalog(e.target.value));
    $('semesterFilter')?.addEventListener('change', () => {
        renderCatalog($('courseSearch')?.value || '');
    });
    $('requestForm')?.addEventListener('submit', submitRequest);
    $('profilePhotoInput')?.addEventListener('change', async (event) => {
        const file = event.target.files?.[0];
        if (file) {
            await uploadProfilePhoto(file);
        }
    });
    $('closeModal')?.addEventListener('click', closeRequestModal);
    $('cancelModal')?.addEventListener('click', closeRequestModal);

    $('requestModal')?.addEventListener('click', (e) => {
        if (e.target === $('requestModal')) closeRequestModal();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeRequestModal();
    });

    window.addEventListener('siantara:profile-ready', async (event) => {
        const incoming = event.detail?.profile;
        if (incoming) {
            await setActiveProfile(incoming, incoming.id || incoming.user_id || null);
        }
    });

    supabase.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_OUT' || !session?.user) {
            resetUserState({ clearStorage: true });
            authUserId = null;
            renderAll();
            return;
        }
        if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
            await syncAuthSession();
        }
    });
}

function renderAll() {
    renderDashboard();
    renderCatalog($('courseSearch')?.value || '');
    renderRequests();
    renderVoting();
    if (currentRole === 'staff') renderAdmin();
}

function setupDate() {
    const dateText = new Date().toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });
    if ($('today')) $('today').textContent = dateText;
    if ($('welcomeDate')) $('welcomeDate').textContent = dateText;
}

async function init() {
    setupDate();
    setupEvents();
    renderAll();

    await syncAuthSession();

    await Promise.all([
        loadCourses(),
        loadClassSections(),
        loadSchedules()
    ]);

    renderAll();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
    init();
}

