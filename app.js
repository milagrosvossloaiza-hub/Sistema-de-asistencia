/**
 * Lógica compartida del Frontend, PWA y Huella Digital (Fingerprint)
 */

// 1. Generador de Huella Digital de Dispositivo (Fingerprinting)
// Utiliza una firma mixta basada en metadatos del navegador y persistencia local para infalibilidad
function getDeviceFingerprint() {
  let fp = localStorage.getItem('device_fingerprint');
  if (fp) {
    return fp;
  }

  // Capturar atributos únicos del hardware y del navegador
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
  let webglInfo = '';
  if (gl) {
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    webglInfo = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_PROVIDER) : '';
  }

  const components = [
    navigator.userAgent,
    navigator.language,
    window.screen.width,
    window.screen.height,
    window.screen.colorDepth,
    new Date().getTimezoneOffset(),
    navigator.hardwareConcurrency || 4,
    webglInfo
  ];

  const rawString = components.join('@@');

  // Algoritmo Hash DJB2 (muy veloz y de baja colisión)
  let hash = 5381;
  for (let i = 0; i < rawString.length; i++) {
    hash = ((hash << 5) + hash) + rawString.charCodeAt(i);
  }

  // Convertir a cadena hexadecimal positiva de 8 caracteres
  const hexHash = Math.abs(hash).toString(16).padStart(8, '0');
  
  // Guardar de forma persistente en el navegador del alumno
  localStorage.setItem('device_fingerprint', hexHash);
  return hexHash;
}

// 2. Verificar Autenticación en las Vistas Protegidas
function checkAuth(requiredRole) {
  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user'));

  if (!token || !user) {
    logout();
    return null;
  }

  if (requiredRole && user.role !== requiredRole) {
    // Si tiene otro rol, enviarlo a su portal correcto
    if (user.role === 'teacher') {
      window.location.href = '/teacher.html';
    } else {
      window.location.href = '/student.html';
    }
    return null;
  }

  return { token, user };
}

// 3. Cerrar Sesión de Usuario
function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/';
}

// 4. Inyectar datos en la cabecera de las vistas
function setupHeader(user) {
  const container = document.querySelector('.app-container');
  if (!container) return;

  const headerHtml = `
    <div class="header">
      <div class="logo">🛡️ Control<span>Asist</span></div>
      <div style="display: flex; align-items: center; gap: 1rem;">
        <span style="font-size: 0.9rem; color: var(--text-muted);">
          Conectado: <b style="color: var(--text-main);">${user.fullName}</b> (${user.role === 'teacher' ? 'Profesor' : 'Alumno'})
        </span>
        <button class="btn-logout" onclick="logout()">Cerrar Sesión</button>
      </div>
    </div>
  `;
  container.insertAdjacentHTML('afterbegin', headerHtml);
}
