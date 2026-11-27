
import { useState } from "react";
import "./App.css";

type Farmer = {
  name: string;
  phone: string;
  state: string;
};

function App() {
  const [language, setLanguage] = useState<"te" | "en">("te");
  const [message, setMessage] = useState("");
  const [selectedAction, setSelectedAction] = useState("diary");

  const telugu = language === "te";

  const examples = [
    {
      id: "diary",
      icon: "🌱",
      title: telugu ? "వ్యవసాయ పనులు" : "Farm activities",
      description: telugu
        ? "ఈరోజు మా పత్తి చేనుకు ఎరువులు చల్లాను"
        : "I applied fertilizer to my cotton field today.",
    },
    {
      id: "expense",
      icon: "💰",
      title: telugu ? "ఖర్చులు నమోదు" : "Record expenses",
      description: telugu
        ? "ఎరువుల కోసం 1500 రూపాయలు ఖర్చయ్యాయి"
        : "I spent 1500 rupees on fertilizer.",
    },
    {
      id: "reminder",
      icon: "🔔",
      title: telugu ? "రిమైండర్లు" : "Reminders",
      description: telugu
        ? "మూడు రోజుల తర్వాత పంటను చూడాలని గుర్తు చేయి"
        : "Remind me to check the crop after three days.",
    },
  ];

  const [farmer, setFarmer] = useState<Farmer | null>(() => {
  try {
    const saved = localStorage.getItem("raithuFarmer");
    return saved ? JSON.parse(saved) as Farmer : null;
  } catch {
    return null;
  }
});

const [farmerName, setFarmerName] = useState("");
const [phone, setPhone] = useState("");
const [farmerState, setFarmerState] = useState("Andhra Pradesh");

  const activeExample =
    examples.find((item) => item.id === selectedAction) ?? examples[0];

  if (!farmer) {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">🌾</div>

        <p className="eyebrow">WELCOME TO</p>
        <h1>Raithu Sahaaya</h1>

        <p className="auth-subtitle">
          {language === "te"
            ? "మీ వ్యవసాయానికి మీ మాటల్లోనే సహాయం."
            : "Your farming companion, in your own language."}
        </p>

        <div className="language-choice">
          <button
            type="button"
            className={language === "te" ? "active-language" : ""}
            onClick={() => setLanguage("te")}
          >
            తెలుగు
          </button>

          <button
            type="button"
            className={language === "en" ? "active-language" : ""}
            onClick={() => setLanguage("en")}
          >
            English
          </button>
        </div>

        <h2>{language === "te" ? "రైతు వివరాలు" : "Farmer Registration"}</h2>

        <p className="form-description">
          {language === "te"
            ? "మీ వివరాలను నమోదు చేసి ప్రారంభించండి."
            : "Enter your details to get started."}
        </p>

        <form
          onSubmit={(event) => {
            event.preventDefault();

            const newFarmer = {
              name: farmerName.trim(),
              phone: phone.trim(),
              state: farmerState,
            };

            localStorage.setItem("raithuFarmer", JSON.stringify(newFarmer));
            setFarmer(newFarmer);
          }}
        >
          <label htmlFor="farmer-name">
            {language === "te" ? "మీ పేరు" : "Your name"}
          </label>
          <input
            id="farmer-name"
            type="text"
            placeholder={language === "te" ? "మీ పేరు నమోదు చేయండి" : "Enter your name"}
            value={farmerName}
            onChange={(event) => setFarmerName(event.target.value)}
            required
          />

          <label htmlFor="farmer-phone">
            {language === "te" ? "మొబైల్ నంబర్" : "Mobile number"}
          </label>
          <input
            id="farmer-phone"
            type="tel"
            inputMode="numeric"
            pattern="[0-9]{10}"
            maxLength={10}
            placeholder="10-digit mobile number"
            value={phone}
            onChange={(event) => setPhone(event.target.value.replace(/\D/g, ""))}
            required
          />

          <label htmlFor="farmer-state">
            {language === "te" ? "మీ రాష్ట్రం" : "Your state"}
          </label>
          <select
            id="farmer-state"
            value={farmerState}
            onChange={(event) => setFarmerState(event.target.value)}
          >
            <option value="Andhra Pradesh">Andhra Pradesh</option>
            <option value="Telangana">Telangana</option>
          </select>

          <button className="register-button" type="submit">
            {language === "te" ? "ప్రారంభించండి →" : "Get Started →"}
          </button>
        </form>

        <p className="privacy-note">
          🌱 Your profile is saved on this device for this prototype.
        </p>
      </div>
    </main>
  );
}

  return (
    <main className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">🌾</div>
          <div>
            <h1>Raithu Sahaaya</h1>
            <p>{telugu ? "రైతు సహాయ" : "Your farming companion"}</p>
          </div>
        </div>

        <button
          className="language-button"
          onClick={() => setLanguage(telugu ? "en" : "te")}
        >
          {telugu ? "English" : "తెలుగు"}
        </button>
      </header>

      <section className="welcome">
        <div>
          <p className="eyebrow">
            {telugu ? "మీ వ్యవసాయ సహాయకుడు" : "YOUR FARMING COMPANION"}
          </p>
          <h2>
            
          {telugu
            ? `నమస్కారం ${farmer?.name || "రైతన్నా"}! 👋`
            : `Welcome, ${farmer?.name || "Farmer"}! 👋`}

          </h2>
          <p className="welcome-text">
            {telugu
              ? "మీ వ్యవసాయ పనులు, ఖర్చులు, గుర్తింపులను మీ మాటల్లోనే నమోదు చేసుకోండి."
              : "Manage your farm activities, expenses and reminders simply by speaking."}
          </p>
        </div>
        <div className="welcome-illustration">🌾</div>
      </section>

      <section className="voice-card">
        <p className="eyebrow">
          {telugu ? "వాయిస్ అసిస్టెంట్" : "VOICE ASSISTANT"}
        </p>
        <h2>
          {telugu
            ? "ఈరోజు మీకు నేను ఎలా సహాయం చేయగలను?"
            : "How can I help you today?"}
        </h2>
        <p className="voice-description">
          {telugu
            ? "మైక్రోఫోన్ సదుపాయం త్వరలో అందుబాటులో ఉంటుంది."
            : "Microphone support is coming in the next step."}
        </p>

        <div className="mic-circle" aria-hidden="true">
          🎙️
        </div>
        <p className="mic-label">
          {telugu ? "వాయిస్ ఇన్‌పుట్ త్వరలో" : "Voice input coming soon"}
        </p>

        <div className="transcript">
          <label htmlFor="speech">
            {telugu ? "మీ మాటలు ఇక్కడ కనిపిస్తాయి" : "Your speech will appear here"}
          </label>
          <textarea
            id="speech"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={
              telugu
                ? "లేదా ఇక్కడ మీ మాటలను టైప్ చేయండి..."
                : "Or type what you want to say..."
            }
          />
        </div>
      </section>

      <section className="actions-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{telugu ? "త్వరిత సేవలు" : "QUICK ACTIONS"}</p>
            <h2>{telugu ? "మీ వ్యవసాయం" : "Your farming tools"}</h2>
          </div>
        </div>

        <div className="action-grid">
          {examples.map((item) => (
            <button
              key={item.id}
              className={`action-card ${
                selectedAction === item.id ? "selected" : ""
              }`}
              onClick={() => {
                setSelectedAction(item.id);
                setMessage(item.description);
              }}
            >
              <span className="action-icon">{item.icon}</span>
              <strong>{item.title}</strong>
              <span className="action-arrow">→</span>
            </button>
          ))}
        </div>

        <div className="example-box">
          <p className="eyebrow">
            {telugu ? "ఉదాహరణ మాటలు" : "TRY SAYING"}
          </p>
          <p>{activeExample.description}</p>
          <button
            className="text-button"
            onClick={() => setMessage(activeExample.description)}
          >
            {telugu ? "ఎంచుకోండి" : "Use this example"} →
          </button>
        </div>
      </section>

      <footer>
        <span>🌱 Raithu Sahaaya</span>
        <span>{telugu ? "రైతుల కోసం ప్రేమతో తయారు చేయబడింది" : "Made with care for farmers"}</span>
      </footer>
    </main>
  );
}

export default App;
