require('dotenv').config();
const express = require('express');
const path = require('path');
const { db } = require('./src/config/db');

const app = express();
const PORT = process.env.PORT || 3000;

// MIDDLEWARES GENERALES
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Servir archivos estáticos del Frontend
app.use(express.static(path.join(__dirname, 'public')));

// RUTAS DE LA API
const authRoutes = require('./src/routes/auth');
const attendanceRoutes = require('./src/routes/attendance');

app.use('/api/auth', authRoutes);
app.use('/api', attendanceRoutes);

// Manejo de rutas no encontradas (Fallback para PWA routing)
app.get('*', (req, res, next) => {
  // Si la petición pide JSON, responder 404 JSON, de lo contrario servir index.html
  if (req.accepts('html')) {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  } else {
    res.status(404).json({ error: 'Ruta API no encontrada.' });
  }
});

// MIDDLEWARE DE MANEJO DE ERRORES GLOBAL
app.use((err, req, res, next) => {
  console.error('Error global detectado:', err);
  res.status(500).json({ error: 'Algo salió mal en el servidor.' });
});

// INICIAR SERVIDOR
const server = app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(` SISTEMA DE ASISTENCIA ANTI-FRAUDE INICIADO CON ÉXITO `);
  console.log(` Servidor corriendo en: http://localhost:${PORT}        `);
  console.log(`=======================================================`);
});

// Manejo de cierre elegante
process.on('SIGINT', () => {
  console.log('Cerrando servidor y conexión de base de datos...');
  db.close((err) => {
    if (err) console.error(err.message);
    console.log('Conexión con SQLite cerrada.');
    process.exit(0);
  });
});
