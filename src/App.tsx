import { analyseVoiceMessage } from "./voiceIntelligence";
import {
  useRef,
  useState,
  type FormEvent,
} from "react";
import "./App.css";

// -------------------------------------
// TYPES
// -------------------------------------

type Farmer = {
  name: string;
  phone: string;
  state: string;
};

type Language = "te" | "en";

type RecordType = "diary" | "expense" | "reminder";

type FarmRecord = {
  id: string;
  type: RecordType;
  title: string;
  details: string;
  date: string;
  amount?: number;
  reminderDate?: string;
};

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult:
    | ((event: {
        results: ArrayLike<
          ArrayLike<{ transcript: string }>
        >;
      }) => void)
    | null;
  onerror:
    | ((event: { error: string }) => void)
    | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

// -------------------------------------
// HELPER
// -------------------------------------

function getTodayDate() {
  const today = new Date();
  const offset = today.getTimezoneOffset() * 60000;

  return new Date(today.getTime() - offset)
    .toISOString()
    .slice(0, 10);
}

// -------------------------------------
// MAIN APP
// -------------------------------------

function App() {
  // LANGUAGE

  const [language, setLanguage] = useState<Language>("te");

  const telugu = language === "te";

  // FARMER PROFILE

  const [farmer, setFarmer] = useState<Farmer | null>(() => {
    try {
      const saved = localStorage.getItem("raithuFarmer");

      return saved
        ? (JSON.parse(saved) as Farmer)
        : null;
    } catch {
      return null;
    }
  });

  const [farmerName, setFarmerName] = useState("");
  const [phone, setPhone] = useState("");
  const [farmerState, setFarmerState] = useState(
    "Andhra Pradesh"
  );

  // FARM RECORDS

  const [records, setRecords] = useState<FarmRecord[]>(() => {
    try {
      const saved = localStorage.getItem("raithuRecords");

      if (!saved) return [];

      const parsed: unknown = JSON.parse(saved);

      return Array.isArray(parsed) ? parsed as FarmRecord[] : [];
    } catch {
      return [];
    }
  });

  const [expenseAmount, setExpenseAmount] = useState("");
  const [reminderDate, setReminderDate] = useState("");
  const [saveMessage, setSaveMessage] = useState("");

  // VOICE ASSISTANT

  const [message, setMessage] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState("");

  const recognitionRef =
    useRef<SpeechRecognitionLike | null>(null);

  // QUICK ACTION

  const [selectedAction, setSelectedAction] =
    useState<RecordType>("diary");

  // -------------------------------------
  // QUICK ACTION EXAMPLES
  // -------------------------------------

  const examples = [
    {
      id: "diary",
      icon: "🌱",
      title: telugu ? "పంట వివరాలు" : "Farm Activity",
      description: telugu
        ? "ఈరోజు పత్తి చేనుకు ఎరువులు చల్లాను"
        : "I applied fertilizer to my cotton field today.",
      action: "diary" as RecordType,
    },
    {
      id: "expense",
      icon: "💰",
      title: telugu ? "ఖర్చులు నమోదు" : "Record Expense",
      description: telugu
        ? "ఎరువుల కోసం ఖర్చు నమోదు చేయండి"
        : "Record an expense for fertilizer.",
      action: "expense" as RecordType,
    },
    {
      id: "reminder",
      icon: "🔔",
      title: telugu ? "రిమైండర్" : "Set Reminder",
      description: telugu
        ? "మూడు రోజుల తర్వాత పంటను చూడాలని గుర్తు చేయి"
        : "Remind me to check my crops after three days.",
      action: "reminder" as RecordType,
    },
  ];

  // -------------------------------------
  // VOICE RECOGNITION
  // -------------------------------------

  const startListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }

    const speechWindow = window as SpeechRecognitionWindow;

    const SpeechRecognition =
      speechWindow.SpeechRecognition ||
      speechWindow.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceError(
        "Speech recognition is not supported in this browser. Please try Chrome."
      );
      return;
    }

    const recognition = new SpeechRecognition();

    recognitionRef.current = recognition;

    recognition.lang = language === "te" ? "te-IN" : "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      setVoiceError("");
      setSaveMessage("");
    };

    
recognition.onresult = (event) => {
  const transcript = event.results[0]?.[0]?.transcript;

  if (!transcript) {
    setVoiceError("No speech detected. Please try again.");
    return;
  }

  console.log("Recognised speech:", transcript);

  setMessage(transcript);
  setSaveMessage("");
  setVoiceError("");

  const analysis = analyseVoiceMessage(transcript);

  if (analysis.intent === "query") {
    const isThisMonth =
      transcript.toLowerCase().includes("ఈ నెల") ||
      transcript.toLowerCase().includes("this month");

    const currentMonth = new Date().toISOString().slice(0, 7);

    const matchingExpenses = records.filter(
      (record) =>
        record.type === "expense" &&
        (!isThisMonth ||
          record.date.slice(0, 7) === currentMonth)
    );

    const total = matchingExpenses.reduce(
      (sum, record) => sum + (record.amount ?? 0),
      0
    );

    setSaveMessage(
      telugu
        ? `మీ ${isThisMonth ? "ఈ నెల" : ""} ఖర్చులు ₹${total.toLocaleString("en-IN")}.`
        : `Your ${isThisMonth ? "this month's" : "recorded"} expenses total ₹${total.toLocaleString("en-IN")}.`
    );

    return;
  }

  if (
    analysis.intent === "diary" ||
    analysis.intent === "expense" ||
    analysis.intent === "reminder"
  ) {
    setSelectedAction(analysis.intent);
  }

  if (analysis.intent === "expense") {
    setExpenseAmount(analysis.amount?.toString() ?? "");
  }

  if (analysis.intent === "reminder") {
    setReminderDate(analysis.reminderDate ?? "");
  }

  if (analysis.intent === "unknown") {
    setSaveMessage(
      telugu
        ? "మీ మాటలు విన్నాను. కానీ మీరు ఏ పని చేయాలనుకుంటున్నారో అర్థం కాలేదు. దయచేసి మళ్లీ చెప్పండి."
        : "I heard you, but couldn't identify the action. Please try again."
    );
  } else if (analysis.missingFields.length > 0) {
    setSaveMessage(
      telugu
        ? "కొన్ని వివరాలు కావాలి. దయచేసి క్రింద తనిఖీ చేసి పూర్తి చేయండి."
        : "Some details are missing. Please complete the fields below."
    );
  }
};


    recognition.onerror = (event) => {
      if (event.error === "not-allowed") {
        setVoiceError(
          "Please allow microphone access in your browser."
        );
      } else {
        setVoiceError(
          `Speech recognition error: ${event.error}`
        );
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    try {
      recognition.start();
    } catch {
      setIsListening(false);

      setVoiceError(
        "Could not start the microphone. Please try again."
      );
    }
  };

  // -------------------------------------
  // FARMER REGISTRATION
  // -------------------------------------

  const handleRegistration = (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const newFarmer: Farmer = {
      name: farmerName.trim(),
      phone: phone.trim(),
      state: farmerState,
    };

    try {
      localStorage.setItem(
        "raithuFarmer",
        JSON.stringify(newFarmer)
      );

      setFarmer(newFarmer);
    } catch {
      alert("Could not save your profile on this device.");
    }
  };

  // -------------------------------------
  // SELECT QUICK ACTION
  // -------------------------------------

  const handleExample = (
    action: RecordType,
    description: string
  ) => {
    setSelectedAction(action);
    setMessage(description);
    setVoiceError("");
    setSaveMessage("");
    setExpenseAmount("");
    setReminderDate("");
  };

  // -------------------------------------
  // SAVE FARM RECORD
  // -------------------------------------

  const handleSaveRecord = () => {
    if (!message.trim()) {
      setSaveMessage(
        telugu
          ? "దయచేసి వివరాలు నమోదు చేయండి."
          : "Please enter some details first."
      );
      return;
    }

    if (
      selectedAction === "expense" &&
      (!expenseAmount || !Number.isFinite(Number(expenseAmount)) ||
        Number(expenseAmount) <= 0)
    ) {
      setSaveMessage(
        telugu
          ? "దయచేసి సరైన ఖర్చు మొత్తాన్ని నమోదు చేయండి."
          : "Please enter a valid expense amount."
      );
      return;
    }

    if (selectedAction === "reminder") {
      if (!reminderDate) {
        setSaveMessage(
          telugu
            ? "దయచేసి రిమైండర్ తేదీని ఎంచుకోండి."
            : "Please select a reminder date."
        );
        return;
      }

      if (reminderDate < getTodayDate()) {
        setSaveMessage(
          telugu
            ? "గత తేదీని ఎంచుకోలేరు."
            : "Please select today or a future date."
        );
        return;
      }
    }

    const titles: Record<RecordType, string> = {
      diary: telugu ? "పంట వివరాలు" : "Farm Activity",
      expense: telugu ? "వ్యవసాయ ఖర్చు" : "Farm Expense",
      reminder: telugu ? "రిమైండర్" : "Farm Reminder",
    };

    const newRecord: FarmRecord = {
      id: `${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`,
      type: selectedAction,
      title: titles[selectedAction],
      details: message.trim(),
      date: new Date().toISOString(),

      ...(selectedAction === "expense" && {
        amount: Number(expenseAmount),
      }),

      ...(selectedAction === "reminder" && {
        reminderDate,
      }),
    };

    const updatedRecords = [newRecord, ...records];

    try {
      localStorage.setItem(
        "raithuRecords",
        JSON.stringify(updatedRecords)
      );

      setRecords(updatedRecords);

      setMessage("");
      setExpenseAmount("");
      setReminderDate("");

      setSaveMessage(
        telugu
          ? "మీ వివరాలు విజయవంతంగా సేవ్ అయ్యాయి! ✓"
          : "Your record was saved successfully! ✓"
      );
    } catch {
      setSaveMessage(
        telugu
          ? "సేవ్ చేయలేకపోయాము. మళ్లీ ప్రయత్నించండి."
          : "Could not save your record. Please try again."
      );
    }
  };

  // -------------------------------------
  // DELETE A RECORD
  // -------------------------------------

  const handleDeleteRecord = (id: string) => {
    const updatedRecords = records.filter(
      (record) => record.id !== id
    );

    try {
      localStorage.setItem(
        "raithuRecords",
        JSON.stringify(updatedRecords)
      );

      setRecords(updatedRecords);
    } catch {
      setSaveMessage(
        telugu
          ? "రికార్డును తొలగించలేకపోయాము."
          : "Could not delete the record."
      );
    }
  };

  // -------------------------------------
  // MONTHLY EXPENSE TOTAL
  // -------------------------------------

  const currentMonth = new Date().toISOString().slice(0, 7);

  const monthlyExpenses = records
    .filter(
      (record) =>
        record.type === "expense" &&
        record.date.slice(0, 7) === currentMonth
    )
    .reduce(
      (total, record) => total + (record.amount ?? 0),
      0
    );

  // -------------------------------------
  // REGISTRATION SCREEN
  // -------------------------------------

  if (!farmer) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <div className="auth-logo">🌾</div>

          <p className="eyebrow">WELCOME TO</p>

          <h1>Raithu Sahaaya</h1>

          <p className="auth-subtitle">
            {telugu
              ? "మీ వ్యవసాయానికి మీ మాటల్లోనే సహాయం."
              : "Your farming companion, in your own language."}
          </p>

          <div className="language-choice">
            <button
              type="button"
              className={
                language === "te" ? "active-language" : ""
              }
              onClick={() => setLanguage("te")}
            >
              తెలుగు
            </button>

            <button
              type="button"
              className={
                language === "en" ? "active-language" : ""
              }
              onClick={() => setLanguage("en")}
            >
              English
            </button>
          </div>

          <h2>
            {telugu ? "రైతు వివరాలు" : "Farmer Registration"}
          </h2>

          <p className="form-description">
            {telugu
              ? "మీ వివరాలను నమోదు చేసి ప్రారంభించండి."
              : "Enter your details to get started."}
          </p>

          <form onSubmit={handleRegistration}>
            <label htmlFor="farmer-name">
              {telugu ? "మీ పేరు" : "Your name"}
            </label>

            <input
              id="farmer-name"
              type="text"
              placeholder={
                telugu
                  ? "మీ పేరు నమోదు చేయండి"
                  : "Enter your name"
              }
              value={farmerName}
              onChange={(event) =>
                setFarmerName(event.target.value)
              }
              required
            />

            <label htmlFor="farmer-phone">
              {telugu ? "మొబైల్ నంబర్" : "Mobile number"}
            </label>

            <input
              id="farmer-phone"
              type="tel"
              inputMode="numeric"
              pattern="[0-9]{10}"
              maxLength={10}
              placeholder="10-digit mobile number"
              value={phone}
              onChange={(event) =>
                setPhone(
                  event.target.value.replace(/\D/g, "")
                )
              }
              required
            />

            <label htmlFor="farmer-state">
              {telugu ? "మీ రాష్ట్రం" : "Your state"}
            </label>

            <select
              id="farmer-state"
              value={farmerState}
              onChange={(event) =>
                setFarmerState(event.target.value)
              }
            >
              <option value="Andhra Pradesh">
                Andhra Pradesh
              </option>

              <option value="Telangana">
                Telangana
              </option>
            </select>

            <button
              className="register-button"
              type="submit"
            >
              {telugu ? "ప్రారంభించండి →" : "Get Started →"}
            </button>
          </form>

          <p className="privacy-note">
            🌱 Your profile is saved on this device for this
            prototype.
          </p>
        </div>
      </main>
    );
  }

  // -------------------------------------
  // MAIN DASHBOARD
  // -------------------------------------

  return (
    <main className="app-container">

      {/* HEADER */}

      <header className="app-header">
        <div className="brand">
          <div className="brand-icon">🌾</div>

          <div>
            <h1>Raithu Sahaaya</h1>

            <p>
              {telugu
                ? "మీ వ్యవసాయ సహాయకుడు"
                : "Your Farming Companion"}
            </p>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="language-button"
            onClick={() =>
              setLanguage(language === "te" ? "en" : "te")
            }
          >
            {telugu ? "English" : "తెలుగు"}
          </button>
        </div>
      </header>

      {/* WELCOME */}

      <section className="welcome-section">
        <div>
          <p className="eyebrow">
            {telugu
              ? "మీ వ్యవసాయ సహాయకుడు"
              : "YOUR FARMING COMPANION"}
          </p>

          <h2>
            {telugu
              ? `నమస్కారం ${farmer.name || "రైతన్నా"}! 👋`
              : `Welcome, ${farmer.name || "Farmer"}! 👋`}
          </h2>

          <p>
            {telugu
              ? "ఈరోజు మీ పొలంలో ఏం జరిగింది? మీ మాటల్లో చెప్పండి."
              : "What happened on your farm today? Just tell me."}
          </p>
        </div>

        <div className="welcome-icon">🌱</div>
      </section>

      {/* MONTHLY EXPENSE SUMMARY */}

      <section className="expense-summary">
        <div>
          <p>
            {telugu
              ? "ఈ నెల వ్యవసాయ ఖర్చులు"
              : "This Month's Farm Expenses"}
          </p>

          <h2>
            ₹{monthlyExpenses.toLocaleString("en-IN")}
          </h2>
        </div>

        <span>💰</span>
      </section>

      {/* VOICE ASSISTANT */}

      <section className="voice-section">
        <div className="section-heading">
          <div>
            <h2>
              {telugu
                ? "మీ సహాయకుడితో మాట్లాడండి"
                : "Talk to Your Assistant"}
            </h2>

            <p>
              {telugu
                ? "మీ పనులను మీ భాషలో చెప్పండి"
                : "Speak naturally in your language"}
            </p>
          </div>

          <span className="voice-tag">VOICE</span>
        </div>

        <div className="voice-area">
          <button
            type="button"
            className={`mic-circle mic-button ${
              isListening ? "listening" : ""
            }`}
            onClick={startListening}
            aria-label={
              isListening
                ? "Stop listening"
                : "Start voice input"
            }
            aria-pressed={isListening}
          >
            {isListening ? "⏹️" : "🎙️"}
          </button>

          <p className="mic-label">
            {isListening
              ? telugu
                ? "వింటున్నాను... మాట్లాడండి"
                : "Listening... Speak now"
              : telugu
                ? "మైక్రోఫోన్ నొక్కి మాట్లాడండి"
                : "Tap the microphone and speak"}
          </p>

          {voiceError && (
            <p className="voice-error" role="alert">
              {voiceError}
            </p>
          )}
        </div>

        <div className="message-area">
          <label htmlFor="voice-message">
            {telugu ? "మీ సందేశం" : "Your message"}
          </label>

          <textarea
            id="voice-message"
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              setSaveMessage("");
            }}
            placeholder={
              telugu
                ? "మీరు చేయాలనుకున్న పని వివరించండి..."
                : "Describe what happened on your farm..."
            }
            rows={3}
          />

          {/* EXPENSE INPUT */}

          {selectedAction === "expense" && (
            <div className="extra-field">
              <label htmlFor="expense-amount">
                {telugu
                  ? "ఖర్చు మొత్తం (₹)"
                  : "Expense amount (₹)"}
              </label>

              <input
                id="expense-amount"
                type="number"
                min="1"
                placeholder="Example: 1500"
                value={expenseAmount}
                onChange={(event) => {
                  setExpenseAmount(event.target.value);
                  setSaveMessage("");
                }}
              />
            </div>
          )}

          {/* REMINDER DATE INPUT */}

          {selectedAction === "reminder" && (
            <div className="extra-field">
              <label htmlFor="reminder-date">
                {telugu
                  ? "రిమైండర్ తేదీ"
                  : "Reminder date"}
              </label>

              <input
                id="reminder-date"
                type="date"
                min={getTodayDate()}
                value={reminderDate}
                onChange={(event) => {
                  setReminderDate(event.target.value);
                  setSaveMessage("");
                }}
              />
            </div>
          )}

          {/* SAVE FEEDBACK */}

          {saveMessage && (
            <p className="save-message" role="status">
              {saveMessage}
            </p>
          )}

          {/* SAVE BUTTON */}

          <button
            type="button"
            className="send-button"
            disabled={!message.trim()}
            onClick={handleSaveRecord}
          >
            {telugu ? "సేవ్ చేయండి →" : "Save Record →"}
          </button>
        </div>
      </section>

      {/* QUICK ACTIONS */}

      <section className="quick-actions">
        <div className="section-heading">
          <div>
            <h2>
              {telugu ? "త్వరిత చర్యలు" : "Quick Actions"}
            </h2>

            <p>
              {telugu
                ? "ఏం నమోదు చేయాలనుకుంటున్నారు?"
                : "Choose what you want to record"}
            </p>
          </div>
        </div>

        <div className="action-grid">
          {examples.map((example) => (
            <button
              type="button"
              key={example.id}
              className={`action-card ${
                selectedAction === example.action
                  ? "selected"
                  : ""
              }`}
              onClick={() =>
                handleExample(
                  example.action,
                  example.description
                )
              }
            >
              <span className="action-icon">
                {example.icon}
              </span>

              <span className="action-title">
                {example.title}
              </span>

              <span className="action-description">
                {example.description}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* SAVED RECORDS */}

      <section className="records-section">
        <div className="section-heading">
          <div>
            <h2>
              {telugu
                ? "మీ వ్యవసాయ రికార్డులు"
                : "Your Farm Records"}
            </h2>

            <p>
              {telugu
                ? "మీరు నమోదు చేసిన వివరాలు"
                : "Your saved farming activities"}
            </p>
          </div>

          <span className="record-count">
            {records.length} {telugu ? "రికార్డులు" : "records"}
          </span>
        </div>

        {records.length === 0 ? (
          <div className="empty-records">
            <span>📒</span>

            <p>
              {telugu
                ? "ఇంకా రికార్డులు లేవు. మీ మొదటి వివరాన్ని నమోదు చేయండి."
                : "No records yet. Add your first farming record."}
            </p>
          </div>
        ) : (
          <div className="records-list">
            {records.map((record) => (
              <article
                className="record-card"
                key={record.id}
              >
                <div className="record-icon">
                  {record.type === "diary"
                    ? "🌱"
                    : record.type === "expense"
                      ? "💰"
                      : "🔔"}
                </div>

                <div className="record-content">
                  <strong>
                    {record.type === "diary"
                      ? telugu
                        ? "పంట వివరాలు"
                        : "Farm Activity"
                      : record.type === "expense"
                        ? telugu
                          ? "వ్యవసాయ ఖర్చు"
                          : "Farm Expense"
                        : telugu
                          ? "రిమైండర్"
                          : "Farm Reminder"}
                  </strong>

                  <p>{record.details}</p>

                  {record.amount !== undefined && (
                    <span>
                      ₹{record.amount.toLocaleString("en-IN")}
                    </span>
                  )}

                  {record.reminderDate && (
                    <span>
                      {telugu
                        ? "గుర్తు చేసే తేదీ: "
                        : "Reminder date: "}

                      {new Date(
                        `${record.reminderDate}T00:00:00`
                      ).toLocaleDateString("en-IN")}
                    </span>
                  )}

                  <small>
                    {new Date(record.date).toLocaleDateString(
                      "en-IN"
                    )}
                  </small>
                </div>

                <button
                  type="button"
                  className="delete-record"
                  aria-label="Delete record"
                  title="Delete record"
                  onClick={() =>
                    handleDeleteRecord(record.id)
                  }
                >
                  🗑️
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* PROFILE */}

      <section className="profile-section">
        <div>
          <h3>
            {telugu ? "రైతు వివరాలు" : "Your Profile"}
          </h3>

          <p>{farmer.name}</p>

          <p>{farmer.state}</p>
        </div>

        <button
          type="button"
          className="logout-button"
          onClick={() => {
            localStorage.removeItem("raithuFarmer");
            setFarmer(null);
            setMessage("");
          }}
        >
          {telugu ? "లాగ్ అవుట్" : "Log out"}
        </button>
      </section>

      {/* FOOTER */}

      <footer className="app-footer">
        <p>
          🌾 Raithu Sahaaya —{" "}
          {telugu
            ? "రైతుల కోసం, రైతుల భాషలో."
            : "Built for farmers, in their language."}
        </p>
      </footer>
    </main>
  );
}

export default App;
