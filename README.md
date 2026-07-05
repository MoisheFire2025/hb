# HaxBall JS — Multiplayer P2P Soccer Simulator 🎮⚽

A high-performance, responsive, 2D physics-based soccer simulation inspired by HaxBall. It runs **100% client-side** using standard HTML5 Canvas, React, Tailwind CSS, and WebRTC (via PeerJS) for real-time peer-to-peer multiplayer matching with no backend data retention.

---

### 🚀 Instant Shared Game URL (No 403 Errors!)
To play with your friends instantly without getting a `403 Forbidden` error, use the **Public Shared App URL**:
👉 **[Play HaxBall JS Instantly!](https://ais-pre-ycrsqlqnb3cwflyioizctu-346213510826.us-east1.run.app)**

*Note: The `-dev-` URL is a private workspace sandbox. Always use the `-pre-` preview URL above to generate shareable lobby links.*

---

## 🛠️ Deployment to GitHub Pages

Since HaxBall JS is 100% client-side, deploying it to **GitHub Pages** is incredibly easy. Here is the step-by-step guide:

### Step 1: Export the Code
1. Open the AI Studio settings/export menu.
2. Click **Export to GitHub** (to create a repository instantly) or **Download ZIP**.

### Step 2: Configure your Project for GitHub Pages
If you are deploying a static Vite app to GitHub Pages, you might need to set your base repository path. 

In `vite.config.ts`, add the `base` property with your repository's name:
```typescript
export default defineConfig({
  base: '/<your-repository-name>/', // e.g., '/haxball-clone-js/'
  // other config...
});
```

### Step 3: Publish to GitHub Pages
1. Push your code to a new GitHub repository.
2. In your repository page on GitHub, go to **Settings ⚙️** > **Pages** (in the sidebar).
3. Under **Build and deployment** > **Source**, select **GitHub Actions** (or deploy from the `main` branch if you run a static build script such as `npm run build` and output to `/docs` or a deployment branch).
4. For Vite apps, using a standard GitHub Action for Vite/Static pages makes it deploy automatically on every push!

---

## 🎮 Game Controls
*   **Move Player**: `W`, `A`, `S`, `D` or `Arrow Keys`
*   **Kick Ball**: `Spacebar` (adds significant elastic impulse when in contact)
*   **Change Teams**: In the Lobby, players can click on their card to switch between **Red Team** and **Blue Team**.

---

## ⚡ Physics Engine Specifications
*   **Continuous Elastic Collision Resolution** between player-player and player-ball circles.
*   **Momentum Damping (Friction)**: Constantly applied to the ball to emulate grass resistance.
*   **Frictionless Goal Areas**: The goal lines allow the ball to enter completely, counting a goal and resetting positions.
*   **WebRTC P2P Sync**: Host functions as the authoritative clock/physics server, synchronizing state with Guests at 60 FPS using an efficient low-overhead binary serializer representation.
