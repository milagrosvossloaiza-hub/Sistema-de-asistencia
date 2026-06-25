const bcrypt = require('bcryptjs');
const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');

const dbPath = path.resolve(__dirname, 'database.sqlite');
const schemaPath = path.resolve(__dirname, 'schema.sql');
const db = new sqlite3.Database(dbPath);

// Helper para envolver consultas en promesas
function runQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) reject(err);
      else resolve(this.lastID);
    });
  });
}

function execBlock(sql) {
  return new Promise((resolve, reject) => {
    db.exec(sql, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

async function seed() {
  console.log('Iniciando carga de datos semilla (Seed)...');

  try {
    // 1. Leer e inicializar el esquema de tablas si no existen
    console.log('Inicializando tablas a partir de schema.sql...');
    const sqlSchema = fs.readFileSync(schemaPath, 'utf8');
    await execBlock(sqlSchema);
    console.log('Tablas e índices de base de datos verificados/creados.');

    // 2. Limpiar datos existentes para evitar duplicados en reinicios de pruebas
    console.log('Limpiando datos de tablas anteriores para inicio limpio...');
    await runQuery('DELETE FROM attendances');
    await runQuery('DELETE FROM sessions');
    await runQuery('DELETE FROM enrollments');
    await runQuery('DELETE FROM subjects');
    await runQuery('DELETE FROM courses');
    await runQuery('DELETE FROM users');
    await runQuery('DELETE FROM schools');

    // 3. Insertar Escuela de Prueba
    // Coordenadas céntricas en Córdoba, Argentina
    console.log('Cargando escuela...');
    const schoolId = await runQuery(`
      INSERT INTO schools (name, latitude, longitude, radius_meters)
      VALUES (?, ?, ?, ?)
    `, ['Colegio Industrial San José', -31.420083, -64.188747, 50.0]); // 50 metros de radio de tolerancia GPS

    // 4. Crear Cuentas de Usuario Hacheadas con bcryptjs
    console.log('Cargando cuentas de usuario (Encriptando contraseñas con bcryptjs)...');
    
    // Hashear contraseñas de prueba
    const teacherPasswordHash = await bcrypt.hash('profe123', 10);
    const studentPasswordHash = await bcrypt.hash('alumno123', 10);

    // Insertar Profesor/Preceptor
    const teacherId = await runQuery(`
      INSERT INTO users (email, password_hash, role, full_name)
      VALUES (?, ?, ?, ?)
    `, ['profe@escuela.edu', teacherPasswordHash, 'teacher', 'Prof. Martín Gómez']);

    // Insertar Alumnos
    const student1Id = await runQuery(`
      INSERT INTO users (email, password_hash, role, full_name)
      VALUES (?, ?, ?, ?)
    `, ['alumno1@escuela.edu', studentPasswordHash, 'student', 'Juan Pérez']);

    const student2Id = await runQuery(`
      INSERT INTO users (email, password_hash, role, full_name)
      VALUES (?, ?, ?, ?)
    `, ['alumno2@escuela.edu', studentPasswordHash, 'student', 'Sofía Rodríguez']);

    const student3Id = await runQuery(`
      INSERT INTO users (email, password_hash, role, full_name)
      VALUES (?, ?, ?, ?)
    `, ['alumno3@escuela.edu', studentPasswordHash, 'student', 'Facundo Díaz']);

    // 5. Crear Curso
    console.log('Cargando curso y vinculando materias...');
    const courseId = await runQuery(`
      INSERT INTO courses (school_id, name)
      VALUES (?, ?)
    `, [schoolId, '5to Año A']);

    // 6. Vincular Alumnos al Curso (Matriculación)
    console.log('Inscribiendo alumnos en el curso...');
    await runQuery('INSERT INTO enrollments (student_id, course_id) VALUES (?, ?)', [student1Id, courseId]);
    await runQuery('INSERT INTO enrollments (student_id, course_id) VALUES (?, ?)', [student2Id, courseId]);
    await runQuery('INSERT INTO enrollments (student_id, course_id) VALUES (?, ?)', [student3Id, courseId]);

    // 7. Crear Materia asignada al Profesor
    await runQuery(`
      INSERT INTO subjects (course_id, name, teacher_id)
      VALUES (?, ?, ?)
    `, [courseId, 'Matemáticas', teacherId]);

    console.log('\n=======================================================');
    console.log(' 🎉 CARGA SEMILLA DE BASE DE DATOS FINALIZADA CON ÉXITO ');
    console.log('=======================================================');
    console.log('Puedes iniciar sesión con las siguientes cuentas de prueba:');
    console.log('-------------------------------------------------------');
    console.log('👨‍🏫 PROFESOR:');
    console.log('   - Correo:      profe@escuela.edu');
    console.log('   - Contraseña:  profe123');
    console.log('-------------------------------------------------------');
    console.log('👨‍🎓 ALUMNOS (Inscritos en 5to Año A - Matemáticas):');
    console.log('   - Correo:      alumno1@escuela.edu');
    console.log('   - Contraseña:  alumno123');
    console.log('');
    console.log('   - Correo:      alumno2@escuela.edu');
    console.log('   - Contraseña:  alumno123');
    console.log('');
    console.log('   - Correo:      alumno3@escuela.edu');
    console.log('   - Contraseña:  alumno123');
    console.log('=======================================================\n');

  } catch (error) {
    console.error('Error al poblar la base de datos:', error);
  } finally {
    db.close();
  }
}

seed();
