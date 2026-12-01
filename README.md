# 🔋 BatteryIQ – EV Trade-In Battery Health Estimator

**Know Your Battery. Make Smarter Decisions.**

BatteryIQ is a full-stack EV battery health estimation and trade-in valuation platform designed to help automotive dealerships evaluate electric vehicle batteries, understand battery degradation, and make more informed resale and trade-in decisions.

It estimates battery State of Health (SoH), analyzes battery-related factors, generates appraisal reports, and provides battery-adjusted vehicle valuation.

live deloyement :https://battery-iq-2fvy.vercel.app/
backend live :https://battery-iq-e3es.vercel.app/

## 📸 Screenshots

### 1. Dashboard
![BatteryIQ Dashboard](screenshots/Dashboard.png.png)

### 2. Login
![Login](screenshots/login.png.png)

### 3. Vehicle Registration
![Vehicle Registration](screenshots/vehicle-registration.png.png)

### 4. New Battery Assessment
![New Assessment](screenshots/new-assessment.png.png)

### 5. Appraisal History
![Appraisal History](screenshots/appraisal-history.png.png)

### 6. Analytics
![Analytics](screenshots/analytics.png.png)

### 7. Battery Calibration
![Battery Calibration](screenshots/calibration.png.png)

---

## 🚗 Problem Statement

Electric vehicle batteries gradually lose capacity due to usage patterns, charging behavior, temperature exposure, and battery aging.

However, dealerships and used-EV buyers often lack a simple way to understand the actual condition of an EV battery.

This creates challenges such as:

- Uncertainty about battery health.
- Difficulty estimating battery degradation.
- Inaccurate EV trade-in valuations.
- Limited transparency in used-EV transactions.
- Difficulty explaining battery-related risks to customers.

## 💡 Our Solution

BatteryIQ provides a centralized platform that helps dealerships assess EV battery health and generate battery-aware trade-in valuations.

The platform follows four major steps:

**1. Ingest:** Collect vehicle information, diagnostic readings, charging data, and service history.

**2. Estimate:** Calculate battery State of Health (SoH), estimated remaining useful life, and confidence information.

**3. Explain:** Generate understandable battery assessment and appraisal reports.

**4. Price:** Estimate battery-adjusted trade-in and resale values.

---

## ✨ Key Features

### 🔐 Authentication
- User login and registration.
- Protected application access.
- Logout functionality.

### 🚘 Vehicle Registration
- Register electric vehicles.
- Store vehicle specifications.
- Maintain vehicle records.
- Track service history.

### 🔋 Battery Health Assessment
- Estimate battery State of Health (SoH).
- Analyze battery degradation factors.
- Consider vehicle age and usage information.
- Support manual diagnostic inputs.
- Import OBD diagnostic data through JSON files.
- Fetch mock telematics information.

### 🤖 AI-Powered Battery Explanation
- Generate easy-to-understand battery health explanations.
- Provide customer-friendly appraisal insights.
- Support AI-generated reports with a fallback template.

### 💰 Trade-In Valuation
- Generate battery-adjusted vehicle valuation.
- Consider battery health in appraisal decisions.
- Provide estimated resale and trade-in values.

### 📄 PDF Appraisal Reports
- Generate downloadable appraisal reports.
- Present battery health and valuation information.
- Provide structured assessment summaries.

### 📊 Analytics Dashboard
- View registered EV statistics.
- Monitor average battery health.
- Track estimated remaining battery life.
- Review appraisal activity.

### 🧪 Battery Calibration
- Evaluate predicted SoH against actual battery test readings.
- Calculate Mean Absolute Error (MAE).
- Calculate Root Mean Squared Error (RMSE).
- Calculate prediction bias.

### 🔗 Tekion ARC Integration Prototype
- Includes a mock Tekion ARC adapter.
- Demonstrates importing vehicle and service-history data.
- Provides an integration-ready backend structure.

*Note: The current Tekion integration is a mock prototype, not a live connection to Tekion ARC.*

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React.js, Vite, CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| AI | Google Gemini API |
| Authentication | JSON Web Tokens (JWT), bcryptjs |
| Reports | PDFKit |
| API Communication | REST API |
| Development | VS Code, Git, GitHub |

---

## 📂 Project Structure

```text
BatteryIQ/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── main.jsx
│   │   └── ...
│   ├── package.json
│   └── vite.config.js
│
├── backend/
│   ├── config/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── middleware/
│   ├── .env
│   ├── package.json
│   └── server.js
│
├── screenshots/
│   ├── Dashboard.png.png
│   ├── login.png.png
│   ├── vehicle-registration.png.png
│   ├── new-assessment.png.png
│   ├── appraisal-history.png.png
│   ├── analytics.png.png
│   └── calibration.png.png
│
└── README.md
```

---

## ⚙️ Installation and Setup

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- MongoDB Atlas account or a MongoDB instance
- Google Gemini API key (for AI features)

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd BatteryIQ
```

### 2. Setup Backend

```bash
cd backend
npm install
```

Create a `.env` file inside the backend folder:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.8-flash
```

Start the backend:

```bash
npm run dev
```

Backend runs at:

`http://localhost:5000`

### 3. Setup Frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at:

`http://localhost:5173`

---

## 🔬 Battery Health Estimation

BatteryIQ uses available vehicle and diagnostic information to estimate battery State of Health.

The estimation considers factors such as:

- Vehicle age.
- Odometer reading.
- Lifetime energy usage.
- Average State of Charge.
- Average battery temperature.
- DC fast-charging percentage.
- High-temperature exposure.
- Deep discharge frequency.
- Measured battery health, when available.
- Internal resistance readings, when available.

The estimator produces an estimated SoH value and supporting degradation factors.

**Important:** The current estimator is an illustrative prototype model. Its coefficients have not been validated against a representative real-world EV battery dataset. Predictions should not be treated as certified battery test results.

---

## 🧪 Calibration and Evaluation

BatteryIQ includes a calibration evaluation module to compare predicted battery health with actual battery test results.

It calculates:

- **MAE:** Mean Absolute Error.
- **RMSE:** Root Mean Squared Error.
- **Bias:** Average signed prediction error.

Real-world calibration requires verified battery test records from multiple EVs and battery conditions.

---

## 🔗 Integration Status

| Integration | Current Status |
|---|---|
| MongoDB | Connected |
| Gemini API | Implemented; availability depends on provider service |
| OBD JSON Import | Supported |
| Mock Telematics | Implemented |
| Tekion ARC | Mock adapter implemented |
| Real Fleet Battery Data | Future enhancement |

---

## 🌱 Sustainability Impact

BatteryIQ supports more transparent and informed EV resale decisions.

Potential benefits include:

- Improving trust in used-EV transactions.
- Supporting better battery-life awareness.
- Encouraging informed EV ownership decisions.
- Helping dealerships evaluate battery condition.
- Supporting EV battery reuse and lifecycle management decisions.

---

## 🚀 Future Enhancements

- Live Tekion ARC integration with authorized API access.
- Integration with real OBD and telematics providers.
- Calibration using verified battery testing datasets.
- Improved battery degradation prediction models.
- More accurate remaining useful life estimation.
- Advanced battery analytics and fleet monitoring.
- Enhanced AI-generated customer reports.

---

## ⚠️ Disclaimer

BatteryIQ is a prototype developed for demonstration and evaluation purposes.

Battery health estimates and vehicle valuations are indicative outputs, not certified battery diagnostics or guaranteed market prices. Actual battery condition should be verified through professional testing and manufacturer-approved diagnostic procedures.

---

## 👩‍💻 Developed For

**Tekion Hackathon 2026**

**Theme:** Sustainability / Green Tech for Automotive Retail

**Project:** BatteryIQ – EV Trade-In Battery Health Estimator

---

**BatteryIQ – Making EV Battery Health More Transparent.** 🔋
