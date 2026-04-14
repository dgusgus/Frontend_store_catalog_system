// src/config/env.ts
// Valida las variables de entorno del frontend al arrancar.
// Inspirado en el patrón del backend (src/config/env.ts).
//
// USO: importar en src/main.ts ANTES de montar la app:
//   import './config/env'

const required = {
  VITE_API_URL: import.meta.env.VITE_API_URL,
  VITE_CLOUDINARY_CLOUD_NAME: import.meta.env.VITE_CLOUDINARY_CLOUD_NAME,
  VITE_CLOUDINARY_UPLOAD_PRESET: import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET,
} as const

const missing = Object.entries(required)
  .filter(([, value]) => !value)
  .map(([key]) => key)

if (missing.length > 0) {
  // En desarrollo: error visual claro en la consola
  const msg = [
    '❌  Variables de entorno del frontend faltantes:',
    ...missing.map(k => `   ${k}`),
    '',
    '   Crea un archivo .env en la raíz del proyecto frontend',
    '   copiando el contenido de .env.example',
  ].join('\n')

  console.error(msg)

  // En desarrollo muestra un overlay en pantalla para no pasar desapercibido
  if (import.meta.env.DEV) {
    document.body.innerHTML = `
      <div style="
        font-family: monospace;
        background: #1a1a1a;
        color: #ff6b6b;
        padding: 2rem;
        min-height: 100vh;
        white-space: pre;
        font-size: 14px;
      ">${msg}</div>
    `
  }
}

// Exporta los valores ya validados para usar en el resto del código
// (alternativa a import.meta.env directo, más fácil de testear)
export const env = {
  apiUrl: import.meta.env.VITE_API_URL as string,
  cloudinaryCloudName: import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string,
  cloudinaryUploadPreset: import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string,
}