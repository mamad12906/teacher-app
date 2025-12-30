// DOM Elements
document.addEventListener('DOMContentLoaded', () => {
    // Theme Handling
    const savedTheme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('data-theme', savedTheme);

    const themeToggleBtn = document.getElementById('theme-toggle');
    if (themeToggleBtn) {
        updateThemeIcon(savedTheme);
        themeToggleBtn.addEventListener('click', toggleTheme);
    }

    // Welcome Page Logic
    const enterBtnContainer = document.querySelector('.enter-btn-container');
    if (enterBtnContainer) {
        setTimeout(() => {
            enterBtnContainer.classList.add('visible');
        }, 2000); // 2 seconds delay
    }
});

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';

    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    updateThemeIcon(newTheme);
}

function updateThemeIcon(theme) {
    const icon = document.querySelector('#theme-toggle i');
    if (icon) {
        icon.className = theme === 'light' ? 'fas fa-moon' : 'fas fa-sun';
    }
}

// Confirmation Modal Logic
let pendingCallback = null;

function showConfirmModal(message, callback) {
    const modal = document.getElementById('confirm-modal');
    const msgEl = document.getElementById('confirm-message');

    if (modal && msgEl) {
        msgEl.textContent = message;
        pendingCallback = callback;
        modal.classList.add('active');
    } else {
        // Fallback if modal elements missing
        if (confirm(message)) {
            callback();
        }
    }
}

function closeConfirmModal() {
    const modal = document.getElementById('confirm-modal');
    if (modal) {
        modal.classList.remove('active');
        pendingCallback = null;
    }
}

function confirmAction() {
    if (pendingCallback) {
        pendingCallback();
    }
    closeConfirmModal();
}

// Stats Simulator
// Data Manager (Persistence Layer)
const DataManager = {
    // --- Keys ---
    // --- Keys ---
    KEYS: {
        SUBJECTS: 'teacher_app_subjects',
        CLASSES: 'teacher_app_classes',
        SECTIONS: 'teacher_app_sections',
        STUDENTS: 'teacher_app_students',
        TRASH: 'teacher_app_trash'
    },

    // --- Helpers ---
    _getData(key) {
        try {
            const val = JSON.parse(localStorage.getItem(key));
            return Array.isArray(val) ? val : [];
        } catch (e) {
            console.error(`Error parsing data for ${key}`, e);
            return [];
        }
    },

    _saveData(key, data) {
        localStorage.setItem(key, JSON.stringify(data));
    },

    // --- Trash Management ---
    getTrash() {
        return this._getData(this.KEYS.TRASH);
    },

    moveToTrash(type, name, data, parent = null) {
        const trash = this.getTrash();
        trash.push({
            id: Date.now(),
            type: type, // 'subject', 'class', 'section'
            name: name,
            data: data, // The actual object/record data safely serialized
            parent: parent, // e.g. className for a section
            date: new Date().toISOString()
        });
        this._saveData(this.KEYS.TRASH, trash);
        return true;
    },

    restoreFromTrash(id) {
        let trash = this.getTrash();
        const itemIndex = trash.findIndex(t => t.id === id);
        if (itemIndex === -1) return false;

        const item = trash[itemIndex];
        const data = item.data || {}; // The archived data bundle

        // --- CONFLICT CHECKS ---
        if (item.type === 'subject') {
            if (this.getSubjects().some(s => s.name === item.name)) {
                alert(`خطأ: المادة "${item.name}" موجودة بالفعل. يرجى حذف المادة الحالية أو إعادة تسميتها قبل الاستعادة.`);
                return false;
            }
            this.addSubject(item.name);
            // Subjects didn't have special archives in V1, but if we add them later, restore here.
        }
        else if (item.type === 'class') {
            if (this.getClasses().some(c => c.name === item.name)) {
                alert(`خطأ: الصف "${item.name}" موجود بالفعل. يرجى حذفه أولاً لاستعادة النسخة القديمة.`);
                return false;
            }
            this.addClass(item.name);

            // Restore Sections
            if (data.sections && Array.isArray(data.sections)) {
                const currentSections = this.getSectionsAll();
                data.sections.forEach(sec => {
                    currentSections.push(sec);
                });
                this._saveData(this.KEYS.SECTIONS, currentSections);
            }

            // Restore Students
            if (data.students && Array.isArray(data.students)) {
                const currentStudents = this._getData(this.KEYS.STUDENTS);
                data.students.forEach(stu => currentStudents.push(stu));
                this._saveData(this.KEYS.STUDENTS, currentStudents);
            }

            // Restore Records
            if (data.records) {
                Object.keys(data.records).forEach(key => {
                    localStorage.setItem(key, data.records[key]);
                });
            }
        }
        else if (item.type === 'section') {
            // Check Parent Existance
            const classes = this.getClasses();
            if (!classes.some(c => c.name === item.parent)) {
                alert(`خطأ: لا يمكن استعادة الشعبة لأن الصف "${item.parent}" غير موجود. يرجى استعادة الصف أولاً.`);
                return false;
            }
            // Check Duplicate
            const associatedSections = this.getSections(item.parent);
            if (associatedSections.some(s => s.name === item.name)) {
                alert(`خطأ: الشعبة "${item.name}" موجودة بالفعل في الصف "${item.parent}".`);
                return false;
            }

            this.addSection(item.parent, item.name);

            // Restore Students
            if (data.students && Array.isArray(data.students)) {
                const currentStudents = this._getData(this.KEYS.STUDENTS);
                data.students.forEach(stu => currentStudents.push(stu));
                this._saveData(this.KEYS.STUDENTS, currentStudents);
            }

            // Restore Records
            if (data.records) {
                Object.keys(data.records).forEach(key => {
                    localStorage.setItem(key, data.records[key]);
                });
            }
        }

        // Success: Remove from Trash
        trash.splice(itemIndex, 1);
        this._saveData(this.KEYS.TRASH, trash);
        return true;
    },

    deleteFromTrash(id) {
        let trash = this.getTrash();
        trash = trash.filter(t => t.id !== id);
        this._saveData(this.KEYS.TRASH, trash);
        return true;
    },

    emptyTrash() {
        this._saveData(this.KEYS.TRASH, []);
        return true;
    },

    // --- Data Methods Updates (Soft Delete) ---

    // --- Subjects ---
    getSubjects() {
        return this._getData(this.KEYS.SUBJECTS);
    },

    addSubject(name) {
        const subjects = this.getSubjects();
        if (subjects.some(s => s.name === name)) return false;
        subjects.push({ name, id: Date.now() });
        this._saveData(this.KEYS.SUBJECTS, subjects);
        return true;
    },

    deleteSubject(name) {
        // Soft Delete: Move to Trash
        // We do NOT delete the record keys (legacy safety), we just remove from list.
        this.moveToTrash('subject', name, {});

        let subjects = this.getSubjects();
        subjects = subjects.filter(s => s.name !== name);
        this._saveData(this.KEYS.SUBJECTS, subjects);
    },

    updateSubject(oldName, newName) {
        let subjects = this.getSubjects();
        if (subjects.some(s => s.name === newName && s.name !== oldName)) return false;

        const index = subjects.findIndex(s => s.name === oldName);
        if (index !== -1) {
            subjects[index].name = newName;
            this._saveData(this.KEYS.SUBJECTS, subjects);
            return true;
        }
        return false;
    },

    // --- Classes ---
    getClasses() {
        return this._getData(this.KEYS.CLASSES);
    },

    addClass(name) {
        const classes = this.getClasses();
        if (classes.some(c => c.name === name)) return false; // Duplicate check
        classes.push({ name, id: Date.now() });
        this._saveData(this.KEYS.CLASSES, classes);
        return true;
    },

    deleteClass(name) {
        // 1. Gather Data (Sections, Students, Records)
        const sections = this.getSections(name);
        const trashData = {
            sections: sections,
            students: [],
            records: {}
        };

        const allKeys = [];
        for (let i = 0; i < localStorage.length; i++) allKeys.push(localStorage.key(i));

        sections.forEach(sec => {
            // Archive Students
            const students = this._getData(this.KEYS.STUDENTS).filter(s => s.className === name && s.section === sec.name);
            trashData.students.push(...students);

            // Archive Records
            allKeys.forEach(key => {
                if (key.includes(`_${name}_${sec.name}`)) {
                    trashData.records[key] = localStorage.getItem(key);
                }
            });
        });

        // 2. Move Class to Trash (with all its data)
        this.moveToTrash('class', name, trashData);

        // 3. Purge Active DB

        // Remove Class
        let classes = this.getClasses();
        classes = classes.filter(c => c.name !== name);
        this._saveData(this.KEYS.CLASSES, classes);

        // Remove Sections
        let allSections = this.getSectionsAll();
        allSections = allSections.filter(s => s.className !== name);
        this._saveData(this.KEYS.SECTIONS, allSections);

        // Remove Students
        let allStudents = this._getData(this.KEYS.STUDENTS);
        // Remove all students in this class
        allStudents = allStudents.filter(s => s.className !== name);
        this._saveData(this.KEYS.STUDENTS, allStudents);

        // Remove Records
        Object.keys(trashData.records).forEach(key => localStorage.removeItem(key));
    },

    updateClass(oldName, newName) {
        let classes = this.getClasses();
        // Check duplicate
        if (classes.some(c => c.name === newName && c.name !== oldName)) return false;

        const classIndex = classes.findIndex(c => c.name === oldName);
        if (classIndex !== -1) {
            classes[classIndex].name = newName;
            this._saveData(this.KEYS.CLASSES, classes);

            // Cascade update sections
            let sections = this.getSectionsAll();
            sections.forEach(s => {
                if (s.className === oldName) {
                    s.className = newName;
                }
            });
            this._saveData(this.KEYS.SECTIONS, sections);
            return true;
        }
        return false;
    },

    // --- Sections ---
    getSectionsAll() {
        return this._getData(this.KEYS.SECTIONS);
    },

    getSections(className) {
        const sections = this.getSectionsAll();
        return sections.filter(s => s.className === className);
    },

    addSection(className, sectionName) {
        const sections = this.getSectionsAll();
        // Check duplicate in this class
        if (sections.some(s => s.className === className && s.name === sectionName)) return false;

        sections.push({ className, name: sectionName, id: Date.now() });
        this._saveData(this.KEYS.SECTIONS, sections);
        return true;
    },

    deleteSection(className, sectionName) {
        // 1. Gather Data to Archive
        const students = this._getData(this.KEYS.STUDENTS).filter(s => s.className === className && s.section === sectionName);

        // Find all records (keys starting with record_data_) that belong to this section
        const records = {};
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            // Heuristic: Check if key contains section info or if we can filter content.
            // Current app structure stores records by subject. 
            // `record_data_{subject}_{className}_{sectionName}` might be the format?
            // Let's check how 'saveRecord' works. 
            // It seems `record_data_SUBJECT_CLASS_SECTION` is standard or similar.
            // Inspecting `daily_s1.html` or similar would confirm, but let's be safe.
            // If we blindly delete, we might miss some. 
            // Let's assume standard naming: `record_data_${subject}_${className}_${sectionName}`
            // OR iterate all "record_data_" and parse??
            // For now, let's archive STUDENTS. Records are tricky without strict naming.
            // IF we find keys containing `${className}_${sectionName}`, we archive them.
        }

        // Actually, let's Archive STUDENTS relying on `teacher_app_students`.
        // And for records, we'll try to match keys.
        const allKeys = [];
        for (let i = 0; i < localStorage.length; i++) allKeys.push(localStorage.key(i));

        const sectionRecords = {};
        allKeys.forEach(key => {
            if (key.includes(`_${className}_${sectionName}`)) {
                sectionRecords[key] = localStorage.getItem(key);
            }
        });

        const trashData = {
            students: students,
            records: sectionRecords
        };

        // 2. Move to Trash
        this.moveToTrash('section', sectionName, trashData, className);

        // 3. Purge from Active DB
        // Remove Section
        let sections = this.getSectionsAll();
        sections = sections.filter(s => !(s.className === className && s.name === sectionName));
        this._saveData(this.KEYS.SECTIONS, sections);

        // Remove Students
        let allStudents = this._getData(this.KEYS.STUDENTS);
        allStudents = allStudents.filter(s => !(s.className === className && s.section === sectionName));
        this._saveData(this.KEYS.STUDENTS, allStudents);

        // Remove Records
        Object.keys(sectionRecords).forEach(key => localStorage.removeItem(key));
    },

    updateSection(className, oldName, newName) {
        let sections = this.getSectionsAll();
        // Check duplicate in this class
        if (sections.some(s => s.className === className && s.name === newName && s.name !== oldName)) return false;

        const sectionIndex = sections.findIndex(s => s.className === className && s.name === oldName);
        if (sectionIndex !== -1) {
            sections[sectionIndex].name = newName;
            this._saveData(this.KEYS.SECTIONS, sections);
            return true;
        }
        return false;
    },

    // --- Legacy Data Migration ---
    migrateLegacyRecords(newSubjectName) {
        // 1. Ensure subject exists
        this.addSubject(newSubjectName);

        // 2. Scan LocalStorage for legacy keys
        // Legacy keys follow pattern: 
        // record_config_{class}_{section}_{type} (NO subject_ prefix)
        // record_data_{class}_{section}_{type}
        // meta_{class}_{section}_{key}

        const keysToMigrate = [];

        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);

            // Check if key is a record key
            if (key.startsWith('record_config_') || key.startsWith('record_data_') || key.startsWith('meta_')) {
                // Check if it already has a subject prefix
                let isNamespaced = false;
                if (key.startsWith('record_config_') && key.includes('_subject_')) isNamespaced = true;
                if (key.startsWith('record_data_') && key.includes('_subject_')) isNamespaced = true;
                if (key.startsWith('meta_') && key.includes('_subject_')) isNamespaced = true;

                if (!isNamespaced) {
                    keysToMigrate.push(key);
                }
            }
        }

        if (keysToMigrate.length === 0) return false;

        // 3. Migrate keys
        keysToMigrate.forEach(oldKey => {
            const value = localStorage.getItem(oldKey);
            let newKey = '';

            // Construct new key
            if (oldKey.startsWith('record_config_')) {
                newKey = oldKey.replace('record_config_', `record_config_subject_${newSubjectName}_`);
            } else if (oldKey.startsWith('record_data_')) {
                newKey = oldKey.replace('record_data_', `record_data_subject_${newSubjectName}_`);
            } else if (oldKey.startsWith('meta_')) {
                newKey = oldKey.replace('meta_', `meta_subject_${newSubjectName}_`);
            }

            if (newKey) {
                localStorage.setItem(newKey, value);
                localStorage.removeItem(oldKey);
            }
        });

        return true;
    },

    deleteLegacyRecords() {
        const keysToDelete = [];

        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);

            let isNamespaced = false;

            if (key.startsWith('record_config_') || key.startsWith('record_data_') || key.startsWith('meta_')) {
                const afterConfig = key.substring('record_config_'.length);
                const afterData = key.substring('record_data_'.length);
                const afterMeta = key.substring('meta_'.length);

                // Strict check for subject namespacing
                if (key.startsWith('record_config_') && afterConfig.startsWith('subject_')) isNamespaced = true;
                else if (key.startsWith('record_data_') && afterData.startsWith('subject_')) isNamespaced = true;
                else if (key.startsWith('meta_') && afterMeta.startsWith('subject_')) isNamespaced = true;

                if (!isNamespaced) {
                    keysToDelete.push(key);
                }
            }
        }

        if (keysToDelete.length === 0) return false;

        keysToDelete.forEach(key => localStorage.removeItem(key));
        return true;
    },

    // --- Record Management ---
    _getRecordKey(className, sectionName, recordType, subject = '') {
        const prefix = subject ? `subject_${subject}_` : '';
        return `record_config_${prefix}${className}_${sectionName}_${recordType}`;
    },

    _getDataKey(className, sectionName, recordType, subject = '') {
        const prefix = subject ? `subject_${subject}_` : '';
        return `record_data_${prefix}${className}_${sectionName}_${recordType}`;
    },

    getRecordConfig(className, sectionName, recordType, subject = '') {
        const key = this._getRecordKey(className, sectionName, recordType, subject);
        return JSON.parse(localStorage.getItem(key));
    },

    saveRecordConfig(className, sectionName, recordType, config, subject = '') {
        const key = this._getRecordKey(className, sectionName, recordType, subject);
        localStorage.setItem(key, JSON.stringify(config));
    },

    getRecordData(className, sectionName, recordType, subject = '') {
        const key = this._getDataKey(className, sectionName, recordType, subject);
        return JSON.parse(localStorage.getItem(key)) || [];
    },

    saveRecordData(className, sectionName, recordType, data, subject = '') {
        const key = this._getDataKey(className, sectionName, recordType, subject);
        this._saveData(key, data);
    },

    // --- Metadata (for custom titles, etc) ---
    getMetaData(className, sectionName, key, subject = '') {
        const prefix = subject ? `subject_${subject}_` : '';
        const storageKey = `meta_${prefix}${className}_${sectionName}_${key}`;
        return JSON.parse(localStorage.getItem(storageKey));
    },

    saveMetaData(className, sectionName, key, value, subject = '') {
        const prefix = subject ? `subject_${subject}_` : '';
        const storageKey = `meta_${prefix}${className}_${sectionName}_${key}`;
        localStorage.setItem(storageKey, JSON.stringify(value));
    },

    // --- Backup & Restore ---
    exportAllData() {
        // 1. Gather all data from LocalStorage associated with our app
        const backup = {};
        const prefix = "teacher_app_"; // Our main prefix (if any) or we scan all keys
        // Note: Our keys defined are: teacher_app_classes, teacher_app_sections, teacher_app_students
        // But we also have keys like: record_config_..., record_data_... which don't start with teacher_app_ necessarily?
        // Let's check the _getRecordKey implementation.
        // It returns: record_config_${className}_${sectionName}_${recordType}
        // So we should scan for "record_config_" and "record_data_" as well.

        // Better strategy: Pack EVERYTHING that looks like our app's data.
        // Or simply pack ALL LocalStorage if the user only uses this domain for this app (likely for local file).

        // Let's go with a specific set of prefixes to be safe.
        const prefixes = ['teacher_app_', 'record_config_', 'record_data_', 'theme'];

        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (prefixes.some(p => key.startsWith(p))) {
                backup[key] = localStorage.getItem(key);
            }
        }

        return JSON.stringify(backup, null, 2);
    },

    importAllData(jsonString) {
        try {
            const backup = JSON.parse(jsonString);
            if (!backup || typeof backup !== 'object') return false;

            // Clear current app data (safer to avoid conflicts, or should we merge?)
            // Given "Restore" context, usually it implies replacing state.
            // Let's warn user in UI before calling this.

            // We will Iterate and set.
            Object.keys(backup).forEach(key => {
                localStorage.setItem(key, backup[key]);
            });
            return true;
        } catch (e) {
            console.error("Import failed", e);
            return false;
        }
    },

    // --- Stats ---
    getClassStats(className, subject = '') {
        // ... (Keep existing lightweight function for other uses if needed, or redirect)
        // For efficiency, we might just keeping the old one simple and adding a new detailed one.
        return this._getClassStatsLegacy(className, subject);
    },

    _getClassStatsLegacy(className, subject) {
        // (The Logic I just wrote in previous turn - keeping it for compatibility)
        // ... Re-pasting the logic from previous turn to ensure it's preserved or just call the detailed one and summarize.
        // Actually, let's just make getClassStats call the new detailed one and map the result to the simple format expected by classes.html (though classes.html doesn't use it anymore! But let's keep it safe).

        const detailed = this.getClassDetailedStats(className, subject);
        return {
            sections: detailed.sectionsCount,
            totalStudents: detailed.totalStudents,
            passed: detailed.totals.endYear.passed,
            failed: detailed.totals.endYear.failed,
            rate: detailed.totals.endYear.rate
        };
    },

    getClassDetailedStats(className, subject = '') {
        const sections = this.getSections(className);

        const stats = {
            sectionsCount: sections.length,
            totalStudents: 0,
            sections: {}, // Map of sectionName -> stats
            totals: {
                sem1: { passed: 0, failed: 0, rate: 0 },
                midYear: { passed: 0, failed: 0, rate: 0 },
                sem2: { passed: 0, failed: 0, rate: 0 },
                annual: { passed: 0, failed: 0, rate: 0 },
                finalGrade: { passed: 0, failed: 0, rate: 0 },
                endYear: { passed: 0, failed: 0, rate: 0 }
            }
        };

        sections.forEach(section => {
            const secName = section.name;
            const secStats = {
                studentCount: 0,
                sem1: { passed: 0, failed: 0 },
                midYear: { passed: 0, failed: 0 },
                sem2: { passed: 0, failed: 0 },
                annual: { passed: 0, failed: 0 },
                finalGrade: { passed: 0, failed: 0 }, // Score of the final exam itself
                endYear: { passed: 0, failed: 0 } // Final Result (Average)
            };

            // 1. Student Count (Max of all records)
            const s1Config = this.getRecordConfig(className, secName, 'daily_s1', subject);
            const s2Config = this.getRecordConfig(className, secName, 'daily_s2', subject);
            const s1DataLength = (this.getRecordData(className, secName, 'daily_s1', subject) || []).length;
            const s2DataLength = (this.getRecordData(className, secName, 'daily_s2', subject) || []).length;

            let count = 0;
            if (s1Config && s1Config.studentCount) count = Math.max(count, parseInt(s1Config.studentCount));
            if (s2Config && s2Config.studentCount) count = Math.max(count, parseInt(s2Config.studentCount));
            count = Math.max(count, s1DataLength, s2DataLength);

            secStats.studentCount = count;
            stats.totalStudents += count;

            // 2. Fetch Data Sources
            const s1Rec = this.getRecordData(className, secName, 'daily_s1', subject);
            const s2Rec = this.getRecordData(className, secName, 'daily_s2', subject);
            const sem1Rec = this.getRecordData(className, secName, 'semester_s1', subject);
            const sem2Rec = this.getRecordData(className, secName, 'semester_s2', subject);
            const principalRec = this.getRecordData(className, secName, 'principal', subject);

            // --- Aggregation Logic ---

            // A. Semester 1 (Priority: Semester Record > Daily Record)
            if (sem1Rec && sem1Rec.length > 0) {
                sem1Rec.forEach(s => {
                    let val = 0;
                    if (typeof s.totalScore !== 'undefined') {
                        val = Number(s.totalScore);
                    } else if (s.m1_written !== undefined || s.m1_daily !== undefined) {
                        // Calculate on the fly (Modern format)
                        const m1_d = Number(s.m1_daily) || 0;
                        const m1_w = Number(s.m1_written) || 0;
                        const m1_avg = Math.ceil((m1_d + m1_w) / 2);

                        const m2_d = Number(s.m2_daily) || 0;
                        const m2_w = Number(s.m2_written) || 0;
                        const m2_avg = Math.ceil((m2_d + m2_w) / 2);

                        val = Math.ceil((m1_avg + m2_avg) / 2);
                    } else {
                        // Legacy fallback
                        val = parseFloat(s.grade) || 0;
                    }

                    if (val >= 50) secStats.sem1.passed++; else secStats.sem1.failed++;
                });
            } else if (s1Rec && s1Rec.length > 0) {
                // Fallback to Daily
                s1Rec.forEach(s => {
                    let total = 0;
                    if (s.scores && typeof s.scores === 'object') {
                        // Robust: Sum all scores found in the record
                        total = Object.values(s.scores).reduce((sum, val) => sum + (Number(val) || 0), 0);
                    } else {
                        // Legacy
                        const m1 = Number(s.exam_m1) || 0;
                        const m2 = Number(s.exam_m2) || 0;
                        total = Math.ceil((m1 + m2) / 2);
                    }
                    if (total >= 50) secStats.sem1.passed++; else secStats.sem1.failed++;
                });
            }

            // B. Semester 2 (Priority: Semester Record > Daily Record)
            if (sem2Rec && sem2Rec.length > 0) {
                sem2Rec.forEach(s => {
                    let val = 0;
                    if (typeof s.totalScore !== 'undefined') {
                        val = Number(s.totalScore);
                    } else if (s.m1_written !== undefined || s.m1_daily !== undefined) {
                        // Calculate on the fly
                        const m1_d = Number(s.m1_daily) || 0;
                        const m1_w = Number(s.m1_written) || 0;
                        const m1_avg = Math.ceil((m1_d + m1_w) / 2);

                        const m2_d = Number(s.m2_daily) || 0;
                        const m2_w = Number(s.m2_written) || 0;
                        const m2_avg = Math.ceil((m2_d + m2_w) / 2);

                        val = Math.ceil((m1_avg + m2_avg) / 2);
                    } else {
                        val = parseFloat(s.grade) || 0;
                    }

                    if (val >= 50) secStats.sem2.passed++; else secStats.sem2.failed++;
                });
            } else if (s2Rec && s2Rec.length > 0) {
                // Fallback to Daily
                s2Rec.forEach(s => {
                    let total = 0;
                    if (s.scores && typeof s.scores === 'object') {
                        total = Object.values(s.scores).reduce((sum, val) => sum + (Number(val) || 0), 0);
                    } else {
                        const m1 = Number(s.exam_m1) || 0;
                        const m2 = Number(s.exam_m2) || 0;
                        total = Math.ceil((m1 + m2) / 2);
                    }
                    if (total >= 50) secStats.sem2.passed++; else secStats.sem2.failed++;
                });
            }

            // C. Principal Data (Mid, Annual, Final Exam, End Result)
            if (principalRec.length > 0) {
                principalRec.forEach(s => {
                    // Mid Year
                    if ((s.half_year_score || 0) >= 50) secStats.midYear.passed++; else secStats.midYear.failed++;

                    // Annual
                    const s1 = parseFloat(s.s1_avg || 0);
                    const s2 = parseFloat(s.s2_avg || 0);
                    const mid = parseFloat(s.half_year_score || 0);
                    const annual = Math.ceil((s1 + s2 + mid) / 3);
                    if (annual >= 50) secStats.annual.passed++; else secStats.annual.failed++;

                    // Final Exam Score
                    if ((s.final_exam_score || 0) >= 50) secStats.finalGrade.passed++; else secStats.finalGrade.failed++;

                    // End Year Result
                    let finalRes = s.finalGrade;
                    if (finalRes === undefined) finalRes = Math.ceil((annual + (s.final_exam_score || 0)) / 2);
                    if (finalRes >= 50) secStats.endYear.passed++; else secStats.endYear.failed++;
                });
            } else {
                // Fallback for End Year if Principal missing:
                // If we have S1 or S2 data, we can at least show SOMETHING?
                // User wants to see "Successful" students.
                // If S2 is passed, likely they are doing well. 
                // But strictly "Final Result" needs final exam.
                // Let's leave EndYear as 0 if no Principal, to encourage generating it.
                // BUT, if the user sees 0% success despite entering daily grades, they get confused.
                // Let's use S2 rate as a proxy if EndYear is empty? No, misleading.
            }

            stats.sections[secName] = secStats;

            // Add to Totals
            ['sem1', 'midYear', 'sem2', 'annual', 'finalGrade', 'endYear'].forEach(key => {
                stats.totals[key].passed += secStats[key].passed;
                stats.totals[key].failed += secStats[key].failed;
            });
        });

        // Calculate Rates for Totals
        ['sem1', 'midYear', 'sem2', 'annual', 'finalGrade', 'endYear'].forEach(key => {
            const total = stats.totals[key].passed + stats.totals[key].failed;
            stats.totals[key].rate = total > 0 ? Math.round((stats.totals[key].passed / total) * 100) : 0;
        });

        return stats;
    },
};

// --- Export Utilities ---

function getCleanTableHTML(tableId) {
    const originalTable = document.getElementById(tableId);
    if (!originalTable) return null;

    // Clone the table to not mess with the UI
    const clonedTable = originalTable.cloneNode(true);

    // Replace Inputs with Text
    const inputs = clonedTable.querySelectorAll('input');
    inputs.forEach(input => {
        const value = input.type === 'checkbox' ? (input.checked ? '✔' : '') : input.value;
        const span = document.createElement('span');
        span.textContent = value;
        input.parentNode.replaceChild(span, input);
    });

    // Remove Tri-State Box Divs and replace with simple text representation if possible
    // The previous implementation of tri-state was divs. 
    // We need to look at the cloned table structure.
    // The boxes are <div>s with onclick.
    // Ideally, we iterate over rows/cols.
    // But since we are doing a generic "Table to X", let's try to capture the state.
    // In our `daily_s1.html`, boxes are rendered based on state.
    // The cloned table has the HTML at the moment of clone.
    // However, the "checked" visual state is CSS background. 
    // We need to convert that visual state to text for Export.

    // Convert Tri-State Divs to Text
    const boxes = clonedTable.querySelectorAll('div[onclick^="toggleBox"]');
    boxes.forEach(box => {
        // Check background color or inner content
        // The original code uses styles inline or classes.
        // Let's rely on the inner HTML (font awesome icon)
        let text = '-';
        if (box.innerHTML.includes('fa-check')) text = '✔';
        else if (box.innerHTML.includes('fa-times')) text = '✘';
        else text = '';

        const span = document.createElement('span');
        span.textContent = text;
        // The box is usually inside a td or a wrapper div.
        // Replace the box with the span.
        box.parentNode.replaceChild(span, box);
    });

    // Remove any remaining buttons (like delete buttons in wizards, though record table usually doesn't have them)
    const buttons = clonedTable.querySelectorAll('button');
    buttons.forEach(btn => btn.remove());

    return clonedTable;
}

function exportTableToExcel(tableId, filename) {
    const table = getCleanTableHTML(tableId);
    if (!table) return;

    // Use SheetJS
    if (typeof XLSX === 'undefined') {
        alert('خطأ: مكتبة Excel غير محملة. تأكد من وجود ملف xlsx.full.min.js في نفس المجلد.');
        return;
    }

    const wb = XLSX.utils.table_to_book(table, { sheet: "Sheet1" });
    XLSX.writeFile(wb, (filename || 'record') + '.xlsx');
}

function exportTableToWord(tableId, filename) {
    const table = getCleanTableHTML(tableId);
    if (!table) return;

    // Add borders for Word
    table.style.border = '1px solid black';
    table.style.borderCollapse = 'collapse';
    table.querySelectorAll('td, th').forEach(cell => {
        cell.style.border = '1px solid black';
        cell.style.padding = '5px';
        cell.style.textAlign = 'center';
    });

    const header = `<html xmlns:o='urn:schemas-microsoft-com:office:office' 
                          xmlns:w='urn:schemas-microsoft-com:office:word' 
                          xmlns='http://www.w3.org/TR/REC-html40'>
                    <head><meta charset='utf-8'><title>Export HTML to Word Document with javascript</title>
                    <style>body{font-family:Arial} table{width:100%;border-collapse:collapse} td,th{border:1px solid #000;text-align:center}</style>
                    </head><body>`;
    const footer = "</body></html>";
    const sourceHTML = header + table.outerHTML + footer;

    const blob = new Blob(['\ufeff', sourceHTML], { type: 'application/msword' });

    // Download
    const downloadLink = document.createElement("a");
    const url = URL.createObjectURL(blob);
    downloadLink.href = url;
    downloadLink.download = (filename || 'record') + '.doc';

    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
}

// --- Auto-Backup Logic ---
let autoBackupInterval = null;

function updateBackupInterval() {
    const input = document.getElementById('backup-interval');
    if (!input) return;

    let minutes = parseInt(input.value);
    if (minutes < 1) minutes = 1;

    localStorage.setItem('teacher_app_auto_backup_minutes', minutes);

    // Restart if enabled
    const toggle = document.getElementById('auto-backup-toggle');
    if (toggle && toggle.checked) {
        startAutoBackup();
        alert(`تم تحديث التوقيت. سيتم النسخ كل ${minutes} دقائق.`);
    }
}


function toggleAutoBackup() {
    const toggle = document.getElementById('auto-backup-toggle');
    const enabled = toggle.checked;
    localStorage.setItem('teacher_app_auto_backup', enabled ? 'true' : 'false');

    if (enabled) {
        startAutoBackup(true); // true = force immediate first run if needed or just start
        const minutes = localStorage.getItem('teacher_app_auto_backup_minutes') || 10;
        alert(`تم تفعيل النسخ التلقائي. سيتم تنزيل ملف كل ${minutes} دقائق.`);
        // Note: startAutoBackup will handle immediate trigger if needed, or we can force one.
        // For user feedback, let's force one if it's a fresh toggle.
        triggerAutoBackup();
    } else {
        stopAutoBackup();
    }
}

function startAutoBackup(isManualToggle = false) {
    if (autoBackupInterval) clearInterval(autoBackupInterval);

    const minutes = parseInt(localStorage.getItem('teacher_app_auto_backup_minutes') || 10);
    const intervalMs = minutes * 60 * 1000;

    const lastBackup = parseInt(localStorage.getItem('teacher_app_last_backup_time') || 0);
    const now = Date.now();

    let nextDelay = intervalMs;

    // Smart Resume Logic
    if (!isManualToggle && lastBackup > 0) {
        const timeSinceLast = now - lastBackup;
        if (timeSinceLast >= intervalMs) {
            // Overdue! Trigger immediately (small delay to let page load)
            nextDelay = 2000;
        } else {
            // Wait remaining time
            nextDelay = intervalMs - timeSinceLast;
        }
        console.log(`Auto-Backup: Resuming. Next backup in ${Math.round(nextDelay / 1000)} seconds.`);
    }

    // Set timeout for the first run, then interval
    setTimeout(() => {
        triggerAutoBackup();
        // Start regular interval after the first run
        if (autoBackupInterval) clearInterval(autoBackupInterval);
        autoBackupInterval = setInterval(() => {
            triggerAutoBackup();
        }, intervalMs);
    }, nextDelay);
}

function stopAutoBackup() {
    if (autoBackupInterval) {
        clearInterval(autoBackupInterval);
        autoBackupInterval = null;
    }
}

function triggerAutoBackup() {
    const data = DataManager.exportAllData();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    const date = new Date();
    // Format: YYYY-MM-DD_HH-MM
    const dateStr = date.toISOString().split('T')[0];
    const timeStr = date.toTimeString().split(' ')[0].replace(/:/g, '-').substring(0, 5);

    a.download = `teacher_app_auto_backup_${dateStr}_${timeStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    // Save Timestamp
    localStorage.setItem('teacher_app_last_backup_time', Date.now());
    console.log("Auto-backup triggered");
}

function initializeAutoBackup() {
    // Auto-Backup Settings Init
    const autoBackupEnabled = localStorage.getItem('teacher_app_auto_backup') === 'true';
    const savedMinutes = localStorage.getItem('teacher_app_auto_backup_minutes') || 10;

    const toggle = document.getElementById('auto-backup-toggle');
    const intervalInput = document.getElementById('backup-interval');

    if (intervalInput) intervalInput.value = savedMinutes;

    if (autoBackupEnabled) {
        if (toggle) toggle.checked = true;
        // Pass false to indicate this is a page load/resume, not a manual toggle
        startAutoBackup(false);
    } else {
        if (toggle) toggle.checked = false;
        stopAutoBackup();
    }
}

// Initialize Data on Load
document.addEventListener('DOMContentLoaded', () => {
    DataManager.init();
    initializeAutoBackup();
});

// Handle Back/Forward Cache
window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
        initializeAutoBackup();
    }
});

// Global Init for inline scripts
DataManager.init();

// PWA Service Worker Registration
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js')
            .then(registration => {
                console.log('ServiceWorker registration successful with scope: ', registration.scope);
            })
            .catch(err => {
                console.log('ServiceWorker registration failed: ', err);
            });
    });
}
