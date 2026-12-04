# React + Vite + Tailwind + ShadCN Setup Guide

## Step 1 — Prerequisites Check

Before touching a single file, confirm these are installed on your Windows machine. Open PowerShell and run:

```bash
node -v
npm -v
```

`node` must be **v18 or higher** (v20 LTS recommended). If missing, download from [nodejs.org](https://nodejs.org) and pick the LTS installer. If outdated, use [nvm-windows](https://github.com/coreybutler/nvm-windows/releases) to manage versions without reinstalling.

> **PowerShell flag note:** Some npm commands use `--` to pass template flags. On PowerShell this sometimes needs `---` (triple dash). The guide calls this out at each relevant step.

## Step 2 — Scaffold the Vite React Project

You are already inside `X:\learning-go\frontend\`. Run this from there:

```powershell
npm create vite@latest . -- --template react
```

> On PowerShell, if the above fails use: `npm create vite@latest . --- --template react`

Vite will warn the directory is not empty — choose **"Ignore files and continue"**.

This scaffolds a plain **JSX** project (not TypeScript). After it finishes:

```powershell
npm install
```

Then do a quick smoke-test:

```powershell
npm run dev
```

Open `http://localhost:5173` — you should see the default Vite + React page. Stop the server (`Ctrl+C`) before continuing.

## Step 3 — Install Tailwind CSS v4

Install Tailwind and its Vite plugin (v4 — no PostCSS config needed):

```powershell
npm install tailwindcss @tailwindcss/vite
```

Open `vite.config.js` and **replace everything** with:

```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
```

Open `src/index.css` and **replace everything** with just:

```css
@import "tailwindcss";
```

Tailwind v4 uses the CSS import instead of `@tailwind base/components/utilities`. That single line is all you need.

## Step 4 — Configure Path Alias & jsconfig.json

ShadCN requires a path alias (`@/`) and a `jsconfig.json` for editor support. The `vite.config.js` alias was already added in Step 3.

Now create `jsconfig.json` in the **project root** (same level as `package.json`):

```powershell
new-item jsconfig.json
```

Paste this content into it:

```json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@/*": ["./src/*"]
    }
  }
}
```

Also install the `@types/node` package so the `path` import in `vite.config.js` doesn't error:

```powershell
npm install -D @types/node
```

Your editor (VS Code) will now resolve `@/components/...` imports correctly across the whole project.

## Step 5 — Install & Init ShadCN

Run the ShadCN initialiser from your project root:

```powershell
npx shadcn@latest init
```

It will ask a few questions — answer like this:

| Prompt | Answer |
| --- | --- |
| Which style? | New York |
| Which base color? | Neutral |
| Use CSS variables? | Yes |

This creates `components.json` and writes `src/components/ui/` ready for components.

If it asks about TypeScript → choose **No** (you're on plain JSX).

If a component install flags a peer conflict, add `--force`:

```powershell
npx shadcn@latest add button --force
```

Install a few starter components to test everything works:

```powershell
npx shadcn@latest add button card badge
```

> ShadCN generates `.jsx` files automatically when it detects no TypeScript — no extra flag needed with `shadcn@latest`.

## Step 6 — Clean Up Default Files

Delete the boilerplate files Vite ships with that you won't need:

```powershell
Remove-Item src\assets\react.svg
Remove-Item src\App.css
```

Keep `src/index.css` — you already cleaned it in Step 3.

Update `index.html` — change the `<title>` to your app name:

```html
<title>MyApp</title>
```

Replace `src/App.jsx` with a minimal stub so the project still runs:

```jsx
export default function App() {
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
      <h1 className="text-3xl font-bold">Hello World</h1>
    </div>
  )
}
```

Replace `src/main.jsx` with a clean version:

```jsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
)
```

Run `npm run dev` again — if you see **Hello World** styled by Tailwind, the base is working.

## Step 7 — Build the Folder Structure

Create every folder in one PowerShell command from `X:\learning-go\frontend\`:

```powershell
mkdir src\_auth, src\_root, src\assets, src\components, src\config, src\context, src\features, src\hooks, src\lib, src\pages, src\services, src\types, src\utils
```

Then add a `.gitkeep` to empty folders so Git tracks them:

```powershell
Get-ChildItem -Path src -Recurse -Directory | Where-Object { (Get-ChildItem $_.FullName).Count -eq 0 } | ForEach-Object { New-Item -Path "$($_.FullName)\.gitkeep" -ItemType File }
```

Create the entry-point files for `_auth` and `_root` layout groups:

```powershell
New-Item src\_auth\AuthLayout.jsx -ItemType File
New-Item src\_root\RootLayout.jsx -ItemType File
```

Your final `src/` tree should look like this:

```
src/
├── _auth/
│   └── AuthLayout.jsx       ← wraps Login / Register pages
├── _root/
│   └── RootLayout.jsx       ← wraps protected pages
├── assets/
├── components/
│   └── ui/                  ← shadcn auto-generates here
├── config/
├── context/
├── features/
├── hooks/
├── lib/
│   └── utils.js             ← shadcn auto-generates this
├── pages/
├── services/
├── types/
├── utils/
├── App.jsx
├── App.css                  ← deleted in Step 6
├── index.css
└── main.jsx
```

The `components/ui/` and `lib/utils.js` entries were created automatically by `shadcn init` in Step 5 — no action needed there.

## Step 8 — Verify Everything Works

Do a final end-to-end check. Update `src/App.jsx` to actually use a ShadCN component:

```jsx
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

export default function App() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center gap-4">
      <h1 className="text-4xl font-bold tracking-tight">Stack is live</h1>
      <Badge variant="outline">React + Vite + Tailwind + ShadCN</Badge>
      <Button>Click me</Button>
    </div>
  )
}
```

Run the dev server:

```powershell
npm run dev
```

Open `http://localhost:5173`. You should see:

- A heading rendered in the ShadCN `--foreground` color (not raw black)
- A `Badge` component with an outline variant
- A styled `Button`
- The page background using ShadCN's `--background` token

If the button looks unstyled (plain HTML) → Tailwind's CSS import in `index.css` is missing or the `@tailwindcss/vite` plugin was not saved to `vite.config.js` correctly. Re-check Steps 3 and 4.

If the `@/` import throws a module-not-found error → the alias in `vite.config.js` or `jsconfig.json` is wrong. Re-check Step 4.

---

**You're done.** Next step (when ready): install React Router, wire `_auth` and `_root` layouts, and connect the API endpoints.
