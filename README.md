# MisGastos 💰

Rastreador inteligente de gastos personales con IA. Incluye perfil personal y Loppi (emprendimiento).

## Cómo publicar en Vercel (5 minutos)

### Opción A — Sin código (más fácil)

1. Entrá a **vercel.com** y creá una cuenta gratis con tu Gmail
2. En el dashboard, hacé clic en **"Add New Project"**
3. Elegí **"Deploy from your computer"** o arrastrá la carpeta
4. Subí esta carpeta completa (`misgastos`)
5. Vercel la detecta como proyecto Vite automáticamente
6. Hacé clic en **Deploy** — en 2 minutos tenés tu URL

### Opción B — Con GitHub (recomendado para actualizar fácil)

1. Creá cuenta en **github.com**
2. Creá un repositorio nuevo llamado `misgastos`
3. Subí todos estos archivos al repo
4. En **vercel.com** → "Import from GitHub" → elegí el repo
5. Deploy automático — cada vez que actualices el código se re-despliega solo

### Instalar en el celular como app

Una vez que tengas la URL de Vercel:

**Android (Chrome):**
1. Abrí la URL en Chrome
2. Menú (⋮) → "Agregar a pantalla de inicio"
3. Confirmás → queda como ícono de app

**iPhone (Safari):**
1. Abrí la URL en Safari (no Chrome)
2. Botón compartir (□↑) → "Agregar a pantalla de inicio"
3. Confirmás → queda como ícono de app

---

## Variables de entorno

La app usa la API de Anthropic para categorizar gastos. La API key está incluida en el código del artifact de Claude.ai. Si la deployás por tu cuenta, necesitás agregar tu propia key en `src/App.jsx`.

## Tecnologías

- React 18 + Vite
- Recharts (gráficos)
- Anthropic Claude API (categorización IA)
- PWA (instalable en celular)
- localStorage (datos guardados en el dispositivo)
