<div align="center">

# ⚡ ML Flow

### Build, understand, and share machine learning, visually.

A local-first visual ML workspace connected to a professional ML community.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white&style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white&style=flat-square)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white&style=flat-square)
![Electron](https://img.shields.io/badge/Electron-planned-47848F?logo=electron&logoColor=white&style=flat-square)
![Python](https://img.shields.io/badge/Python_Engine-planned-3776AB?logo=python&logoColor=white&style=flat-square)
![Supabase](https://img.shields.io/badge/Supabase-planned-3ECF8E?logo=supabase&logoColor=white&style=flat-square)
![Status](https://img.shields.io/badge/status-UI_prototype-00C8DC?style=flat-square)

</div>

---

## 📖 Table of Contents

- [What is ML Flow?](#-what-is-ml-flow)
- [Key Features](#-key-features)
- [How It Works](#-how-it-works)
- [Architecture](#-architecture)
- [Tech Stack](#-tech-stack)
- [ML Coverage](#-ml-coverage)
- [Project Structure](#-project-structure)
- [Getting Started](#-getting-started)
- [Workspace Guide](#-workspace-guide)
- [Design System](#-design-system)
- [Current Status](#-current-status)
- [Roadmap](#-roadmap)
- [Architectural Principles](#-architectural-principles)
- [Contributing](#-contributing)

---

## 🧠 What is ML Flow?

**ML Flow** is a desktop-first platform where people can **visually build ML workflows**, **learn how every step works**, and **share their projects with a community**, without ever uploading private data.

It combines three ideas into one product:

| | Pillar | What it gives you |
|---|---|---|
| 🛠️ | **Build** | A node-based canvas for EDA, preprocessing, classical ML, and deep learning pipelines |
| 📚 | **Learn** | An interactive encyclopedia, guided project wizard, architecture lab, and assessments |
| 🌐 | **Connect** | A social feed, project showcases, challenges, mentors, and a professional ML profile |

> **Core idea:** heavy ML work stays on *your* computer; identity, community, and lightweight metadata live in the cloud.

---

## ✨ Key Features

### 🧩 Visual Pipeline Builder
- Infinite **pan / zoom** canvas with grid background
- **Drag & drop** nodes from a categorized library (Dataset, Transform, Feature Engineering, Split, ML Models, Deep Learning, Evaluation, Visualization, Utility, Output)
- Draw connections by dragging from a node's output port, picking a target on canvas, or **auto-connecting to the nearest nodes**
- Smart edge direction (input → preprocessing → model → evaluation)
- Node inspector with per-node configuration (e.g. `n_estimators`, `max_depth`, `criterion`)
- Run a **single node** (with its upstream dependencies) or the **complete flow**
- Output panel with **Workflow**, **Runs**, and **Output log** tabs; resizable and full-screen
- Keyboard shortcuts: `Ctrl/⌘ + D` duplicate · `Delete` remove · `Esc` cancel connect · `Ctrl/⌘ + Enter` run flow

### 📚 Learning Studio (EDA · ML · DL)
- **36 encyclopedia cards** across three tracks, each with 7 sections: *What it is → Why it exists → How it works → When to use/avoid → Pitfalls → Try it live → Use in a real project*
- Interactive **playground** sliders with live parameter-response charts
- Stage-based **learning roadmap** with progress and locked advanced modules
- **Guided Project Builder** wizard (dataset → task → config → train → plain-English results → export to canvas)
- **Architecture Design Lab** for layer-by-layer neural network design with tensor-shape inspection
- **Assessment & Certification** quiz with a shareable certificate
- Per-topic **Community Hub** with discussions and peer pipeline solutions

### 🌐 Community Dashboard
- Three-column social dashboard: profile, feed, and discovery
- Post types: **Thought**, **Resource**, **Question**, **Project Showcase**
- Like, comment, save, and **🍴 fork a pipeline** straight into your workspace
- Feed filters: For You · Following · Global · My Country · Trending
- Weekly challenge with leaderboard, mentor matching, trending algorithms, suggested follows, and a world member map
- Weekly goals and streak tracking

### 📁 Projects & Data
- Project manager with **EDA / ML / DL** tabs, search, and creation modal
- Project detail view with stats and tabs
- Dataset hub with import flow and Kaggle integration placeholders
- Start a project directly from any dataset

### 👤 Profile & Settings
- Developer portfolio with skill matrix, stats, and achievements
- Settings for General, Appearance, Workspace, Canvas, Storage, Execution, Integrations, and Account

---

## 🔄 How It Works

```text
Create account → Create project → Import dataset → Run EDA
      → Build preprocessing pipeline → Train model → Evaluate
      → Experiment → Save locally → Create showcase
      → Publish to community → Others follow / like / comment / fork
```

```mermaid
flowchart LR
    A[📂 Dataset] --> B[🧹 Clean / Preprocess]
    B --> C[⚙️ Feature Engineering]
    C --> D[✂️ Train/Test Split]
    D --> E[🌲 Random Forest]
    D --> F[🚀 XGBoost]
    E --> G[📊 Evaluation]
    F --> H[📊 Evaluation]
```

**Execution model:** when you run a node, ML Flow resolves its upstream dependencies, orders them topologically, and executes each node in sequence, updating node status (`idle → running → success / error`) and appending to the run log and training history.

---

## 🏗️ Architecture

ML Flow is designed as **two products connected together**: a local workspace and a cloud community.

```mermaid
flowchart TB
    subgraph LOCAL["💻 LOCAL (User's computer)"]
        UI[React UI] --> EM[Electron Main]
        EM --> PY[Python ML Engine]
        EM --> DB[(SQLite)]
        PY --> FS[(Datasets · Models · Artifacts)]
    end
    subgraph CLOUD["☁️ CLOUD (Supabase)"]
        AUTH[Auth] --- PG[(PostgreSQL)]
        PG --- ST[Storage]
        PG --- RT[Realtime]
    end
    EM -. "showcase metadata only" .-> PG
```

| Stays **local** | Goes to the **cloud** |
|---|---|
| Datasets (CSV, Excel, images…) | Account, profile, avatar |
| Models & weights (`.pkl`, `.pt`, `.onnx`) | Posts, comments, likes |
| Experiments, logs, scripts | Followers, connections |
| Pipelines & project files | Project showcase metadata & thumbnails |

Publishing a showcase **never** uploads datasets, models, or private files unless the user explicitly chooses to.

---

## 🛠️ Tech Stack

### Current (implemented)

| Layer | Technology |
|---|---|
| Framework | **React** + **TypeScript** |
| Build tool | **Vite** |
| Styling | Hand-written **CSS** with design tokens (CSS custom properties) |
| Typography | **Inter** (Google Fonts) |
| Canvas | Custom engine using **Pointer Events**, CSS transforms, and **SVG Bézier** wires |
| State | React hooks (`useState`, `useMemo`, `useEffect`, `useRef`) |
| Data | Typed mock data layer (`src/config`, `src/data`) |

### Planned

| Layer | Technology | Purpose |
|---|---|---|
| Desktop shell | **Electron** | Windows/macOS app, filesystem, native dialogs, packaging |
| ML engine | **Python** (separate process) | Real execution of data, EDA, and ML nodes |
| ML libraries | `pandas` · `numpy` · `scikit-learn` · `matplotlib` · `seaborn` · `PyTorch` | Computation |
| Local DB | **SQLite** | Project, node, experiment, and run metadata |
| Cloud backend | **Supabase** (Auth, PostgreSQL, Realtime, Storage, RLS) | Community and identity |
| Security | Electron preload bridge, Row-Level Security | Isolated renderer, private data protection |

---

## 🤖 ML Coverage

ML Flow's learning tracks and node library cover the following.

### 🔎 EDA & Data Preparation (9 modules)
Missing value analysis (MCAR/MAR/MNAR, mean/median/KNN imputation) · Outlier detection (Z-score, IQR) · Distribution analysis (skewness, kurtosis, log transforms) · Uni/bi/multivariate visualization · Correlation & multicollinearity (Pearson, Spearman, VIF) · Feature encoding (One-Hot, Ordinal, Target) · Feature scaling (Standard, MinMax, Robust) · Feature engineering · Data leakage prevention

### 🌲 Classical Machine Learning (16 modules)

| Category | Algorithms & Topics |
|---|---|
| **Linear models** | Linear Regression (OLS), Ridge / Lasso / ElasticNet, Logistic Regression |
| **Instance-based** | K-Nearest Neighbors |
| **Trees & ensembles** | Decision Trees (Gini/Entropy), Random Forest, AdaBoost & Gradient Boosting, XGBoost / LightGBM / CatBoost |
| **Margin-based** | Support Vector Machines (RBF kernel) |
| **Unsupervised** | K-Means, DBSCAN, PCA |
| **Evaluation & tuning** | Cross-validation, ROC-AUC / Confusion Matrix / F1, Bias–Variance tradeoff, Grid / Random / Bayesian search |

### 🧠 Deep Learning (11 modules)
Perceptron & MLP · Activation functions (ReLU, Sigmoid, GELU, Softmax) · Backpropagation & gradient descent · CNNs (Conv2D, pooling, ResNet, VGG) · RNN / LSTM / GRU · Transformers & self-attention · Optimizers (SGD, Adam, AdamW) & LR schedules · Regularization (Dropout, BatchNorm, weight decay) · Transfer learning & fine-tuning · Autoencoders · GANs

### 🧱 Nodes in the Workspace Library
`CSV / Excel / JSON / Database input` · `Preprocess` · `Missing values` · `Feature builder` · `Train/Test Split` · `Random Forest` · `XGBoost` · `SVM` · `Neural Network` · `Conv2D Layer` · `Evaluate` · `Confusion Matrix` · `Distribution chart` · `Python step` · `Export results`

> ⚠️ **Note:** in the current prototype, node execution is **simulated** and metrics are illustrative. Real execution arrives with the Python engine (see [Roadmap](#-roadmap)).

---

## 📂 Project Structure

```text
ml-flow/
├── public/                     # Static assets (favicon, icons)
├── index.html
└── src/
    ├── App.tsx                 # Top-level navigation & state
    ├── main.tsx
    ├── index.css               # Global styles & design tokens
    │
    ├── layouts/
    │   ├── AppLayout/          # Sidebar + header shell
    │   └── KnowledgeLayout/
    │
    ├── pages/
    │   ├── Dashboard/          # Community dashboard
    │   ├── EDA/  ML/  DL/      # Learning studios
    │   ├── Projects/           # Project list + detail
    │   ├── Datasets/           # Data hub
    │   ├── Workspace/          # Visual pipeline builder
    │   ├── Profile/
    │   └── Settings/
    │
    ├── components/
    │   ├── PipelineCanvas/     # Pan/zoom canvas engine
    │   ├── CanvasNode/  Connection/  NodeLibrary/  NodeInspector/
    │   ├── OutputPanel/  TrainingHistoryTable/  ZoomControls/
    │   ├── ProjectHeader/  ProjectMenu/  ModelConfigPanel/
    │   ├── Dashboard/          # Feed, composer, challenge, mentors…
    │   ├── Learning/           # Encyclopedia, wizard, arch lab, quiz
    │   ├── Knowledge/          # Topic view & decision wizard
    │   └── Sidebar/  Header/  Modal/  DataTable/  StatCard/
    │       StatusBadge/  PageHeader/  StateComponents/
    │
    ├── config/                 # Constants, mock data, EDA/ML/DL content
    ├── data/                   # Knowledge base topics
    ├── types/                  # Shared TypeScript types
    ├── hooks/  services/  utils/   # Reserved for engine & IPC integration
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** 18+
- **npm** (or pnpm / yarn)

### Install & run

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/ml-flow.git
cd ml-flow

# 2. Install dependencies
npm install

# 3. Start the dev server
npm run dev
```

Open the URL printed in your terminal (usually `http://localhost:5173`).

### Other scripts

```bash
npm run build      # Type-check and create a production build
npm run preview    # Preview the production build locally
npm run lint       # Run ESLint
```

---

## 🧭 Workspace Guide

| Action | How |
|---|---|
| Add a node | Open a category in the left rail → click or drag a node onto the canvas |
| Move a node | Drag it anywhere on the canvas |
| Pan / zoom | Drag empty space / mouse wheel (or zoom controls) |
| Connect nodes | Drag from the **＋** output port · or use *Connect to Nearest* · or *Pick Target on Canvas* |
| Remove a connection | Click the wire |
| Configure a node | Select it to open the inspector |
| Run | **Run current node** or **Run complete flow** (`Ctrl/⌘ + Enter`) |
| Duplicate / delete | `Ctrl/⌘ + D` / `Delete` |
| Rename project | Click the project name in the header |

---

## 🎨 Design System

A dark, cyan/teal "tech" theme driven by CSS variables in `src/index.css`.

| Token | Value |
|---|---|
| Background | `#060b12` |
| Accent (cyan) | `#00c8dc` |
| Secondary (blue) | `#3b82f6` |
| Success / Warning / Error | `#34d399` / `#fbbf24` / `#f87171` |
| Font | Inter, system-ui fallback |

Reusable building blocks: `PageHeader`, `StatCard`, `StatusBadge`, `DataTable`, `Modal`, and `Empty/Loading/Error` state components.

---

## 📍 Current Status

ML Flow is currently a **high-fidelity front-end prototype**.

| Area | Status |
|---|---|
| App shell, navigation, theming | ✅ Done |
| Visual canvas (nodes, wires, pan/zoom, inspector) | ✅ Done |
| Learning Studio (EDA / ML / DL content & interactivity) | ✅ Done |
| Community dashboard UI | ✅ Done (mock data) |
| Projects, datasets, profile, settings UI | ✅ Done (mock data) |
| Pipeline execution | 🟡 Simulated |
| Persistence / project files | ⏳ Planned |
| Electron desktop shell | ⏳ Planned |
| Python ML engine | ⏳ Planned |
| Supabase auth & community backend | ⏳ Planned |

---

## 🗺️ Roadmap

- [x] **Phase 1:** Desktop-style UI foundation (layout, routing, theme)
- [x] **Phase 3:** Canvas (nodes, edges, selection, drag, zoom, pan)
- [x] **Learning layer:** EDA / ML / DL encyclopedia, wizard, quiz
- [ ] **Phase 2:** Project system: `project.json`, SQLite, create/open/save
- [ ] **Canvas upgrades:** undo/redo, minimap, multi-select, viewport persistence, connection validation
- [ ] **Phase 4:** Electron ↔ Python engine communication
- [ ] **Phase 5:** Real EDA (stats, charts, correlation)
- [ ] **Phase 6:** Real ML pipelines (preprocess → train → evaluate)
- [ ] **Phase 7:** Experiment tracking & model registry
- [ ] **Phase 8:** Neural network builder (ANN → CNN) with **visual → Python code generation**
- [ ] **Phase 9–10:** Supabase auth, profiles, feed, follows, comments
- [ ] **Phase 11:** Project showcase publishing (metadata only)
- [ ] **Phase 12:** Explore, search, communities
- [ ] **Phase 13–15:** Polish, beta, installers & auto-update
- [ ] **Future:** AI assistant, Git integration, collaboration, `.mlflow` project packages

**Intentionally *not* in scope early:** real-time collaboration, cloud training, model marketplace, distributed training, mobile app.

---

## 🧭 Architectural Principles

1. **ML computation is local by default.**
2. **Large ML files are local by default.**
3. **The cloud stores identity and social data.**
4. **Users explicitly control what they publish.**
5. **Core ML features work offline.**
6. **The UI never depends directly on Python internals.**
7. **The ML engine is independently testable.**
8. **The project format is portable.**
9. **Community features never compromise private project data.**
10. **Don't over-build cloud infrastructure before the local product works.**

---

## 🤝 Contributing

Contributions, ideas, and feedback are welcome.

1. Fork the repo
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Commit your changes: `git commit -m "Add my feature"`
4. Push and open a Pull Request

---

<div align="center">

**ML Flow:** *a place to build ML projects locally and a community to share what you build.*

Made with ❤️ by **Suyash**

</div>
