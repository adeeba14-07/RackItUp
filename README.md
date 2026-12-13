# 🏗️ CrackSight
### See the Unseen. Secure the Structure.

**CrackSight** is an AI-powered infrastructure inspection and risk assessment platform designed to detect structural cracks, evaluate environmental conditions, and prioritize maintenance based on potential failure risks.

By combining computer vision, real-time weather intelligence, and AI-powered risk analysis, CrackSight helps engineers identify critical structural issues and make informed maintenance decisions.

<p align="center">
  <a href="https://crack-sight.vercel.app">🌐 Live Demo</a> •
  <a href="https://cracksight-7gtt.onrender.com/docs">⚙️ Backend API</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-15-black?style=for-the-badge&logo=next.js" alt="Next.js"/>
  <img src="https://img.shields.io/badge/FastAPI-005571?style=for-the-badge&logo=fastapi" alt="FastAPI"/>
  <img src="https://img.shields.io/badge/YOLOv8-Ultralytics-blue?style=for-the-badge" alt="YOLOv8"/>
  <img src="https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase"/>
  <img src="https://img.shields.io/badge/Adaption_AI-Purple?style=for-the-badge" alt="Adaption AI"/>
</p>

---

## 🚨 Problem Statement

Infrastructure such as bridges, flyovers, roads, and buildings is constantly exposed to environmental and physical stress.

Factors such as:
- Heavy rainfall and moisture.
- Extreme temperatures.
- Continuous traffic loads.
- Natural wear and tear.

can gradually weaken structural integrity.

Traditional inspection methods often require significant time, manual effort, and resources. Furthermore, identifying cracks alone is not enough. Engineers also need to understand which structural issues require immediate attention.

**The real challenge is not simply detecting a crack. It is determining how urgently it needs to be addressed.**

## 💡 Our Solution

CrackSight provides an intelligent infrastructure triage system that combines computer vision, weather information, and AI-based reasoning.

Users can upload an image or video of a structure or capture an image using their device camera.

The system processes the input through three major stages:

1. **Crack Detection:** YOLOv8 identifies visible structural cracks using an enhanced image-processing and detection pipeline.
2. **Environmental Analysis:** Real-time weather information provides additional context about environmental stressors.
3. **Risk Assessment:** A rules-based engine and Adaption AI provide risk prioritization, explanations, and recommended actions.

The final result helps users understand the severity of detected damage and prioritize inspections.

---

## ✨ Key Features

### 🔍 AI-Powered Crack Detection
- Detects structural cracks using a custom-trained YOLOv8 model.
- Uses a 9-tile overlapping detection approach.
- Applies gamma correction to improve visibility in darker regions.
- Displays detected cracks with bounding boxes.

### 🎥 Multiple Input Options
- Upload structural images.
- Upload short video clips for frame-based analysis.
- Capture images directly using a live camera.

### 🧠 Intelligent Risk Assessment
- Deterministic rules-based risk evaluation.
- Advanced AI-based analysis using a custom-trained Adaption AI model.
- Provides Low, Medium, High, and Urgent priority levels through the fast triage engine.
- Generates understandable risk explanations and recommended actions.

### 🌦️ Real-Time Weather Intelligence
- Integrates Open-Meteo weather data.
- Considers temperature, humidity, and rainfall.
- Adds environmental context to structural risk assessment.

### 📊 User Dashboard
- Secure authentication using Supabase.
- Google and email login support.
- Private scan history.
- Access to previously generated inspection results.

### 📄 Inspection Reports
- View detailed scan results.
- Access risk assessment information.
- Generate and export inspection reports.

### 📱 Responsive Interface
- Modern glassmorphism-inspired design.
- Smooth animations and interactive components.
- Optimized for desktop and mobile devices.

---

## ⚙️ System Architecture

CrackSight follows a frontend-backend architecture.

```text
                 USER
                   |
                   v
       Next.js Frontend Application
                   |
          Image / Video / Camera
                   |
                   v
           FastAPI Backend
                   |
                   v
          Image Preprocessing
          (Gamma Correction)
                   |
                   v
          9-Tile YOLOv8 Detection
                   |
                   v
          Crack Detection Results
                   |
          +--------+---------+
          |                  |
          v                  v
    Weather Analysis    Risk Assessment
     (Open-Meteo)       (Rules Engine)
          |                  |
          +--------+---------+
                   |
                   v
            Priority Result
                   |
          +--------+---------+
          |                  |
          v                  v
       Fast Triage       Advanced AI
       Assessment       (Adaption AI)
          |                  |
          +--------+---------+
                   |
                   v
          Inspection Results
                   |
                   v
           Supabase Database
                   |
                   v
             User Dashboard
```

---

## 🔬 Technical Implementation

### 1. YOLOv8 Crack Detection

CrackSight uses a custom-trained YOLOv8 model to identify cracks in structural images.

**Challenge:**

When a large image is resized to the standard model input dimensions, small cracks may lose important visual details.

**Our Approach: 9-Tile Detection**

Instead of analyzing the entire image only once, CrackSight divides it into a 3 × 3 grid.

Each tile is independently processed by the YOLOv8 model. The detected bounding boxes are then mapped back to the original image coordinates and combined.

**Detection Pipeline:**

1. Load the uploaded image.
2. Apply gamma correction using OpenCV.
3. Divide the image into nine overlapping tiles.
4. Run YOLOv8 inference on each tile.
5. Map detections to original image coordinates.
6. Merge the detection results.

This approach helps preserve smaller crack details that could otherwise be lost during image resizing.

### 2. Gamma Correction

Gamma correction is an image enhancement technique used to improve visibility in darker image regions.

CrackSight uses OpenCV's `cv2.LUT()` to apply gamma correction before crack detection.

This preprocessing step can improve the visibility of cracks in shadowed areas and low-light images.

### 3. Weather Intelligence

CrackSight integrates weather information through Open-Meteo.

Environmental parameters include:

- Temperature.
- Relative humidity.
- Rainfall.

These parameters provide additional context for understanding environmental conditions around the inspected structure.

### 4. Dual-Engine Risk Assessment

CrackSight uses two complementary approaches for risk analysis.

**Fast Triage – Rules Engine**

A deterministic rules engine evaluates available crack severity and environmental information to generate an immediate risk assessment.

It provides:
- Risk priority.
- Risk score.
- Explanation.
- Recommended action.

Priority categories:
- Low
- Medium
- High
- Urgent

**Advanced Analysis – Adaption AI**

CrackSight also incorporates a custom Adaption AI model trained for infrastructure-related risk reasoning.

The model uses structural scenarios containing crack severity and weather conditions to provide more detailed risk interpretations.

The integration uses a copy-and-open workflow because the custom LoRA adapter is not directly available through the application's API.

When users select advanced analysis, the application prepares the scan context, copies it, and opens Adaption Studio for further reasoning.

---

## 🧠 Adaption AI Integration

Rather than relying exclusively on a general-purpose language model, we explored domain-specific AI training through Adaption.

Our workflow included:

**1. Dataset Preparation**

Created a dataset containing 50+ structural scenarios involving crack severity and environmental conditions.

**2. Data Enhancement**

Used Adaption to clean and augment the dataset for improved training quality.

**3. Custom Model Training**

Trained a custom LoRA adapter using Adaption's AutoScientist workflow.

**4. Advanced Risk Reasoning**

Used the trained model to explore more detailed infrastructure risk interpretations.

The training workflow reported a **41.7% improvement in data quality**.

*Note: This figure refers to the reported data-quality improvement in the training workflow, not a measured improvement in real-world crack detection accuracy.*

---

## 🛠️ Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | Next.js 15 | User interface and application routing |
| Styling | Tailwind CSS | Responsive styling |
| Animations | Framer Motion | Interactive animations |
| Backend | FastAPI | API development and backend processing |
| Programming Language | Python 3.10 | Backend logic and image processing |
| Computer Vision | YOLOv8 | Structural crack detection |
| Image Processing | OpenCV | Gamma correction and image preprocessing |
| AI Training | Adaption AI | Custom LoRA model training |
| Database | Supabase PostgreSQL | Scan history and data storage |
| Authentication | Supabase Auth | Secure user authentication |
| Weather API | Open-Meteo | Real-time weather information |
| Frontend Deployment | Vercel | Application hosting |
| Backend Deployment | Render | API hosting |
| AI Development | OxCode Agent | Development and code assistance |

---

## 📂 Project Structure

```text
CrackSight/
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
│   │   ├── landing/
│   │   ├── login/
│   │   ├── signup/
│   │   └── dashboard/
│   │
│   ├── components/
│   ├── lib/
│   ├── public/
│   ├── tailwind.config.ts
│   └── package.json
│
├── supabase/
│   └── migrations/
│       └── 0001_scans.sql
│
├── .gitignore
└── README.md
```

---

## 🚀 Live Deployment

| Component | Deployment |
|---|---|
| Frontend | [CrackSight Live Application](https://crack-sight.vercel.app) |
| Backend | [FastAPI Backend](https://cracksight-7gtt.onrender.com/docs) |

---

## 💻 Local Installation and Setup

Follow these instructions to run CrackSight locally.

### Prerequisites

Make sure you have installed:

- Python 3.10 or later.
- Node.js and npm.
- Git.
- A Supabase account.
- Required API credentials.

### 1. Clone the Repository

```bash
git clone https://github.com/adeeba14-07/RackItUp.git

cd RackItUp
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv venv
```

Activate the environment.

**Windows:**

```bash
venv\Scripts\activate
```

**Linux / macOS:**

```bash
source venv/bin/activate
```

Install the dependencies:

```bash
pip install -r requirements.txt
```

Create a `.env` file inside the backend directory and configure the required environment variables.

Example:

```env
OPENWEATHER_API_KEY=your_api_key
```

Run the FastAPI server:

```bash
uvicorn main:app --reload
```

Backend documentation:

```text
http://127.0.0.1:8000/docs
```

### 3. Frontend Setup

Open a new terminal and navigate to the frontend directory:

```bash
cd frontend
```

Install the dependencies:

```bash
npm install
```

Create a `.env.local` file and configure the required Supabase and backend API environment variables according to the frontend configuration.

Start the development server:

```bash
npm run dev
```

Open the application:

```text
http://localhost:3000
```

---

## 🔐 Security and Data Management

CrackSight uses Supabase for authentication and database management.

Security-related implementation includes:

- Supabase authentication.
- PostgreSQL database storage.
- Row Level Security (RLS) policies.
- User-specific scan history.
- Environment variables for sensitive configuration.

**Important:** Never commit API keys, passwords, access tokens, or other sensitive credentials to a public repository.

---

## 🎯 Future Enhancements

Potential improvements for future development include:

- Real-time structural monitoring through IoT sensors.
- Crack width measurement and progression tracking.
- Historical comparison of structural damage.
- Integration with additional infrastructure datasets.
- Automated maintenance scheduling.
- Improved video analysis across multiple frames.
- Integration with professional structural inspection workflows.

---

## ⚠️ Disclaimer

CrackSight is an AI-assisted infrastructure triage and inspection support system. Its results are intended to support preliminary assessment and maintenance prioritization.

It does not replace professional structural inspections, engineering assessments, or certified safety evaluations. Structural safety decisions must be made by qualified professionals.

---

## 📜 License

This project is licensed under the **MIT License**.

See the [LICENSE](LICENSE) file for details.

---

<p align="center">
  <b>CrackSight — See the Unseen. Secure the Structure.</b>
  <br/><br/>
  <i>"Every crack tells a story before the structure does."</i>
</p>
