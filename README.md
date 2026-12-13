# 🏗️ CrackSight
### See the Unseen. Secure the Structure.

**CrackSight** is an AI-powered infrastructure inspection and risk assessment platform that detects structural cracks, analyzes environmental conditions, and prioritizes potential structural risks.

Combining computer vision, real-time weather intelligence, and AI-powered reasoning, CrackSight transforms structural inspection into an intelligent, data-driven process.

**The goal is simple: Detect early. Assess intelligently. Prioritize effectively.**

---

### 🚀 Live Application

- **Live Demo:** https://crack-sight.vercel.app
- **Backend API:** https://cracksight-7gtt.onrender.com/docs

### 🛠️ Built With

![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js)
![Python](https://img.shields.io/badge/Python-3.10-blue?style=flat-square&logo=python)
![FastAPI](https://img.shields.io/badge/FastAPI-005571?style=flat-square&logo=fastapi)
![YOLOv8](https://img.shields.io/badge/YOLOv8-Ultralytics-purple?style=flat-square)
![Supabase](https://img.shields.io/badge/Supabase-Database-3ECF8E?style=flat-square&logo=supabase)
![OpenCV](https://img.shields.io/badge/OpenCV-Computer_Vision-green?style=flat-square&logo=opencv)

---

## 🚨 The Problem

Bridges, flyovers, roads, and buildings are continuously exposed to environmental and physical stress.

Factors such as heavy rainfall, moisture, extreme temperatures, and continuous traffic can gradually contribute to structural deterioration.

Traditional inspection methods often involve manual effort, significant time, and considerable resources.

However, detecting a crack is only the first step.

**The real question is: Which structural issue needs attention first?**

CrackSight addresses this challenge by combining crack detection with environmental analysis and intelligent risk prioritization.

## 💡 Our Solution

CrackSight provides an AI-powered infrastructure triage platform that allows users to inspect structures through images, videos, or live camera capture.

The system combines three major capabilities:

- **Computer Vision:** Detects structural cracks using a custom-trained YOLOv8 model.
- **Environmental Intelligence:** Retrieves real-time weather information using Open-Meteo.
- **Intelligent Risk Assessment:** Combines crack information and environmental context using a deterministic rules engine and Adaption AI.

The result is a prioritized inspection assessment with an understandable explanation and recommended action.

---

## ✨ Key Features

**🔍 AI-Powered Crack Detection**
- Custom-trained YOLOv8 model.
- 9-tile image detection approach.
- Gamma correction for improved visibility.
- Bounding-box visualization of detected cracks.

**📷 Multiple Inspection Methods**
- Image upload.
- Video upload with first-frame extraction.
- Live camera capture.

**🧠 Dual-Engine Risk Assessment**
- Instant rules-based risk evaluation.
- Advanced AI-assisted risk reasoning.
- Four priority categories: Low, Medium, High, and Urgent.
- Risk explanations and recommended actions.

**🌦️ Real-Time Weather Intelligence**
- Open-Meteo integration.
- Temperature analysis.
- Humidity information.
- Rainfall information.

**📊 User Dashboard**
- Supabase authentication.
- Google and email login.
- Private inspection history.
- Saved scan information.

**📄 Inspection Reports**
- Detailed inspection results.
- Risk assessment summaries.
- Report viewing and export.

**📱 Responsive Interface**
- Modern glassmorphism-inspired UI.
- Smooth Framer Motion animations.
- Mobile and desktop compatibility.

---

## ⚙️ System Architecture

CrackSight follows a modular frontend-backend architecture. Each component performs a specific responsibility, from collecting structural images to generating the final risk assessment.

The complete workflow is illustrated below:

```mermaid
flowchart TD
    A(["👤 USER"]) --> B["Next.js 15 Frontend"]

    B --> C{"Input Collection"}

    C --> D["Image Upload"]
    C --> E["Video Upload"]
    C --> F["Live Camera Capture"]

    D --> G["FastAPI Backend"]
    E --> G
    F --> G

    G --> H["Frame Extraction / Image Loading"]

    H --> I["OpenCV Image Preprocessing<br/>Gamma Correction"]

    I --> J["9-Tile Image Division"]

    J --> K["Custom YOLOv8 Model"]

    K --> L["Merge Bounding Boxes"]

    L --> M["Crack Detection Results"]

    M --> N["Open-Meteo Weather Analysis"]
    M --> O["Rules-Based Risk Engine"]

    N --> P["Environmental Context"]
    O --> Q["Risk Evaluation"]

    P --> R["Combined Risk Assessment"]
    Q --> R

    R --> S["Priority Classification<br/>Low | Medium | High | Urgent"]

    S --> T["Fast Triage Results"]

    T -.-> U["Advanced AI Analysis<br/>Adaption Studio"]

    T --> V["Inspection Results"]
    U -.-> V

    V --> W["Next.js Dashboard"]

    W <--> X[("Supabase<br/>Authentication & Database")]

    V --> Y["Inspection Reports"]

    style A fill:#dbeafe,stroke:#2563eb,color:#111827
    style B fill:#dbeafe,stroke:#2563eb,color:#111827
    style G fill:#dcfce7,stroke:#16a34a,color:#111827
    style K fill:#ede9fe,stroke:#7c3aed,color:#111827
    style O fill:#fef3c7,stroke:#d97706,color:#111827
    style U fill:#f3e8ff,stroke:#9333ea,color:#111827
    style X fill:#ccfbf1,stroke:#0f766e,color:#111827
```

---

## 🔬 How It Works

### 01. Input Collection

The user provides a structural image through one of three options:

- Upload an image.
- Upload a video.
- Capture an image using the live camera.

For video uploads, the first frame is extracted and passed for analysis.

### 02. Image Preprocessing

The FastAPI backend receives the image and prepares it for detection.

OpenCV gamma correction is applied to improve the visibility of darker image regions.

### 03. 9-Tile YOLOv8 Detection

A standard object detection model may miss smaller cracks when a large image is resized.

To address this, CrackSight uses a 3 × 3 image division approach.

The process:

1. Divide the image into nine overlapping tiles.
2. Run YOLOv8 detection independently on each tile.
3. Map detected bounding boxes back to the original image coordinates.
4. Merge the detection results.

This approach helps preserve smaller crack details during image analysis.

### 04. Environmental Analysis

CrackSight retrieves weather information through the Open-Meteo API.

The environmental parameters include:

- Temperature.
- Relative humidity.
- Rainfall.

These values provide additional context when evaluating the inspected structure.

### 05. Risk Assessment

The rules engine evaluates the available crack detection and weather information.

It generates a risk score, priority classification, explanation, and recommended action.

The system provides four priority levels:

- **LOW:** Lower-priority inspection.
- **MEDIUM:** Requires monitoring and attention.
- **HIGH:** Requires prompt professional inspection.
- **URGENT:** Requires immediate professional attention.

### 06. Advanced AI Analysis

For deeper analysis, CrackSight integrates a custom Adaption AI model.

The application prepares the inspection context and provides a one-click copy workflow that opens Adaption Studio for advanced reasoning.

### 07. Results and Report Generation

The final inspection information is presented through the dashboard.

Users can view their assessment, access previous scans, and generate inspection reports.

---

## 🧠 Advanced AI: Adaption Integration

CrackSight incorporates Adaption AI to explore domain-specific reasoning for infrastructure risk assessment.

Instead of relying exclusively on a general-purpose language model, we developed a custom training workflow focused on structural scenarios.

**Dataset Preparation**

Created a dataset containing 50+ structural scenarios involving crack severity and environmental conditions.

**Data Enhancement**

Used Adaption to clean and augment the dataset.

**Custom Model Training**

Trained a custom LoRA adapter through Adaption's AutoScientist workflow.

**Advanced Reasoning**

Used the trained model to explore detailed infrastructure risk interpretations.

The training workflow reported a **41.7% improvement in data quality**.

*Note: This figure represents the reported data-quality improvement, not real-world crack detection accuracy.*

**Integration Approach**

Since the custom LoRA adapter is not directly API-callable in the current implementation, CrackSight uses a copy-and-open workflow.

When the user selects advanced analysis:

1. The application prepares the scan context.
2. The context is copied to the clipboard.
3. Adaption Studio opens.
4. The user can submit the context for advanced AI reasoning.

---

## 🔧 Technical Highlights

| Technology | Implementation |
|---|---|
| YOLOv8 | Custom-trained structural crack detection |
| OpenCV | Image preprocessing and gamma correction |
| 9-Tile Sweep | Detection across smaller overlapping image regions |
| FastAPI | Backend API and processing pipeline |
| Open-Meteo | Real-time weather integration |
| Rules Engine | Deterministic risk prioritization |
| Adaption AI | Custom LoRA training and advanced reasoning |
| Supabase | Authentication and PostgreSQL storage |

---

## 💻 Technology Stack

**Frontend**
- Next.js 15
- TypeScript
- Tailwind CSS
- Framer Motion

**Backend**
- Python 3.10
- FastAPI
- OpenCV
- Ultralytics YOLOv8

**Artificial Intelligence**
- YOLOv8
- Adaption AI
- AutoScientist
- Custom LoRA Adapter

**Database and Authentication**
- Supabase
- PostgreSQL
- Supabase Auth
- Row Level Security

**External Services**
- Open-Meteo Weather API

**Deployment**
- Vercel
- Render

**Development**
- OxCode Agent

---

## 📁 Project Structure

```text
RackItUp/
│
├── .github/
│
├── backend/
│   ├── main.py
│   ├── integration.py
│   ├── rules.py
│   ├── requirements.txt
│   │
│   └── vision/
│       ├── detect.py
│       └── best.pt
│
├── frontend/
│   ├── app/
│   ├── components/
│   ├── lib/
│   ├── public/
│   └── package.json
│
├── cracksight-landing/
│
├── supabase/
│   └── migrations/
│       └── 0001_scans.sql
│
├── .gitignore
└── README.md
```

---

## 🚀 Running Locally

### Prerequisites

Make sure you have installed:

- Python 3.10+
- Node.js and npm
- Git
- Supabase account

### 1. Clone the Repository

```bash
git clone https://github.com/adeeba14-07/RackItUp.git

cd RackItUp
```

### 2. Backend Setup

```bash
cd backend

python -m venv venv
```

Activate the virtual environment.

**Windows:**

```bash
venv\Scripts\activate
```

**Linux / macOS:**

```bash
source venv/bin/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Configure the required environment variables in a `.env` file according to the backend integrations.

Start the backend:

```bash
uvicorn main:app --reload
```

Backend API documentation:

`http://127.0.0.1:8000/docs`

### 3. Frontend Setup

Open a new terminal:

```bash
cd frontend

npm install
```

Create a `.env.local` file containing the required Supabase and backend API configuration.

Start the development server:

```bash
npm run dev
```

Open:

`http://localhost:3000`

---

## 🔐 Security

CrackSight uses Supabase for authentication and database management.

Security measures include:

- Supabase authentication.
- PostgreSQL database storage.
- Row Level Security policies.
- User-specific inspection history.
- Environment variables for sensitive credentials.

**Never commit API keys, passwords, or private credentials to the repository.**

---

## 🔮 Future Enhancements

- Continuous structural health monitoring using IoT sensors.
- Crack width measurement and progression tracking.
- Multi-frame video analysis.
- Historical damage comparison.
- Automated maintenance scheduling.
- Integration with additional infrastructure datasets.
- Enhanced AI-based structural risk prediction.

---

## ⚠️ Disclaimer

CrackSight is an AI-assisted infrastructure inspection and triage platform intended to support preliminary assessments and maintenance prioritization.

It does not replace certified structural inspections, professional engineering evaluations, or official safety assessments.

All critical infrastructure safety decisions must be verified by qualified professionals.

---

## 👥 Meet the Team

**Built with dedication during the Rack It Up 2026 – 48-Hour Hackathon.**

| Team Member | Role |
|---|---|
| **Fokaiha Areeb** | Frontend Development, Integration & Deployment |
| **Adeeba** | Adaption AI Training & Data Science |
| **Azzam** | YOLOv8 Vision Model & Backend |
| **Team Lead** | System Architecture & Rules Engine |

---

## 📜 License

This project is licensed under the MIT License.

See the [LICENSE](LICENSE) file for details.

---

<p align="center">
  **CrackSight — See the Unseen. Secure the Structure.**
  
  *Every crack tells a story before the structure does.*
</p>
