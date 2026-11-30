import { useRef, useState, type FormEvent } from "react";
import { analyseVoiceMessage } from "./voiceIntelligence";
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
type FollowUpField = "amount" | "category" | "reminderDate" | null;

type FarmRecord = {
  id: string;
  type: RecordType;
  title: string;
  details: string;
  date: string;
  amount?: number;
  category?: string;
  reminderDate?: string;
};

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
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
// CONSTANTS
// -------------------------------------

// Logo file lives in the /public folder
const LOGO_SRC = "/dad-logo.jpg";

// -------------------------------------
// HELPERS
// -------------------------------------

function getTodayDate(): string {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getCurrentMonthKey(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(
    today.getMonth() + 1
  ).padStart(2, "0")}`;
}

function getRecordMonthKey(isoDate: string): string {
  const date = new Date(isoDate);
  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}`;
}

function getInitialFarmer(): Farmer | null {
  try {
    const saved = localStorage.getItem("raithuFarmer");
    return saved ? (JSON.parse(saved) as Farmer) : null;
  } catch {
    return null;
  }
}

function getInitialRecords(): FarmRecord[] {
  try {
    const saved = localStorage.getItem("raithuRecords");
    if (!saved) return [];

    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) ? (parsed as FarmRecord[]) : [];
  } catch {
    return [];
  }
}

// -------------------------------------
// MAIN APP
// -------------------------------------

function App() {
  const [language, setLanguage] = useState<Language>("te");
  const telugu = language === "te";

  // Farmer profile
  const [farmer, setFarmer] = useState<Farmer | null>(getInitialFarmer);
  const [farmerName, setFarmerName] = useState("");
  const [phone, setPhone] = useState("");
  const [farmerState, setFarmerState] = useState("Andhra Pradesh");

  // Saved records
  const [records, setRecords] = useState<FarmRecord[]>(getInitialRecords);

  // Current record draft
  const [selectedAction, setSelectedAction] =
    useState<RecordType>("diary");
  const [message, setMessage] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("");
  const [reminderDate, setReminderDate] = useState("");

  // Conversation and confirmation
  const [pendingField, setPendingField] =
    useState<FollowUpField>(null);
  const [awaitingConfirmation, setAwaitingConfirmation] =
    useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  // Voice input
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // -------------------------------------
  // SPEECH OUTPUT
  // Browser has no Telugu voice installed in the current setup.
  // Keep Telugu replies visible as text; speak English replies.
  // -------------------------------------

  const speakResponse = (text: string) => {
    if (language === "te") return;
    if (!("speechSynthesis" in window)) return;

    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-IN";
    utterance.rate = 0.9;
    utterance.pitch = 1;

    const englishVoice = synth
      .getVoices()
      .find((voice) => voice.lang.toLowerCase() === "en-in");

    if (englishVoice) utterance.voice = englishVoice;
    synth.speak(utterance);
  };

  // -------------------------------------
  // TEXT HELPERS
  // -------------------------------------

  const getFollowUpPrompt = (field: FollowUpField): string => {
    if (field === "amount") {
      return telugu
        ? "ఈ ఖర్చుకు ఎంత డబ్బు అయ్యింది? మొత్తాన్ని చెప్పండి."
        : "How much did this expense cost? Please say the amount.";
    }

    if (field === "category") {
      return telugu
        ? "ఈ ఖర్చు దేనికి చేశారు? ఎరువులు, విత్తనాలు, మందులు, కూలి లేదా ఇంధనమా?"
        : "What was this expense for: fertilizer, seeds, pesticide, labour, or fuel?";
    }

    if (field === "reminderDate") {
      return telugu
        ? "ఏ రోజున గుర్తు చేయాలి? ఈరోజు, రేపు లేదా ఎల్లుండి అని చెప్పండి."
        : "When should I remind you? Say today, tomorrow, or day after tomorrow.";
    }

    return "";
  };

  const getMissingField = (
    action: RecordType,
    amount: string,
    category: string,
    date: string
  ): FollowUpField => {
    if (action === "expense") {
      if (!amount || Number(amount) <= 0) return "amount";
      if (!category) return "category";
    }

    if (action === "reminder" && !date) return "reminderDate";
    return null;
  };

  const resetDraft = () => {
    setMessage("");
    setExpenseAmount("");
    setExpenseCategory("");
    setReminderDate("");
    setPendingField(null);
    setAwaitingConfirmation(false);
    setSaveMessage("");
    setVoiceError("");
  };

  // -------------------------------------
  // PROCESS SPOKEN OR TYPED MESSAGE
  // -------------------------------------

  const processMessage = (transcript: string) => {
    const cleanTranscript = transcript.trim();
    if (!cleanTranscript) return;

    setVoiceError("");
    setSaveMessage("");

    // If the app is waiting for a missing detail, treat the next
    // utterance as an answer to that question.
    if (pendingField) {
      const expectedIntent =
        selectedAction === "expense" ? "expense" : "reminder";

      const analysis = analyseVoiceMessage(
        cleanTranscript,
        expectedIntent
      );

      if (selectedAction === "expense") {
        const nextAmount =
          analysis.amount?.toString() ?? expenseAmount;
        const nextCategory = analysis.category ?? expenseCategory;

        setExpenseAmount(nextAmount);
        setExpenseCategory(nextCategory);

        const nextMissing = getMissingField(
          "expense",
          nextAmount,
          nextCategory,
          reminderDate
        );

        setPendingField(nextMissing);

        if (nextMissing) {
          const prompt = getFollowUpPrompt(nextMissing);
          setSaveMessage(prompt);
          speakResponse(prompt);
          return;
        }

        setAwaitingConfirmation(true);
        setSaveMessage(
          telugu
            ? "వివరాలు పూర్తయ్యాయి. సేవ్ చేసే ముందు క్రింద తనిఖీ చేయండి."
            : "Details are complete. Please review before saving."
        );
        return;
      }

      if (selectedAction === "reminder") {
        const nextDate = analysis.reminderDate ?? reminderDate;
        setReminderDate(nextDate);

        const nextMissing = getMissingField(
          "reminder",
          expenseAmount,
          expenseCategory,
          nextDate
        );

        setPendingField(nextMissing);

        if (nextMissing) {
          const prompt = getFollowUpPrompt(nextMissing);
          setSaveMessage(prompt);
          speakResponse(prompt);
          return;
        }

        setAwaitingConfirmation(true);
        setSaveMessage(
          telugu
            ? "రిమైండర్ వివరాలు పూర్తయ్యాయి. సేవ్ చేసే ముందు తనిఖీ చేయండి."
            : "Reminder details are complete. Please review before saving."
        );
        return;
      }
    }

    // A new message starts a new draft.
    setMessage(cleanTranscript);
    setAwaitingConfirmation(false);
    setPendingField(null);
    setExpenseAmount("");
    setExpenseCategory("");
    setReminderDate("");

    const analysis = analyseVoiceMessage(cleanTranscript);

    // Answer a question using saved expense records.
    if (analysis.intent === "query") {
      const lowerTranscript = cleanTranscript.toLowerCase();
      const isThisMonth =
        lowerTranscript.includes("ఈ నెల") ||
        lowerTranscript.includes("ఈమాసం") ||
        lowerTranscript.includes("this month");

      const currentMonth = getCurrentMonthKey();

      const matchingExpenses = records.filter(
        (record) =>
          record.type === "expense" &&
          (!isThisMonth ||
            getRecordMonthKey(record.date) === currentMonth)
      );

      const total = matchingExpenses.reduce(
        (sum, record) => sum + (record.amount ?? 0),
        0
      );

      const reply = telugu
        ? `మీ ${isThisMonth ? "ఈ నెల" : ""} నమోదు చేసిన ఖర్చులు ₹${total.toLocaleString("en-IN")}.`
        : `Your ${
            isThisMonth ? "expenses this month" : "recorded expenses"
          } total ₹${total.toLocaleString("en-IN")}.`;

      setSaveMessage(reply);
      speakResponse(reply);
      return;
    }

    if (analysis.intent === "unknown") {
      const reply = telugu
        ? "మీరు చెప్పింది అర్థం కాలేదు. పంట పని, ఖర్చు లేదా రిమైండర్ గురించి మళ్లీ చెప్పండి."
        : "I couldn't identify that request. Please tell me about a farm activity, expense, or reminder.";

      setSaveMessage(reply);
      speakResponse(reply);
      return;
    }

    setSelectedAction(analysis.intent);

    if (analysis.intent === "expense") {
      const amount = analysis.amount?.toString() ?? "";
      const category = analysis.category ?? "";

      setExpenseAmount(amount);
      setExpenseCategory(category);

      const missing = getMissingField(
        "expense",
        amount,
        category,
        ""
      );

      if (missing) {
        setPendingField(missing);
        const prompt = getFollowUpPrompt(missing);
        setSaveMessage(prompt);
        speakResponse(prompt);
        return;
      }
    }

    if (analysis.intent === "reminder") {
      const date = analysis.reminderDate ?? "";
      setReminderDate(date);

      const missing = getMissingField(
        "reminder",
        "",
        "",
        date
      );

      if (missing) {
        setPendingField(missing);
        const prompt = getFollowUpPrompt(missing);
        setSaveMessage(prompt);
        speakResponse(prompt);
        return;
      }
    }

    setAwaitingConfirmation(true);
    setSaveMessage(
      telugu
        ? "మీ వివరాలు సిద్ధంగా ఉన్నాయి. సేవ్ చేసే ముందు తనిఖీ చేయండి."
        : "Your details are ready. Please review before saving."
    );
  };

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
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;

      if (!transcript) {
        setVoiceError("No speech detected. Please try again.");
        return;
      }

      processMessage(transcript);
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed") {
        setVoiceError(
          "Please allow microphone access in your browser."
        );
      } else if (event.error === "no-speech") {
        setVoiceError("No speech detected. Please try again.");
      } else {
        setVoiceError(`Speech recognition error: ${event.error}`);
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
  // QUICK ACTIONS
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
        ? "ఎరువుల కోసం 1500 రూపాయలు ఖర్చు చేశాను"
        : "I spent 1500 rupees on fertilizer.",
      action: "expense" as RecordType,
    },
    {
      id: "reminder",
      icon: "🔔",
      title: telugu ? "రిమైండర్" : "Set Reminder",
      description: telugu
        ? "రేపు పంటను చూడాలని గుర్తు చేయి"
        : "Remind me to check my crops tomorrow.",
      action: "reminder" as RecordType,
    },
  ];

  const handleExample = (
    action: RecordType,
    description: string
  ) => {
    resetDraft();
    setSelectedAction(action);
    setMessage(description);

    // Examples are sample drafts; user reviews and confirms them.
    if (action === "expense") {
      setExpenseAmount("1500");
      setExpenseCategory("Fertilizer");
    }

    if (action === "reminder") {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const year = tomorrow.getFullYear();
      const month = String(tomorrow.getMonth() + 1).padStart(2, "0");
      const day = String(tomorrow.getDate()).padStart(2, "0");
      setReminderDate(`${year}-${month}-${day}`);
    }

    setAwaitingConfirmation(true);
  };

  // -------------------------------------
  // PREVIEW AND CONFIRM SAVE
  // -------------------------------------

  const handlePrepareSave = () => {
    if (!message.trim()) {
      setSaveMessage(
        telugu
          ? "దయచేసి వివరాలు నమోదు చేయండి."
          : "Please enter some details first."
      );
      return;
    }

    const missing = getMissingField(
      selectedAction,
      expenseAmount,
      expenseCategory,
      reminderDate
    );

    if (missing) {
      setPendingField(missing);
      const prompt = getFollowUpPrompt(missing);
      setSaveMessage(prompt);
      speakResponse(prompt);
      return;
    }

    if (
      selectedAction === "expense" &&
      (!Number.isFinite(Number(expenseAmount)) ||
        Number(expenseAmount) <= 0)
    ) {
      setSaveMessage(
        telugu
          ? "దయచేసి సరైన ఖర్చు మొత్తాన్ని నమోదు చేయండి."
          : "Please enter a valid expense amount."
      );
      return;
    }

    if (
      selectedAction === "reminder" &&
      reminderDate < getTodayDate()
    ) {
      setSaveMessage(
        telugu
          ? "గత తేదీని ఎంచుకోలేరు."
          : "Please select today or a future date."
      );
      return;
    }

    setPendingField(null);
    setAwaitingConfirmation(true);
    setSaveMessage(
      telugu
        ? "వివరాలు తనిఖీ చేయండి. సరైనవైతే నిర్ధారించి సేవ్ చేయండి."
        : "Review the details. If they are correct, confirm and save."
    );
  };

  const handleConfirmSave = () => {
    if (!message.trim()) return;

    const titles: Record<RecordType, string> = {
      diary: telugu ? "పంట వివరాలు" : "Farm Activity",
      expense: telugu ? "వ్యవసాయ ఖర్చు" : "Farm Expense",
      reminder: telugu ? "రిమైండర్" : "Farm Reminder",
    };

    const newRecord: FarmRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: selectedAction,
      title: titles[selectedAction],
      details: message.trim(),
      date: new Date().toISOString(),
      ...(selectedAction === "expense" && {
        amount: Number(expenseAmount),
        category: expenseCategory,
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
      setExpenseCategory("");
      setReminderDate("");
      setPendingField(null);
      setAwaitingConfirmation(false);

      const successMessage = telugu
        ? "మీ వివరాలు విజయవంతంగా సేవ్ అయ్యాయి!"
        : "Your record was saved successfully!";

      setSaveMessage(successMessage);
      speakResponse(successMessage);
    } catch {
      setSaveMessage(
        telugu
          ? "సేవ్ చేయలేకపోయాము. మళ్లీ ప్రయత్నించండి."
          : "Could not save your record. Please try again."
      );
    }
  };

  // -------------------------------------
  // DELETE RECORD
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
  // EXPENSE SUMMARY
  // -------------------------------------

  const currentMonth = getCurrentMonthKey();

  const monthlyExpenses = records
    .filter(
      (record) =>
        record.type === "expense" &&
        getRecordMonthKey(record.date) === currentMonth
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
          <div className="auth-logo">
            <img src={LOGO_SRC} alt="Raithu Sahaaya logo" />
          </div>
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

          <h2>{telugu ? "రైతు వివరాలు" : "Farmer Registration"}</h2>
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
              placeholder={telugu ? "మీ పేరు నమోదు చేయండి" : "Enter your name"}
              value={farmerName}
              onChange={(event) => setFarmerName(event.target.value)}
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
                setPhone(event.target.value.replace(/\D/g, ""))
              }
              required
            />

            <label htmlFor="farmer-state">
              {telugu ? "మీ రాష్ట్రం" : "Your state"}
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
              {telugu ? "ప్రారంభించండి →" : "Get Started →"}
            </button>
          </form>

          <p className="privacy-note">
            🌱 Your profile is saved on this device for this prototype.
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
      <header className="app-header">
        <div className="brand">
          <div className="brand-icon">
            <img src={LOGO_SRC} alt="Raithu Sahaaya logo" />
          </div>
          <div>
            <h1>Raithu Sahaaya</h1>
            <p>
              {telugu ? "మీ వ్యవసాయ సహాయకుడు" : "Your Farming Companion"}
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

      <section className="welcome-section">
        <div>
          <p className="eyebrow">
            {telugu ? "మీ వ్యవసాయ సహాయకుడు" : "YOUR FARMING COMPANION"}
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

      <section className="expense-summary">
        <div>
          <p>
            {telugu ? "ఈ నెల వ్యవసాయ ఖర్చులు" : "This Month's Farm Expenses"}
          </p>
          <h2>₹{monthlyExpenses.toLocaleString("en-IN")}</h2>
        </div>
        <span>💰</span>
      </section>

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
            className={`mic-circle mic-button ${isListening ? "listening" : ""}`}
            onClick={startListening}
            aria-label={isListening ? "Stop listening" : "Start voice input"}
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
              setAwaitingConfirmation(false);
            }}
            placeholder={
              telugu
                ? "మీరు చేయాలనుకున్న పని వివరించండి..."
                : "Describe what happened on your farm..."
            }
            rows={3}
          />

          {selectedAction === "expense" && (
            <div className="extra-field">
              <label htmlFor="expense-amount">
                {telugu ? "ఖర్చు మొత్తం (₹)" : "Expense amount (₹)"}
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
                  setAwaitingConfirmation(false);
                }}
              />

              <label htmlFor="expense-category">
                {telugu ? "ఖర్చు రకం" : "Expense category"}
              </label>
              <select
                id="expense-category"
                value={expenseCategory}
                onChange={(event) => {
                  setExpenseCategory(event.target.value);
                  setSaveMessage("");
                  setAwaitingConfirmation(false);
                }}
              >
                <option value="">
                  {telugu ? "ఖర్చు రకాన్ని ఎంచుకోండి" : "Select a category"}
                </option>
                <option value="Fertilizer">
                  {telugu ? "ఎరువులు" : "Fertilizer"}
                </option>
                <option value="Seeds">
                  {telugu ? "విత్తనాలు" : "Seeds"}
                </option>
                <option value="Pesticide">
                  {telugu ? "పురుగుమందు" : "Pesticide"}
                </option>
                <option value="Labour">
                  {telugu ? "కూలి" : "Labour"}
                </option>
                <option value="Fuel">
                  {telugu ? "ఇంధనం" : "Fuel"}
                </option>
                <option value="Other">
                  {telugu ? "ఇతర ఖర్చు" : "Other"}
                </option>
              </select>
            </div>
          )}

          {selectedAction === "reminder" && (
            <div className="extra-field">
              <label htmlFor="reminder-date">
                {telugu ? "రిమైండర్ తేదీ" : "Reminder date"}
              </label>
              <input
                id="reminder-date"
                type="date"
                min={getTodayDate()}
                value={reminderDate}
                onChange={(event) => {
                  setReminderDate(event.target.value);
                  setSaveMessage("");
                  setAwaitingConfirmation(false);
                }}
              />
            </div>
          )}

          {saveMessage && (
            <p className="save-message" role="status">
              {saveMessage}
            </p>
          )}

          {pendingField && (
            <p className="save-message">
              {telugu
                ? "మైక్రోఫోన్ నొక్కి అడిగిన వివరాన్ని చెప్పండి లేదా క్రింది ఫీల్డ్‌లో నమోదు చేయండి."
                : "Tap the microphone and say the requested detail, or enter it in the field above."}
            </p>
          )}

          <button
            type="button"
            className="send-button"
            disabled={!message.trim()}
            onClick={handlePrepareSave}
          >
            {telugu ? "వివరాలు తనిఖీ చేయండి →" : "Review Record →"}
          </button>

          {awaitingConfirmation && !pendingField && (
            <div className="confirmation-panel">
              <h3>
                {telugu ? "సేవ్ చేసే ముందు నిర్ధారించండి" : "Confirm Your Record"}
              </h3>
              <p>
                <strong>{telugu ? "రకం: " : "Type: "}</strong>
                {selectedAction === "diary"
                  ? telugu ? "పంట వివరాలు" : "Farm Activity"
                  : selectedAction === "expense"
                    ? telugu ? "వ్యవసాయ ఖర్చు" : "Farm Expense"
                    : telugu ? "రిమైండర్" : "Reminder"}
              </p>
              <p>
                <strong>{telugu ? "వివరాలు: " : "Details: "}</strong>
                {message}
              </p>

              {selectedAction === "expense" && (
                <>
                  <p>
                    <strong>{telugu ? "మొత్తం: " : "Amount: "}</strong>
                    ₹{Number(expenseAmount).toLocaleString("en-IN")}
                  </p>
                  <p>
                    <strong>{telugu ? "ఖర్చు రకం: " : "Category: "}</strong>
                    {expenseCategory}
                  </p>
                </>
              )}

              {selectedAction === "reminder" && (
                <p>
                  <strong>{telugu ? "తేదీ: " : "Date: "}</strong>
                  {new Date(`${reminderDate}T00:00:00`).toLocaleDateString("en-IN")}
                </p>
              )}

              <button
                type="button"
                className="send-button"
                onClick={handleConfirmSave}
              >
                {telugu ? "నిర్ధారించి సేవ్ చేయండి ✓" : "Confirm & Save ✓"}
              </button>

              <button
                type="button"
                className="logout-button"
                onClick={() => setAwaitingConfirmation(false)}
              >
                {telugu ? "మార్పులు చేయండి" : "Edit Details"}
              </button>
            </div>
          )}

          <button
            type="button"
            className="logout-button"
            onClick={resetDraft}
          >
            {telugu ? "కొత్త వివరాలు ప్రారంభించండి" : "Clear / Start New Record"}
          </button>
        </div>
      </section>

      <section className="quick-actions">
        <div className="section-heading">
          <div>
            <h2>{telugu ? "త్వరిత చర్యలు" : "Quick Actions"}</h2>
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
                selectedAction === example.action ? "selected" : ""
              }`}
              onClick={() =>
                handleExample(example.action, example.description)
              }
            >
              <span className="action-icon">{example.icon}</span>
              <span className="action-title">{example.title}</span>
              <span className="action-description">
                {example.description}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="records-section">
        <div className="section-heading">
          <div>
            <h2>
              {telugu ? "మీ వ్యవసాయ రికార్డులు" : "Your Farm Records"}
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
              <article className="record-card" key={record.id}>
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
                      ? telugu ? "పంట వివరాలు" : "Farm Activity"
                      : record.type === "expense"
                        ? telugu ? "వ్యవసాయ ఖర్చు" : "Farm Expense"
                        : telugu ? "రిమైండర్" : "Farm Reminder"}
                  </strong>

                  <p>{record.details}</p>

                  {record.amount !== undefined && (
                    <span>
                      ₹{record.amount.toLocaleString("en-IN")}
                    </span>
                  )}

                  {record.category && (
                    <span>
                      {telugu ? "ఖర్చు రకం: " : "Category: "}
                      {record.category}
                    </span>
                  )}

                  {record.reminderDate && (
                    <span>
                      {telugu ? "గుర్తు చేసే తేదీ: " : "Reminder date: "}
                      {new Date(
                        `${record.reminderDate}T00:00:00`
                      ).toLocaleDateString("en-IN")}
                    </span>
                  )}

                  <small>
                    {new Date(record.date).toLocaleDateString("en-IN")}
                  </small>
                </div>

                <button
                  type="button"
                  className="delete-record"
                  aria-label="Delete record"
                  title="Delete record"
                  onClick={() => handleDeleteRecord(record.id)}
                >
                  🗑️
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="profile-section">
        <div>
          <h3>{telugu ? "రైతు వివరాలు" : "Your Profile"}</h3>
          <p>{farmer.name}</p>
          <p>{farmer.state}</p>
        </div>

        <button
          type="button"
          className="logout-button"
          onClick={() => {
            localStorage.removeItem("raithuFarmer");
            setFarmer(null);
            resetDraft();
          }}
        >
          {telugu ? "లాగ్ అవుట్" : "Log out"}
        </button>
      </section>

      <footer className="app-footer">
        <p>
          <img src={LOGO_SRC} alt="" className="footer-logo" /> Raithu Sahaaya —{" "}
          {telugu
            ? "రైతుల కోసం, రైతుల భాషలో."
            : "Built for farmers, in their language."}
        </p>
      </footer>
    </main>
  );
}

export default App;