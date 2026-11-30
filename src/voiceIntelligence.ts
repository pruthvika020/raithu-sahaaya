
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

function includesAny(text: string, words: string[]): boolean {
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

function extractAmount(text: string): number | undefined {
  const match = text.match(
    /(?:₹|రూ\.?\s*)?\s*(\d[\d,]*(?:\.\d+)?)/i
  );

  if (!match) return undefined;

  const amount = Number(match[1].replace(/,/g, ""));

  return Number.isFinite(amount) && amount > 0
    ? amount
    : undefined;
}

function extractCrop(text: string): string | undefined {
  return crops.find((crop) =>
    includesAny(text, crop.words)
  )?.name;
}

function extractCategory(text: string): string | undefined {
  return expenseCategories.find((category) =>
    includesAny(text, category.words)
  )?.name;
}

function extractReminderDate(text: string): string | undefined {
  if (
    text.includes("ఎల్లుండి") ||
    text.includes("day after tomorrow")
  ) {
    return getLocalDate(2);
  }

  if (
    text.includes("రేపు") ||
    text.includes("tomorrow")
  ) {
    return getLocalDate(1);
  }

  if (
    text.includes("ఈరోజు") ||
    text.includes("ఈ రోజు") ||
    text.includes("today")
  ) {
    return getLocalDate(0);
  }

  if (
    text.includes("మూడు రోజుల తర్వాత") ||
    text.includes("in three days")
  ) {
    return getLocalDate(3);
  }

  const daysMatch = text.match(/in\s+(\d+)\s+days?/i);

  if (daysMatch) {
    return getLocalDate(Number(daysMatch[1]));
  }

  return undefined;
}

function createResult(intent: VoiceIntent): VoiceAnalysis {
  return {
    intent,
    missingFields: [],
  };
}

export function analyseVoiceMessage(
  originalMessage: string,
  expectedIntent?: "expense" | "reminder"
): VoiceAnalysis {
  const text = originalMessage.toLowerCase().trim();

  if (!text) {
    return createResult("unknown");
  }

  // 1. Handle follow-up answers first.
  // Example: the app asks for an expense amount,
  // and the farmer replies "1500".

  if (expectedIntent === "expense") {
    const result = createResult("expense");

    result.amount = extractAmount(text);
    result.category = extractCategory(text);
    result.crop = extractCrop(text);

    if (result.amount === undefined) {
      result.missingFields.push("amount");
    }

    if (!result.category) {
      result.missingFields.push("category");
    }

    return result;
  }

  if (expectedIntent === "reminder") {
    const result = createResult("reminder");

    result.reminderDate = extractReminderDate(text);

    if (!result.reminderDate) {
      result.missingFields.push("reminderDate");
    }

    return result;
  }

  // 2. Detect questions about saved farm records.

  const asksQuestion = includesAny(text, [
    "ఎంత",
    "ఎన్ని",
    "చెప్పు",
    "ఎంతయ్యాయి",
    "how much",
    "how many",
    "show my",
    "what are my",
    "total",
  ]);

  const mentionsRecords = includesAny(text, [
    "ఖర్చు",
    "ఖర్చులు",
    "expense",
    "expenses",
    "రికార్డు",
    "record",
    "records",
  ]);

  if (asksQuestion && mentionsRecords) {
    return createResult("query");
  }

  // 3. Detect reminders.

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
    const result = createResult("reminder");

    result.reminderDate = extractReminderDate(text);

    if (!result.reminderDate) {
      result.missingFields.push("reminderDate");
    }

    return result;
  }

  // 4. Detect expenses.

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
    "ఎరువు",
    "ఎరువులు",
    "fertilizer",
    "fertiliser",
    "విత్తనం",
    "విత్తనాలు",
    "seeds",
    "pesticide",
    "spray",
    "కూలి",
    "labour",
    "labor",
    "diesel",
  ]);

  if (isExpense) {
    const result = createResult("expense");

    result.amount = extractAmount(text);
    result.crop = extractCrop(text);
    result.category = extractCategory(text);

    if (result.amount === undefined) {
      result.missingFields.push("amount");
    }

    if (!result.category) {
      result.missingFields.push("category");
    }

    return result;
  }

  // 5. Detect crop and farm activities.

  const crop = extractCrop(text);

  const isFarmActivity =
    Boolean(crop) ||
    includesAny(text, [
      "నీళ్లు",
      "నీరు",
      "పిచికారీ",
      "సాగు",
      "watered",
      "irrigated",
      "harvested",
      "పంట",
      "పొలం",
    ]);

  if (isFarmActivity) {
    const result = createResult("diary");

    result.crop = crop;

    return result;
  }

  // 6. No recognised intent.

  return createResult("unknown");
}
