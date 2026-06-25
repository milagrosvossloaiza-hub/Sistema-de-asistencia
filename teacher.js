// 1. Proteger vista y configurar cabecera
const auth = checkAuth('teacher');
if (auth) {
  setupHeader(auth.user);
}

// Variables de Control
let activeSessionId = null;
let qrLoopInterval = null;
let rosterLoopInterval = null;
let currentRosterData = null; // Guardará el reporte actual para exportación rápida
let lastToken = "";
let qrcodeInstance = null; // Instancia de QRCodeJS

// Referencias del DOM
const subjectSelect = document.getElementById('subject-select');
const btnStartSession = document.getElementById('btn-start-session');
const selectionCard = document.getElementById('selection-card');
const qrCard = document.getElementById('qr-card');
const rosterPlaceholder = document.getElementById('roster-placeholder');
const rosterTableWrapper = document.getElementById('roster-table-wrapper');
const rosterTableBody = document.getElementById('roster-table-body');
const rosterTitle = document.getElementById('roster-title');
const rosterStats = document.getElementById('roster-stats');
const statPresentVal = document.getElementById('stat-present-val');
const statAbsentVal = document.getElementById('stat-absent-val');
const timerSec = document.getElementById('timer-sec');
const teacherNotification = document.getElementById('teacher-notification');

// Inicializar al cargar
document.addEventListener('DOMContentLoaded', () => {
  if (auth) {
    loadTeacherSubjects();
  }
});

// Cargar materias asignadas
async function loadTeacherSubjects() {
  try {
    const response = await fetch('/api/teacher/classes', {
      headers: { 'Authorization': `Bearer ${auth.token}` }
    });
    const classes = await response.json();

    if (!response.ok) throw new Error(classes.error || 'No se pudieron cargar tus clases.');

    if (classes.length === 0) {
      subjectSelect.innerHTML = '<option value="">No tienes asignaturas asignadas</option>';
      return;
    }

    subjectSelect.innerHTML = '<option value="">-- Elige un Curso / Materia --</option>';
    classes.forEach(c => {
      const option = document.createElement('option');
      option.value = c.subject_id;
      option.textContent = `${c.course_name} - ${c.subject_name}`;
      subjectSelect.appendChild(option);
    });

    // Habilitar botón de inicio al elegir materia
    subjectSelect.addEventListener('change', () => {
      btnStartSession.disabled = !subjectSelect.value;
    });

  } catch (error) {
    showNotification('error', error.message);
  }
}

// Iniciar Sesión de Asistencia
btnStartSession.addEventListener('click', async () => {
  const subjectId = subjectSelect.value;
  const selectedText = subjectSelect.options[subjectSelect.selectedIndex].text;
  showNotification('clear');

  try {
    const response = await fetch('/api/teacher/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${auth.token}`
      },
      body: JSON.stringify({ subjectId })
    });
    const data = await response.json();

    if (!response.ok) throw new Error(data.error || 'Error al iniciar la asistencia.');

    activeSessionId = data.sessionId;

    // Ajustar Layout
    qrCard.style.display = 'block';
    rosterPlaceholder.style.display = 'none';
    rosterTableWrapper.style.display = 'block';
    rosterStats.style.display = 'flex';
    rosterTitle.textContent = `Asistencia en Vivo: ${selectedText}`;

    // Deshabilitar controles de selección temporalmente
    subjectSelect.disabled = true;
    btnStartSession.disabled = true;

    // Inicializar renderizador de QR
    document.getElementById('qrcode-container').innerHTML = '';
    qrcodeInstance = new QRCode(document.getElementById('qrcode-container'), {
      text: "inicializando...",
      width: 280,
      height: 280,
      colorDark : "#0a0b10",
      colorLight : "#ffffff",
      correctLevel : QRCode.CorrectLevel.M
    });

    // Iniciar Bucles (QR cada 1s para timer, Reporte cada 4s)
    startQrTokenLoop();
    startRosterLoop();
    
    // Forzar primera carga del reporte
    updateRoster();

  } catch (error) {
    showNotification('error', error.message);
  }
});

// Bucle para actualizar y mostrar el QR dinámico (TOTP cada 8s)
function startQrTokenLoop() {
  qrLoopInterval = setInterval(async () => {
    if (!activeSessionId) return;

    try {
      const response = await fetch(`/api/teacher/session/${activeSessionId}/token`, {
        headers: { 'Authorization': `Bearer ${auth.token}` }
      });
      const data = await response.json();

      if (response.ok) {
        // Actualizar contador visual
        timerSec.textContent = data.secondsRemaining.toFixed(1);

        // Si el token cambió, redibujamos el código QR
        if (data.token !== lastToken) {
          lastToken = data.token;
          
          // El formato del QR contiene el ID de sesión y el token dinámico de 8 segundos
          const qrPayload = JSON.stringify({
            sessionId: activeSessionId,
            token: data.token
          });
          
          qrcodeInstance.clear();
          qrcodeInstance.makeCode(qrPayload);
        }
      }
    } catch (error) {
      console.error('Error al actualizar QR dinámico:', error);
    }
  }, 1000);
}

// Bucle para recargar presentes en tiempo real (cada 4s)
function startRosterLoop() {
  rosterLoopInterval = setInterval(updateRoster, 4000);
}

// Recargar el listado y actualizar estadísticas
async function updateRoster() {
  if (!activeSessionId) return;

  try {
    const response = await fetch(`/api/teacher/session/${activeSessionId}/report`, {
      headers: { 'Authorization': `Bearer ${auth.token}` }
    });
    const data = await response.json();

    if (response.ok) {
      currentRosterData = data;

      // Actualizar Metadatos y Estadísticas
      statPresentVal.textContent = data.metadata.totalPresent;
      statAbsentVal.textContent = data.metadata.totalAbsent;

      // Dibujar Roster
      rosterTableBody.innerHTML = '';
      data.roster.forEach(student => {
        const tr = document.createElement('tr');
        
        // Formatear hora de registro
        let timeStr = '-';
        if (student.timestamp) {
          const dateObj = new Date(student.timestamp);
          timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        }

        // Determinar clase del badge de estado
        const badgeClass = student.status === 'PRESENTE' ? 'badge badge-present' : 'badge badge-absent';
        
        // Huella digital abreviada
        const fpStr = student.deviceFingerprint ? `<code>${student.deviceFingerprint}</code>` : '-';

        tr.innerHTML = `
          <td><b>${student.fullName}</b></td>
          <td>${student.email}</td>
          <td><span class="${badgeClass}">${student.status}</span></td>
          <td>${timeStr}</td>
          <td>${fpStr}</td>
        `;
        rosterTableBody.appendChild(tr);
      });
    }
  } catch (error) {
    console.error('Error al cargar reporte de asistencia:', error);
  }
}

// Cerrar sesión de clase activa
document.getElementById('btn-close-session').addEventListener('click', async () => {
  if (!activeSessionId) return;
  if (!confirm('¿Estás seguro de finalizar el control de asistencia para esta clase? El QR dinámico dejará de funcionar inmediatamente.')) return;

  try {
    const response = await fetch('/api/teacher/session/close', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${auth.token}`
      },
      body: JSON.stringify({ sessionId: activeSessionId })
    });

    if (response.ok) {
      // Limpiar Intervalos
      clearInterval(qrLoopInterval);
      clearInterval(rosterLoopInterval);
      
      activeSessionId = null;

      // Resetear interfaz
      qrCard.style.display = 'none';
      rosterPlaceholder.style.display = 'block';
      rosterTableWrapper.style.display = 'none';
      rosterStats.style.display = 'none';
      rosterTitle.textContent = 'Planilla de Asistencia';

      subjectSelect.disabled = false;
      btnStartSession.disabled = false;
      
      showNotification('success', 'Sesión de asistencia cerrada y archivada correctamente.');
    } else {
      const data = await response.json();
      throw new Error(data.error || 'Error al cerrar la clase.');
    }

  } catch (error) {
    showNotification('error', error.message);
  }
});

// Exportar a Excel (CSV nativo codificado con BOM)
document.getElementById('btn-export-excel').addEventListener('click', () => {
  if (!currentRosterData) return;

  const meta = currentRosterData.metadata;
  
  // 1. Definir columnas y encabezado de asistencia
  let csvContent = `REPORTE DIARIO DE ASISTENCIA\r\n`;
  csvContent += `Fecha del Reporte:;${meta.date}\r\n`;
  csvContent += `Curso:;${meta.courseName}\r\n`;
  csvContent += `Materia:;${meta.subjectName}\r\n`;
  csvContent += `Total Alumnos Inscriptos:;${meta.totalEnrolled}\r\n`;
  csvContent += `Presentes:;${meta.totalPresent};Ausentes:;${meta.totalAbsent}\r\n\r\n`;
  
  // Tabla Cabeceras
  csvContent += `Nombre Completo del Alumno;Correo Electrónico;Estado;Hora de Registro;Dirección IP;Huella de Dispositivo (ID)\r\n`;

  // 2. Cargar filas de alumnos
  currentRosterData.roster.forEach(r => {
    let timeStr = '';
    if (r.timestamp) {
      const dateObj = new Date(r.timestamp);
      timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    }

    const name = r.fullName.replace(/;/g, ','); // Limpiar posibles delimitadores
    const email = r.email.replace(/;/g, ',');
    const ip = r.ipAddress || '';
    const fp = r.deviceFingerprint || '';

    csvContent += `"${name}";"${email}";"${r.status}";"${timeStr}";"${ip}";"${fp}"\r\n`;
  });

  // 3. Crear el Blob con codificación UTF-8 y agregar BOM (\uFEFF)
  // Esto obliga a Microsoft Excel a interpretar correctamente caracteres en español (acentos, ñ, etc.)
  const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' });
  
  // 4. Crear enlace de descarga e iniciar descarga
  const link = document.createElement('a');
  const filename = `Asistencia_${meta.courseName.replace(/\s+/g, '_')}_${meta.subjectName.replace(/\s+/g, '_')}_${meta.date}.csv`;
  
  if (navigator.msSaveBlob) { // Para navegadores IE
    navigator.msSaveBlob(blob, filename);
  } else {
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
});

// Helper de notificaciones locales
function showNotification(type, msg = '') {
  if (type === 'clear') {
    teacherNotification.style.display = 'none';
    return;
  }
  teacherNotification.className = `notification notification-${type}`;
  teacherNotification.innerHTML = type === 'success' 
    ? `✅ <b>Éxito:</b> ${msg}`
    : `⚠️ <b>Error:</b> ${msg}`;
  teacherNotification.style.display = 'block';
}
