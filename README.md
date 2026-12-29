# Atheneum Study Hub

## Download

| Platform | Download |
| --- | --- |
| Windows 10/11 (64-bit) | [**Kamimo-Setup.exe**](https://github.com/officialtanujbansal-gif/KAMIMO/releases/latest/download/Kamimo-Setup.exe) |
| Android 8.0+ | [**Kamimo.apk**](https://github.com/officialtanujbansal-gif/KAMIMO/releases/latest/download/Kamimo.apk) |

**Install notes**

- Windows: the installer is not code-signed, so SmartScreen may warn. Choose *More info* > *Run anyway*.
- Android: open the APK and allow installs from your browser when asked.
- AI features (Windows): create `%APPDATA%\Kamimo\.env` containing `GEMINI_API_KEY=your_key`, then restart the app.
- Android has no bundled server, so AI, web and music search do not work there.
- Google sign-in may not work inside the apps; use email or the local vault.

### Publishing a new version

Installed apps check the latest release when they open and offer the download.

Run the **Release apps** workflow from the Actions tab (or push a `v*` tag). To let Android updates install over an existing copy, first add the repository secrets `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD` (key alias `kamimo`):

```sh
keytool -genkeypair -keystore kamimo.jks -alias kamimo -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 kamimo.jks
```

Build the Atheneum study-management web app from the source details already provided in this conversation. Do not merely describe it—create the working app. Use Lovable's default full-stack TypeScript stack with Tailwind and shadcn/ui. Functionality: register/login/logout; dashboard with subjects, descriptions, colors and progress; subject detail pages; add YouTube videos and playlists plus Google Drive documents; embedded YouTube playback; save/resume video progress; automatically mark videos watched when completed; manually mark watched/unwatched; personal notes with edit/save; delete materials; responsive light/dark academic UI. Preserve the Atheneum terminology and intended design: sophisticated academic feel, serif headings, clean body typography, progress tracking, tabs for Videos/Documents/All, plus/add dialogs and contextual menus. Fix the concrete bugs identified in the supplied implementation: MongoDB ObjectId/string mismatches, missing GET /api/subjects/{subject_id}, incorrect frontend API URL fallback, YouTube player initialization issue, and EmailStr dependency issue. Use Lovable's supported backend/auth/database approach instead of requiring a local MongoDB server. Keep secrets server-side. Build the complete app and verify the main routes and interactions work in the preview.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://atheneum-study-buddy.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/3bea13ed-de59-43ac-8150-4ef3cfae853a).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js (v18+) and npm or Bun:

```sh
git clone <this-repository-url>
cd <repository-name>
npm install
# or: bun install
npm run dev
# or: bun run dev
```

## Deployment

### Vercel Deployment

This project is fully configured for zero-config deployment on [Vercel](https://vercel.com).

1. Import your GitHub repository into Vercel.
2. The framework preset will automatically detect **Vite**.
3. **Build Command**: `vite build` (or `bun run build`)
4. **Output Directory**: `dist/client`
5. Configure your Environment Variables in Vercel project settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_YOUTUBE_API_KEY` (optional)
   - `VITE_GOOGLE_CLIENT_ID` (optional)
   - `GEMINI_API_KEY` (optional)
6. Click **Deploy**. Single Page Application routing is handled automatically by `vercel.json`.

### GitHub & CI/CD

- Fully compatible with standard GitHub Actions.
- Ensure all environment variables are declared in `.env.example` before committing.
- Run `npm run lint` and `npm run build` to verify code quality.
