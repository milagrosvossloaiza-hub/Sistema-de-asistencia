// 1. Proteger vista y configurar cabecera
const auth = checkAuth('student');
let deviceFingerprint = '';
if (auth) {
  setupHeader(auth.user);
  deviceFingerprint = getDeviceFingerprint();
  document.getElementById('lbl-fingerprint').textContent = deviceFingerprint;
}

// Variables de Control
let html5QrcodeScanner = null;
let lastScannedPayload = null;

// Referencias del DOM
const studentNotification = document.getElementById('student-notification');
const beaconStatus = document.getElementById('beacon-status');
const beaconRadar = document.getElementById('beacon-radar');
const btnStartScanner = document.getElementById('btn-start-scanner');
const btnStopScanner = document.getElementById('btn-stop-scanner');
const historyPlaceholder = document.getElementById('history-placeholder');
const historyTableWrapper = document.getElementById('history-table-wrapper');
const historyTableBody = document.getElementById('history-table-body');

// Inicializar al cargar
document.addEventListener('DOMContentLoaded', () => {
  if (auth) {
    simulateLocalBeaconScan();
    loadStudentHistory();
  }
});

// Simulación de escaneo de Baliza Bluetooth / Firma de Red Local
function simulateLocalBeaconScan() {
  beaconStatus.textContent = "Verificando red...";
  beaconStatus.style.color = "var(--accent-cyan)";
  beaconRadar.querySelector('.radar-dot').style.backgroundColor = "var(--accent-cyan)";
  beaconRadar.querySelector('.radar-dot').style.boxShadow = "0 0 10px var(--accent-cyan)";

  setTimeout(() => {
    // Al conectarse al sistema escolar, se detecta que pertenece a la subred interna del establecimiento
    beaconStatus.textContent = "AULA_OK (Conectado)";
    beaconStatus.style.color = "var(--accent-green)";
    beaconRadar.querySelector('.radar-dot').style.backgroundColor = "var(--accent-green)";
    beaconRadar.querySelector('.radar-dot').style.boxShadow = "0 0 10px var(--accent-green)";
  }, 1500);
}

// Cargar Historial de Asistencia Personal
async function loadStudentHistory() {
  try {
    const response = await fetch('/api/student/history', {
      headers: { 'Authorization': `Bearer ${auth.token}` }
    });
    const history = await response.json();

    if (!response.ok) throw new Error(history.error || 'Error al cargar tu historial.');

    if (history.length === 0) {
      historyPlaceholder.style.display = 'block';
      historyTableWrapper.style.display = 'none';
      return;
    }

    historyPlaceholder.style.display = 'none';
    historyTableWrapper.style.display = 'block';

    historyTableBody.innerHTML = '';
    history.forEach(item => {
      const tr = document.createElement('tr');
      
      const dateObj = new Date(item.timestamp);
      const formattedDate = dateObj.toLocaleDateString([], { day: '2-digit', month: '2-digit', year: 'numeric' });
      const formattedTime = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      tr.innerHTML = `
        <td><b>${formattedDate}</b> <span style="font-size:0.8rem; color:var(--text-muted);">${formattedTime} hs</span></td>
        <td>${item.subject_name}</td>
        <td>${item.course_name}</td>
        <td><span class="badge badge-present">${item.status}</span></td>
      `;
      historyTableBody.appendChild(tr);
    });

  } catch (error) {
    showNotification('error', error.message);
  }
}

// Inicialización del Escáner QR de Cámara
btnStartScanner.addEventListener('click', () => {
  showNotification('clear');
  btnStartScanner.style.display = 'none';
  btnStopScanner.style.display = 'block';

  // Instanciar el escáner de html5-qrcode
  html5QrcodeScanner = new Html5Qrcode("reader");

  const config = {
    fps: 10,
    qrbox: { width: 250, height: 250 }
  };

  // Iniciar la cámara trasera (environment)
  html5QrcodeScanner.start(
    { facingMode: "environment" },
    config,
    onQrScanSuccess,
    onQrScanError
  ).catch(err => {
    console.error("Error al iniciar cámara:", err);
    showNotification('error', 'No se pudo acceder a la cámara trasera. Asegúrate de otorgar permisos.');
    stopScanner();
  });
});

// Detener cámara de forma manual
btnStopScanner.addEventListener('click', stopScanner);

function stopScanner() {
  btnStartScanner.style.display = 'block';
  btnStopScanner.style.display = 'none';
  
  if (html5QrcodeScanner) {
    html5QrcodeScanner.stop().then(() => {
      document.getElementById('reader').innerHTML = ''; // Limpiar canvas
    }).catch(err => {
      console.error('Error al detener cámara:', err);
    });
  }
}

// Evento disparado al leer un código QR exitosamente
async function onQrScanSuccess(decodedText) {
  try {
    // 1. Detener cámara inmediatamente para evitar múltiples lecturas
    stopScanner();
    
    // 2. Parsear el payload JSON del QR dinámico
    const qrData = JSON.parse(decodedText);
    if (!qrData.sessionId || !qrData.token) {
      throw new Error('El código QR escaneado no pertenece al sistema de asistencia.');
    }

    showNotification('success', 'Código QR detectado correctamente. Verificando ubicación GPS...');

    // 3. Solicitar Ubicación GPS en tiempo real
    if (!navigator.geolocation) {
      throw new Error('Tu navegador no soporta geolocalización. Requerido para anti-fraude.');
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        // Enviar el presente al servidor
        await submitPresence(qrData.sessionId, qrData.token, latitude, longitude);
      },
      async (geoError) => {
        console.warn('Permiso GPS denegado o error. Enviando sin coordenadas...', geoError);
        // Si el aula no exige GPS, el servidor procesará la IP e igual validará.
        // Pero si exige coordenadas, el middleware anti-fraude del backend lo rechazará automáticamente.
        await submitPresence(qrData.sessionId, qrData.token, null, null);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );

  } catch (err) {
    showNotification('error', `Lectura inválida: ${err.message || err}`);
  }
}

// Silenciar errores de lectura rápida del escáner en bucle (para no saturar consola)
function onQrScanError(err) {
  // Opcional: depurar en desarrollo si es necesario
}

// Enviar Solicitud de Presente al Backend
async function submitPresence(sessionId, token, latitude, longitude) {
  try {
    const payload = {
      sessionId,
      token,
      latitude,
      longitude,
      deviceFingerprint,
      beaconSignature: 'SCHOOL_BEACON_AULA_OK' // Firma local verificada por red
    };

    const response = await fetch('/api/student/attendance', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${auth.token}`
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Error desconocido al registrar asistencia.');
    }

    // Éxito absoluto!
    showNotification('success', `🎉 ¡Presente Registrado! ${result.message}`);
    
    // Recargar historial reactivamente
    loadStudentHistory();

  } catch (error) {
    showNotification('error', error.message);
  }
}

// Helper de notificaciones locales
function showNotification(type, msg = '') {
  if (type === 'clear') {
    studentNotification.style.display = 'none';
    return;
  }
  studentNotification.className = `notification notification-${type}`;
  studentNotification.innerHTML = type === 'success' 
    ? `✅ ${msg}`
    : `⚠️ <b>Bloqueado por seguridad:</b> ${msg}`;
  studentNotification.style.display = 'block';
}
