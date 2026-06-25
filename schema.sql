-- Esquema de Base de Datos - Sistema de Asistencia Escolar Anti-Fraude
-- Diseñado para alta escalabilidad y optimizado con índices.
-- Compatible con SQLite (desarrollo) y PostgreSQL (producción).

-- 1. Tabla de Escuelas
CREATE TABLE IF NOT EXISTS schools (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    latitude REAL,          -- Coordenada GPS central
    longitude REAL,         -- Coordenada GPS central
    radius_meters REAL DEFAULT 30.0 -- Radio máximo de tolerancia GPS
);

-- 2. Tabla de Usuarios (Administradores, Profesores/Preceptores y Alumnos)
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'teacher', 'student')),
    full_name TEXT NOT NULL,
    device_fingerprint TEXT -- Huella digital inicial del dispositivo (opcional)
);

-- 3. Tabla de Cursos (ej. 5to Año A, 3er Año B)
CREATE TABLE IF NOT EXISTS courses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    school_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
);

-- 4. Tabla de Materias (vincula un curso, un nombre y un profesor/preceptor)
CREATE TABLE IF NOT EXISTS subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    teacher_id INTEGER NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 5. Tabla de Inscripciones (alumnos inscritos en cursos)
CREATE TABLE IF NOT EXISTS enrollments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    course_id INTEGER NOT NULL,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    UNIQUE(student_id, course_id)
);

-- 6. Tabla de Sesiones de Clase (creadas por el profesor para dar asistencia)
CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subject_id INTEGER NOT NULL,
    session_date TEXT NOT NULL,        -- Fecha YYYY-MM-DD
    qr_secret TEXT NOT NULL,           -- Secreto base para HMAC-SHA1 (TOTP)
    active INTEGER DEFAULT 1,          -- 1 = Activa (recibiendo presentes), 0 = Cerrada
    ip_address TEXT,                   -- IP pública del profesor capturada al iniciar
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

-- 7. Tabla de Asistencias (registradas por los alumnos)
CREATE TABLE IF NOT EXISTS attendances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    timestamp TEXT NOT NULL,           -- Fecha y hora exacta ISO
    ip_address TEXT,                   -- IP desde donde marcó
    device_fingerprint TEXT NOT NULL,  -- Huella digital del dispositivo del alumno
    latitude REAL,                     -- Latitud GPS enviada por el móvil
    longitude REAL,                    -- Longitud GPS enviada por el móvil
    status TEXT DEFAULT 'PRESENTE' CHECK(status IN ('PRESENTE', 'AUSENTE')),
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(session_id, student_id)     -- Un alumno solo puede marcar una vez por sesión
);

-- =========================================================================
-- ÍNDICES DE ALTO RENDIMIENTO PARA ESCALABILIDAD
-- Evitan escaneos completos de tablas (Table Scans) al realizar consultas complejas
-- =========================================================================

-- Índices en la tabla Usuarios para login rápido y consultas de rol
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- Índices en Materias para búsquedas de cursos y de materias por profesor
CREATE INDEX IF NOT EXISTS idx_subjects_teacher ON subjects(teacher_id);
CREATE INDEX IF NOT EXISTS idx_subjects_course ON subjects(course_id);

-- Índices en Inscripciones para saber rápidamente qué alumnos tiene un curso y viceversa
CREATE INDEX IF NOT EXISTS idx_enrollments_student ON enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_course ON enrollments(course_id);

-- Índices en Sesiones para encontrar la sesión activa de una materia en un día dado
CREATE INDEX IF NOT EXISTS idx_sessions_subject ON sessions(subject_id);
CREATE INDEX IF NOT EXISTS idx_sessions_active ON sessions(active);

-- Índices en Asistencias para auditorías rápidas, control de fraude por fingerprint y listados
CREATE INDEX IF NOT EXISTS idx_attendances_session ON attendances(session_id);
CREATE INDEX IF NOT EXISTS idx_attendances_student ON attendances(student_id);
CREATE INDEX IF NOT EXISTS idx_attendances_fingerprint ON attendances(device_fingerprint);
