
export type VoiceIntent =
  | "diary"
  | "expense"
  | "reminder"
  | "query"
  | "unknown";

export type VoiceAnalysis = {
  intent: VoiceIntent;
  amount?: number;
  crop?: string;
  category?: string;
  reminderDate?: string;
  missingFields: string[];
};

const crops = [
  { words: ["పత్తి", "cotton"], name: "Cotton" },
  { words: ["మిరప", "మిర్చి", "chilli", "chili"], name: "Chilli" },
  { words: ["వరి", "వడ్లు", "paddy", "rice"], name: "Paddy" },
  { words: ["మొక్కజొన్న", "maize", "corn"], name: "Maize" },
  { words: ["వేరుశనగ", "groundnut", "peanut"], name: "Groundnut" },
];

const expenseCategories = [
  { words: ["ఎరువు", "ఎరువులు", "fertilizer", "fertiliser"], name: "Fertilizer" },
  { words: ["విత్తనం", "విత్తనాలు", "seeds", "seed"], name: "Seeds" },
  { words: ["పురుగుమందు", "మందులు", "pesticide", "spray"], name: "Pesticide" },
  { words: ["కూలి", "కూలీలు", "labour", "labor"], name: "Labour" },
  { words: ["డీజిల్", "diesel", "petrol"], name: "Fuel" },
];

function includesAny(text: string, words: string[]) {
  return words.some((word) => text.includes(word));
}

function getLocalDate(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function analyseVoiceMessage(
  originalMessage: string
): VoiceAnalysis {
  const text = originalMessage.toLowerCase().trim();

  const result: VoiceAnalysis = {
    intent: "unknown",
    missingFields: [],
  };

  if (!text) return result;

  // 1. Detect questions about saved farm records.
  const isQuery =
    includesAny(text, [
      "ఎంత",
      "ఎన్ని",
      "చెప్పు",
      "ఎంతయ్యాయి",
      "how much",
      "how many",
      "show my",
      "what are my",
    ]) &&
    includesAny(text, [
      "ఖర్చు",
      "ఖర్చులు",
      "expense",
      "expenses",
      "record",
      "రికార్డు",
    ]);

  if (isQuery) {
    
  const isQuery =
    includesAny(text, [
      "ఎంత",
      "ఎన్ని",
      "చెప్పు",
      "ఎంతయ్యాయి",
      "how much",
      "how many",
      "show my",
      "what are my",
      "total",
    ]) &&
    includesAny(text, [
      "ఖర్చు",
      "ఖర్చులు",
      "expense",
      "expenses",
      "రికార్డు",
      "record",
      "records",
    ]);

  }

  // 2. Detect reminders.
  const isReminder = includesAny(text, [
    "గుర్తు చేయి",
    "గుర్తు చేయండి",
    "రిమైండర్",
    "చేయాలి",
    "remind me",
    "reminder",
    "should do",
  ]);

  if (isReminder) {
    result.intent = "reminder";

    if (text.includes("ఎల్లుండి") || text.includes("day after tomorrow")) {
      result.reminderDate = getLocalDate(2);
    } else if (text.includes("రేపు") || text.includes("tomorrow")) {
      result.reminderDate = getLocalDate(1);
    } else if (text.includes("ఈరోజు") || text.includes("today")) {
      result.reminderDate = getLocalDate(0);
    } else {
      result.missingFields.push("reminderDate");
    }

    return result;
  }

  // 3. Detect expenses.
  const isExpense = includesAny(text, [
    "ఖర్చు",
    "ఖర్చయ్యాయి",
    "ఖర్చు అయ్యాయి",
    "కొన్నాను",
    "కొన్నాం",
    "రూపాయలు",
    "రూపాయల",
    "రూ",
    "₹",
    "expense",
    "spent",
    "cost",
    "bought",
  ]);

  if (isExpense) {
    result.intent = "expense";

    const amountMatch = text.match(
      /(?:₹|రూ\.?\s*)?\s*(\d[\d,]*(?:\.\d+)?)/
    );

    if (amountMatch) {
      const amount = Number(amountMatch[1].replace(/,/g, ""));

      if (Number.isFinite(amount) && amount > 0) {
        result.amount = amount;
      }
    }

    const crop = crops.find((item) =>
      includesAny(text, item.words)
    );

    const category = expenseCategories.find((item) =>
      includesAny(text, item.words)
    );

    if (crop) result.crop = crop.name;
    if (category) result.category = category.name;

    if (result.amount === undefined) {
      result.missingFields.push("amount");
    }

    if (!result.category) {
      result.missingFields.push("category");
    }

    return result;
  }

  // 4. Detect crop and farm activity.
  const crop = crops.find((item) =>
    includesAny(text, item.words)
  );

  if (
    crop ||
    includesAny(text, [
      "నీళ్లు",
      "నీరు",
      "పిచికారీ",
      "సాగు",
      "watered",
      "irrigated",
      "harvested",
      "పంట",
      "ఎరువు",
    ])
  ) {
    result.intent = "diary";

    if (crop) result.crop = crop.name;

    return result;
  }

  return result;
}
