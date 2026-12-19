/* ==========================================================================
   StudyMate AI — Core Chatbot & Timetable Engine (Vanilla JavaScript)
   Features:
   - Intent recognition with weighted keyword/phrase scoring
   - Natural language information extraction (single or multi-detail messages)
   - Strict input validation with friendly feedback
   - Conversation context memory persisted in localStorage
   - Adaptive study timetable generator with interactive progress checkboxes
   - Subject- and urgency-aware revision tips engine (no paid APIs needed)
   ========================================================================== */

(() => {
  "use strict";

  const STORAGE_KEY = "studymate_ai_state_v1";
  const REQUIRED_FIELDS = ["subject", "examDateISO", "dailyHours", "chapters"];

  const MONTH_MAP = {
    jan: 0, january: 0,
    feb: 1, february: 1,
    mar: 2, march: 2,
    apr: 3, april: 3,
    may: 4,
    jun: 5, june: 5,
    jul: 6, july: 6,
    aug: 7, august: 7,
    sep: 8, sept: 8, september: 8,
    oct: 9, october: 9,
    nov: 10, november: 10,
    dec: 11, december: 11
  };

  const WEEKDAY_MAP = {
    sunday: 0, sun: 0,
    monday: 1, mon: 1,
    tuesday: 2, tue: 2, tues: 2,
    wednesday: 3, wed: 3,
    thursday: 4, thu: 4, thurs: 4,
    friday: 5, fri: 5,
    saturday: 6, sat: 6
  };

  /* --------------------------------------------------------------------------
     Revision Tip Library (categorized for context-aware recommendations)
     -------------------------------------------------------------------------- */
  const REVISION_TIPS = [
    {
      id: "active-recall",
      category: "memory",
      title: "Active Recall (Blurting Method)",
      body: "Close your textbook after studying a chapter and write down everything you remember on a blank sheet. Then open your notes and fill in the gaps in a different color—those gaps show exactly what needs another pass."
    },
    {
      id: "spaced-repetition",
      category: "memory",
      title: "1-3-7 Spaced Repetition",
      body: "Revisit each new topic after 1 day, 3 days, and 7 days for just 10–15 minutes. Short, spaced check-ins lock ideas into long-term memory far better than one long marathon read."
    },
    {
      id: "feynman",
      category: "memory",
      title: "The Feynman Technique",
      body: "Explain a tricky concept out loud in simple words, as if teaching a friend who missed class. Wherever you hesitate or use jargon you cannot unpack, revisit that exact section."
    },
    {
      id: "pomodoro",
      category: "focus",
      title: "50/10 or 25/5 Focus Blocks",
      body: "Try 50 minutes of deep study followed by a 10-minute screen-free break (stretch, drink water, look outside). If getting started feels hard, use a lighter 25/5 Pomodoro to build momentum."
    },
    {
      id: "distraction-reset",
      category: "focus",
      title: "Two-Minute Friction Setup",
      body: "Before your study timer starts, put your phone in another room or on Do Not Disturb, keep only one tab open, and put a glass of water on your desk. Making distractions annoying boosts focus instantly."
    },
    {
      id: "past-papers",
      category: "exam",
      title: "Timed Past-Paper Practice",
      body: "Simulate exam conditions with past questions and a timer. Grading your own answers helps you learn the marking scheme, spot recurring question patterns, and calm exam-day nerves."
    },
    {
      id: "error-log",
      category: "exam",
      title: "Keep a Mistake Log",
      body: "Maintain a single page for formulas, definitions, or problem steps you keep getting wrong. Reviewing just that one page the evening before your exam gives the highest return per minute."
    },
    {
      id: "sleep-consolidation",
      category: "stress",
      title: "Protect Your Sleep",
      body: "Aim for 7–8 hours of sleep while preparing. Your brain actively organizes and strengthens newly learned memories during deep sleep, making recall faster and clearer in the exam hall."
    },
    {
      id: "cram-triage",
      category: "cram",
      title: "80/20 Priority Triage",
      body: "With limited time left, focus on high-weightage chapters, solved examples, and summary sheets first. Skip rewriting neat notes—switch straight to quick quizzes and active recall."
    },
    {
      id: "cram-calm",
      category: "cram",
      title: "Finish Early & Scan Calmly",
      body: "On the night before an exam, stop heavy learning at a reasonable hour. Do a calm 30-minute skim of your key formulas or flashcards, pack your essentials, and get proper rest."
    },
    {
      id: "stem-practice",
      category: "stem",
      title: "Solve Before Peeking",
      body: "For math, coding, physics, or engineering subjects, hide the solution and struggle with each problem for at least 5 minutes first. Practice writing full steps cleanly under time pressure."
    },
    {
      id: "theory-outline",
      category: "theory",
      title: "Turn Notes into Question Prompts",
      body: "For theory-heavy subjects, convert every heading into a practice question (e.g., \"Compare X and Y\" or \"Why did Z happen?\"). Studying with Q&A prompts builds exam-ready answers faster."
    }
  ];

  /* --------------------------------------------------------------------------
     DOM References
     -------------------------------------------------------------------------- */
  const els = {
    sidebar: document.getElementById("studySidebar"),
    drawerBackdrop: document.getElementById("drawerBackdrop"),
    openSidebarBtn: document.getElementById("openSidebarBtn"),
    closeSidebarBtn: document.getElementById("closeSidebarBtn"),
    mobileBadge: document.getElementById("mobileBadge"),

    summarySubject: document.getElementById("summarySubject"),
    summaryExamDate: document.getElementById("summaryExamDate"),
    summaryDaysLeft: document.getElementById("summaryDaysLeft"),
    summaryHours: document.getElementById("summaryHours"),
    summaryChapters: document.getElementById("summaryChapters"),
    profileStatusBadge: document.getElementById("profileStatusBadge"),

    progressPercentText: document.getElementById("progressPercentText"),
    progressTrack: document.getElementById("progressTrack"),
    progressBarFill: document.getElementById("progressBarFill"),
    progressCaption: document.getElementById("progressCaption"),

    headerStatusText: document.getElementById("headerStatusText"),
    chatMessages: document.getElementById("chatMessages"),
    suggestionChips: document.getElementById("suggestionChips"),
    chatForm: document.getElementById("chatForm"),
    userInput: document.getElementById("userInput"),
    sendBtn: document.getElementById("sendBtn"),

    headerRestartBtn: document.getElementById("headerRestartBtn"),
    sidebarRestartBtn: document.getElementById("sidebarRestartBtn"),
    restartModal: document.getElementById("restartModal"),
    cancelRestartBtn: document.getElementById("cancelRestartBtn"),
    confirmRestartBtn: document.getElementById("confirmRestartBtn")
  };

  let state = createInitialState();
  let isTyping = false;

  /* --------------------------------------------------------------------------
     State Management
     -------------------------------------------------------------------------- */
  function createInitialState() {
    return {
      profile: {
        subject: null,
        examDateISO: null,
        dailyHours: null,
        chapters: null
      },
      plan: null,            // Generated timetable object
      completedDayIds: [],   // Array of day numbers checked off by student
      awaitingField: "subject",
      lastIntent: null,
      shownTipIds: [],
      messages: []           // Stored message history for persistence
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Ignore storage quota or privacy mode errors gracefully.
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.profile || !Array.isArray(parsed.messages)) {
        return null;
      }
      return Object.assign(createInitialState(), parsed);
    } catch (err) {
      return null;
    }
  }

  /* --------------------------------------------------------------------------
     Date Utility Functions (using local midnight to avoid timezone bugs)
     -------------------------------------------------------------------------- */
  function getTodayLocal() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function fromISODate(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    // Reject rolled-over invalid dates like 2026-02-30.
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
      return null;
    }
    return dt;
  }

  function addDays(date, days) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  }

  function daysBetween(startDate, endDate) {
    const msPerDay = 24 * 60 * 60 * 1000;
    const utcStart = Date.UTC(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const utcEnd = Date.UTC(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    return Math.round((utcEnd - utcStart) / msPerDay);
  }

  function formatDisplayDate(iso) {
    const dt = fromISODate(iso);
    if (!dt) return "Unknown";
    return dt.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  function formatShortDate(date) {
    return date.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short"
    });
  }

  function getFutureISO(offsetDays) {
    return toISODate(addDays(getTodayLocal(), offsetDays));
  }

  function formatTimeNow() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function formatHours(value) {
    if (value == null || Number.isNaN(value)) return "0 hrs";
    const rounded = Math.round(value * 10) / 10;
    const label = rounded === 1 ? "hr" : "hrs";
    return `${rounded} ${label}`;
  }

  /* --------------------------------------------------------------------------
     Text Normalization & Intent Recognition Engine
     Scores each user message against weighted patterns and conversation context.
     -------------------------------------------------------------------------- */
  function normalizeText(text) {
    return text
      .toLowerCase()
      .replace(/[’']/g, "'")
      .replace(/[^\w\s./:-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function detectIntent(rawText, currentState, extracted) {
    const text = normalizeText(rawText);
    const hasEntities = Object.keys(extracted.fields).length > 0;
    const hasProgressAction = extracted.progressUpdate !== null;
    const scores = {
      restart: 0,
      log_progress: 0,
      check_progress: 0,
      show_timetable: 0,
      revision_tips: 0,
      create_plan: 0,
      update_plan: 0,
      help: 0,
      greeting: 0,
      thanks: 0,
      affirm: 0,
      deny: 0
    };

    const rules = [
      { intent: "restart", weight: 10, pattern: /\b(restart|start over|reset|clear chat|new chat|begin again|wipe)\b/ },
      { intent: "log_progress", weight: 8, pattern: /\b(i finished|finished|completed|done with|marked|studied|wrapped up|tick off|mark day|mark next|complete day|chapter done)\b/ },
      { intent: "check_progress", weight: 9, pattern: /\b(progress|how am i doing|how far|status|days left|countdown|left to study|remaining|behind|on track|how much left|percentage|percent)\b/ },
      { intent: "show_timetable", weight: 8, pattern: /\b(show|view|see|display|open|print|download|resend|repeat)\b.*\b(timetable|schedule|plan|calendar|routine)\b/ },
      { intent: "show_timetable", weight: 7, pattern: /^(my |the )?(timetable|schedule|plan|study plan)$/ },
      { intent: "revision_tips", weight: 9, pattern: /\b(tip|tips|advice|revise|revision|memorize|memorise|remember|focus|concentrat|pomodoro|procrastinat|distract|stress|anxious|nervous|motivat|burnout|sleep|cram|last minute|exam day|active recall|flashcard|how to study|study better|technique|strategy|hack)\b/ },
      { intent: "create_plan", weight: 8, pattern: /\b(create|make|build|generate|new|start|prepare|need|want|help me)\b.*\b(plan|timetable|schedule|routine|exam)\b/ },
      { intent: "create_plan", weight: 6, pattern: /\b(study plan|timetable|exam prep|plan my study|study schedule)\b/ },
      { intent: "update_plan", weight: 8, pattern: /\b(change|update|edit|modify|adjust|reschedule|switch|actually|instead|postpone|moved|prepone|extend)\b/ },
      { intent: "help", weight: 7, pattern: /\b(help|what can you do|how does this work|commands|options|guide|instructions|features)\b/ },
      { intent: "greeting", weight: 6, pattern: /^(hi|hello|hey|hiya|yo|sup|good morning|good afternoon|good evening|greetings)\b/ },
      { intent: "thanks", weight: 7, pattern: /\b(thank you|thanks|thx|appreciate it|awesome|great help|helpful|cheers)\b/ },
      { intent: "affirm", weight: 5, pattern: /^(yes|yeah|yep|sure|ok|okay|sounds good|go ahead|please|definitely|yup)$/ },
      { intent: "deny", weight: 5, pattern: /^(no|nope|not now|nah|later|cancel|never mind)$/ }
    ];

    for (const rule of rules) {
      if (rule.pattern.test(text)) {
        scores[rule.intent] += rule.weight;
      }
    }

    // Extra boost when progress extraction matched a concrete day/chapter number.
    if (hasProgressAction) {
      scores.log_progress += 6;
    }

    // Prevent "update_plan" from stealing a clear tip/progress request.
    if (scores.revision_tips > 0 && scores.revision_tips >= scores.update_plan) {
      scores.update_plan = 0;
    }

    // Find highest scoring intent.
    let bestIntent = "fallback";
    let bestScore = 0;
    for (const [intent, score] of Object.entries(scores)) {
      if (score > bestScore) {
        bestScore = score;
        bestIntent = intent;
      }
    }

    // If entities were extracted (e.g., exam date, hours, chapters) and there is
    // no stronger explicit command like restart or tips, treat as info/update.
    const explicitCommands = ["restart", "revision_tips", "check_progress", "log_progress", "show_timetable"];
    if (hasEntities && !explicitCommands.includes(bestIntent)) {
      if (currentState.plan || scores.update_plan > 0) {
        return "update_plan";
      }
      return "provide_info";
    }

    // If waiting for subject and the user gives a short plain phrase with no command,
    // interpret it directly as providing info.
    if (bestIntent === "fallback" && currentState.awaitingField && !isLikelyQuestion(rawText)) {
      return "provide_info";
    }

    // Edge case: "my exam is tomorrow" has "exam" -> create_plan, but also has an entity.
    if (bestIntent === "create_plan" && hasEntities) {
      return currentState.plan ? "update_plan" : "provide_info";
    }

    // Edge case: "hi, I need a plan for Biology" -> prefer provide_info or create_plan over greeting.
    if (bestIntent === "greeting" && (scores.create_plan > 0 || hasEntities)) {
      return hasEntities ? "provide_info" : "create_plan";
    }

    return bestScore > 0 ? bestIntent : "fallback";
  }

  function isLikelyQuestion(text) {
    const trimmed = text.trim();
    return (
      trimmed.endsWith("?") ||
      /^(what|why|how|when|where|who|can|could|should|do|does|is|are)\b/i.test(trimmed)
    );
  }

  /* --------------------------------------------------------------------------
     Information Extraction Engine
     Extracts subject, exam date, daily study hours, chapters, and progress
     updates from natural student sentences or short replies.
     -------------------------------------------------------------------------- */
  function extractEntities(rawText, currentState) {
    const result = {
      fields: {},          // Valid or candidate fields found in this message
      dateError: null,     // Specific parse/validation error if a date attempt failed
      hoursError: null,    // Specific error if hours attempt was invalid
      chaptersError: null, // Specific error if chapters attempt was invalid
      subjectError: null,
      progressUpdate: null // { type: 'days' | 'chapters' | 'next', count: number }
    };

    const text = rawText.trim();
    const lower = text.toLowerCase();

    // 1) Progress logging (e.g., "finished day 1", "I completed 3 chapters", "done with chapter 2")
    const dayDoneMatch = lower.match(/\b(?:finished|completed|done with|mark|checked off)\s+(?:day\s*)?(\d{1,3})\b/);
    const nextDayMatch = /\b(mark next day|next day done|finished today|done for today|completed today)\b/.test(lower);
    const chaptersDoneMatch = lower.match(/\b(?:finished|completed|studied|done with)\s+(\d{1,3})\s*(?:chapters?|topics?|units?|lessons?)\b/);

    if (nextDayMatch) {
      result.progressUpdate = { type: "next", count: 1 };
    } else if (chaptersDoneMatch && /\b(finished|completed|studied|done with)\b/.test(lower)) {
      result.progressUpdate = { type: "chapters", count: parseInt(chaptersDoneMatch[1], 10) };
    } else if (dayDoneMatch && lower.includes("day")) {
      result.progressUpdate = { type: "day", dayNumber: parseInt(dayDoneMatch[1], 10) };
    }

    // 2) Exam date extraction (try explicit and natural formats)
    const parsedDate = extractExamDate(text, currentState.awaitingField === "examDateISO");
    if (parsedDate) {
      if (parsedDate.valid) {
        result.fields.examDateISO = parsedDate.iso;
      } else if (parsedDate.attempted) {
        result.dateError = parsedDate.error;
      }
    }

    // 3) Daily study hours extraction
    const parsedHours = extractDailyHours(text, currentState.awaitingField === "dailyHours");
    if (parsedHours) {
      if (parsedHours.valid) {
        result.fields.dailyHours = parsedHours.value;
      } else if (parsedHours.attempted) {
        result.hoursError = parsedHours.error;
      }
    }

    // 4) Chapters / topics count extraction
    const parsedChapters = extractChapters(
      text,
      currentState.awaitingField === "chapters",
      Boolean(result.progressUpdate && result.progressUpdate.type === "chapters")
    );
    if (parsedChapters) {
      if (parsedChapters.valid) {
        result.fields.chapters = parsedChapters.value;
      } else if (parsedChapters.attempted) {
        result.chaptersError = parsedChapters.error;
      }
    }

    // 5) Subject extraction (explicit phrasing OR contextual reply)
    const parsedSubject = extractSubject(text, currentState, result);
    if (parsedSubject) {
      if (parsedSubject.valid) {
        result.fields.subject = parsedSubject.value;
      } else if (parsedSubject.attempted) {
        result.subjectError = parsedSubject.error;
      }
    }

    return result;
  }

  function extractExamDate(text, expectDate) {
    const today = getTodayLocal();
    const lower = text.toLowerCase();

    let candidateDate = null;
    let attempted = false;

    // Relative dates
    if (/\bday after tomorrow\b/.test(lower)) {
      candidateDate = addDays(today, 2);
      attempted = true;
    } else if (/\btomorrow\b/.test(lower)) {
      candidateDate = addDays(today, 1);
      attempted = true;
    } else if (/\btoday\b/.test(lower) && (expectDate || /\bexam\b/.test(lower))) {
      candidateDate = today;
      attempted = true;
    } else if (/\bin\s+(\d{1,3})\s*(days?|d)\b/.test(lower)) {
      const n = parseInt(lower.match(/\bin\s+(\d{1,3})\s*(?:days?|d)\b/)[1], 10);
      candidateDate = addDays(today, n);
      attempted = true;
    } else if (/\bin\s+(\d{1,2})\s*(weeks?|wks?)\b/.test(lower)) {
      const n = parseInt(lower.match(/\bin\s+(\d{1,2})\s*(?:weeks?|wks?)\b/)[1], 10);
      candidateDate = addDays(today, n * 7);
      attempted = true;
    } else if (/\bnext week\b/.test(lower)) {
      candidateDate = addDays(today, 7);
      attempted = true;
    }

    // Weekday phrase: "next Monday", "on Friday"
    if (!attempted) {
      const wdMatch = lower.match(/\b(?:next|this|on)\s+(sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thurs|friday|fri|saturday|sat)\b/);
      if (wdMatch) {
        const targetDay = WEEKDAY_MAP[wdMatch[1]];
        let diff = (targetDay - today.getDay() + 7) % 7;
        if (diff === 0 || lower.includes(`next ${wdMatch[1]}`)) {
          diff = diff === 0 ? 7 : diff;
        }
        candidateDate = addDays(today, diff);
        attempted = true;
      }
    }

    // ISO format: YYYY-MM-DD or YYYY/MM/DD
    if (!attempted) {
      const isoMatch = text.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/);
      if (isoMatch) {
        attempted = true;
        const y = parseInt(isoMatch[1], 10);
        const m = parseInt(isoMatch[2], 10);
        const d = parseInt(isoMatch[3], 10);
        candidateDate = buildStrictDate(y, m - 1, d);
        if (!candidateDate) {
          return {
            valid: false,
            attempted: true,
            error: `That date (**${isoMatch[0]}**) doesn't exist on the calendar. Please try a real date like \`${getFutureISO(14)}\`.`
          };
        }
      }
    }

    // Numeric format: DD/MM/YYYY or DD-MM-YYYY (with smart handling if second > 12)
    if (!attempted) {
      const dmyMatch = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/);
      if (dmyMatch) {
        attempted = true;
        let p1 = parseInt(dmyMatch[1], 10);
        let p2 = parseInt(dmyMatch[2], 10);
        const y = parseInt(dmyMatch[3], 10);
        let day = p1;
        let month = p2;
        if (p1 <= 12 && p2 > 12) {
          // Clearly MM/DD/YYYY (e.g., 12/28/2026)
          month = p1;
          day = p2;
        }
        candidateDate = buildStrictDate(y, month - 1, day);
        if (!candidateDate) {
          return {
            valid: false,
            attempted: true,
            error: `I couldn't recognize **${dmyMatch[0]}** as a valid calendar date. Try \`DD/MM/YYYY\` or \`YYYY-MM-DD\` (e.g. \`${getFutureISO(14)}\`).`
          };
        }
      }
    }

    // Written month formats: "28 Dec 2026", "28th December", "Dec 28, 2026"
    if (!attempted) {
      const monthNames = Object.keys(MONTH_MAP).join("|");
      const dayFirstRegex = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNames})(?:\\s*,?\\s*(\\d{4}))?\\b`, "i");
      const monthFirstRegex = new RegExp(`\\b(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*,?\\s*(\\d{4}))?\\b`, "i");

      const dfMatch = text.match(dayFirstRegex);
      const mfMatch = text.match(monthFirstRegex);

      if (dfMatch || mfMatch) {
        attempted = true;
        let day, monthStr, year;
        if (dfMatch) {
          day = parseInt(dfMatch[1], 10);
          monthStr = dfMatch[2].toLowerCase();
          year = dfMatch[3] ? parseInt(dfMatch[3], 10) : null;
        } else {
          monthStr = mfMatch[1].toLowerCase();
          day = parseInt(mfMatch[2], 10);
          year = mfMatch[3] ? parseInt(mfMatch[3], 10) : null;
        }
        const monthIndex = MONTH_MAP[monthStr];
        const explicitYear = year !== null;
        const resolvedYear = explicitYear ? year : today.getFullYear();

        candidateDate = buildStrictDate(resolvedYear, monthIndex, day);
        if (!candidateDate) {
          return {
            valid: false,
            attempted: true,
            error: `That date doesn't appear to be valid on the calendar. Please double-check the day and month (for example, \`${getFutureISO(14)}\`).`
          };
        }
        // If no year was typed and the date already passed this year, assume next year.
        if (!explicitYear && daysBetween(today, candidateDate) < 0) {
          const nextYearDate = buildStrictDate(resolvedYear + 1, monthIndex, day);
          if (nextYearDate) candidateDate = nextYearDate;
        }
      }
    }

    // If we're specifically waiting for the exam date and nothing matched:
    if (!attempted && expectDate) {
      // Only flag as a date error if it doesn't look like another valid command or greeting.
      const looksLikeCommand = /\b(tip|tips|advice|help|progress|restart|reset|hi|hello|hey|thanks|timetable|schedule|hours?|hrs?|chapters?|topics?)\b/i.test(text);
      if (!looksLikeCommand && !isLikelyQuestion(text)) {
        return {
          valid: false,
          attempted: true,
          error: `I couldn't parse **${escapeInline(text)}** as a date. Try something like \`${getFutureISO(14)}\`, \`28 Dec 2026\`, or \`in 12 days\`.`
        };
      }
    }

    if (!attempted) return null;

    return validateExamDate(candidateDate);
  }

  function buildStrictDate(year, monthIndex, day) {
    if (year < 1900 || year > 2100) return null;
    if (monthIndex < 0 || monthIndex > 11) return null;
    if (day < 1 || day > 31) return null;
    const dt = new Date(year, monthIndex, day);
    if (dt.getFullYear() !== year || dt.getMonth() !== monthIndex || dt.getDate() !== day) {
      return null;
    }
    return dt;
  }

  function validateExamDate(dateObj) {
    const today = getTodayLocal();
    const diff = daysBetween(today, dateObj);

    if (diff < 0) {
      return {
        valid: false,
        attempted: true,
        error: `**${formatDisplayDate(toISODate(dateObj))}** is in the past! Please enter today or an upcoming exam date (e.g. \`${getFutureISO(10)}\`).`
      };
    }
    if (diff > 730) {
      return {
        valid: false,
        attempted: true,
        error: `That date is over 2 years away (${diff} days). Please enter an exam date within the next 2 years for a practical timetable.`
      };
    }
    return { valid: true, attempted: true, iso: toISODate(dateObj), daysLeft: diff };
  }

  function extractDailyHours(text, expectHours) {
    const lower = text.toLowerCase();

    // Check minutes first (e.g., "90 mins per day", "120 minutes")
    const minMatch = lower.match(/\b(-?\d+(?:\.\d+)?)\s*(?:minutes?|mins?)\b/);
    if (minMatch) {
      const mins = parseFloat(minMatch[1]);
      return validateDailyHours(mins / 60);
    }

    // Check explicit hours phrases: "3 hours", "2.5 hrs/day", "4h", or "hours to 2.5"
    const hrMatch = lower.match(/(-?\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|h)\b(?:\s*(?:per|a|each|\/)?\s*day)?/);
    if (hrMatch) {
      return validateDailyHours(parseFloat(hrMatch[1]));
    }
    const hrPrefixMatch = lower.match(/\b(?:daily\s+)?(?:hours?|hrs?|study time)\s*(?:to|is|=|:)\s*(-?\d+(?:\.\d+)?)\b/);
    if (hrPrefixMatch) {
      return validateDailyHours(parseFloat(hrPrefixMatch[1]));
    }

    // Plain number ONLY when the bot is currently asking for daily hours
    if (expectHours) {
      const cleanNumber = lower.match(/^\s*(?:about|around|maybe|roughly|only)?\s*(-?\d+(?:\.\d+)?)\s*$/);
      if (cleanNumber) {
        return validateDailyHours(parseFloat(cleanNumber[1]));
      }
      const looksLikeCommand = /\b(tip|tips|advice|help|progress|restart|reset|hi|hello|hey|thanks|timetable|schedule|chapters?|topics?)\b/i.test(text);
      if (!looksLikeCommand && !isLikelyQuestion(text) && !/\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/.test(text)) {
        // Avoid colliding if they typed a date or month name.
        const hasMonth = Object.keys(MONTH_MAP).some((m) => new RegExp(`\\b${m}\\b`, "i").test(text));
        if (!hasMonth) {
          return {
            valid: false,
            attempted: true,
            error: `Please enter your daily study time as a number of hours between **0.5** and **16** (for example: \`2\`, \`3.5\`, or \`90 mins\`).`
          };
        }
      }
    }

    return null;
  }

  function validateDailyHours(hours) {
    if (Number.isNaN(hours)) {
      return {
        valid: false,
        attempted: true,
        error: "I couldn't read those study hours. Please enter a number between **0.5** and **16**."
      };
    }
    if (hours <= 0) {
      return {
        valid: false,
        attempted: true,
        error: "Daily study hours need to be greater than **0**. Even **0.5 hours** (30 mins) a day counts!"
      };
    }
    if (hours < 0.5) {
      return {
        valid: false,
        attempted: true,
        error: "Let's aim for at least **0.5 hours** (30 minutes) per day so you can make steady progress."
      };
    }
    if (hours > 16) {
      return {
        valid: false,
        attempted: true,
        error: `**${Math.round(hours * 10) / 10} hours/day** doesn't leave enough time to sleep and recover! Please choose a realistic limit between **0.5** and **16 hours/day**.`
      };
    }
    return {
      valid: true,
      attempted: true,
      value: Math.round(hours * 10) / 10
    };
  }

  function extractChapters(text, expectChapters, isProgressChapterLog) {
    if (isProgressChapterLog) return null;

    const lower = text.toLowerCase();
    const chMatch = lower.match(/(-?\d+(?:\.\d+)?)\s*(?:chapters?|topics?|units?|lessons?|modules?|lectures?|sections?)\b/);
    if (chMatch) {
      return validateChapters(parseFloat(chMatch[1]));
    }
    const chPrefixMatch = lower.match(/\b(?:chapters?|topics?|units?|lessons?)\s*(?:to|is|=|:)\s*(-?\d+(?:\.\d+)?)\b/);
    if (chPrefixMatch) {
      return validateChapters(parseFloat(chPrefixMatch[1]));
    }

    if (expectChapters) {
      const cleanNumber = lower.match(/^\s*(?:about|around|only|total|i have)?\s*(-?\d+(?:\.\d+)?)\s*$/);
      if (cleanNumber) {
        return validateChapters(parseFloat(cleanNumber[1]));
      }
      const looksLikeCommand = /\b(tip|tips|advice|help|progress|restart|reset|hi|hello|hey|thanks|timetable|schedule|hours?|hrs?)\b/i.test(text);
      if (!looksLikeCommand && !isLikelyQuestion(text)) {
        const hasMonth = Object.keys(MONTH_MAP).some((m) => new RegExp(`\\b${m}\\b`, "i").test(text));
        if (!hasMonth && !/\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/.test(text)) {
          return {
            valid: false,
            attempted: true,
            error: "Please enter the number of chapters or topics as a whole number between **1** and **100** (for example: `8` or `12 chapters`)."
          };
        }
      }
    }

    return null;
  }

  function validateChapters(count) {
    if (Number.isNaN(count)) {
      return {
        valid: false,
        attempted: true,
        error: "Please enter a valid whole number of chapters between **1** and **100**."
      };
    }
    if (!Number.isInteger(count)) {
      return {
        valid: false,
        attempted: true,
        error: `Please enter a whole number of chapters/topics (like \`${Math.ceil(count)}\` instead of \`${count}\`).`
      };
    }
    if (count < 1) {
      return {
        valid: false,
        attempted: true,
        error: "You need at least **1 chapter or topic** to build a study timetable."
      };
    }
    if (count > 100) {
      return {
        valid: false,
        attempted: true,
        error: `**${count} chapters** is quite huge for a single exam plan! Please enter a number between **1** and **100** (or group smaller subtopics together).`
      };
    }
    return { valid: true, attempted: true, value: count };
  }

  function extractSubject(text, currentState, extractedSoFar) {
    const clean = text.trim();
    const lower = clean.toLowerCase();

    // Never grab clear bot commands as subject names.
    const isCommandPhrase = /^(hi|hello|hey|help|restart|reset|start over|thanks|thank you|yes|no|ok|okay|show my timetable|show timetable|check progress|check my progress|create a study plan|create plan|give me revision tips|revision tips|study tips|another tip)$/i.test(lower);
    if (isCommandPhrase || isLikelyQuestion(clean)) return null;

    // 1) Explicit subject phrasing anywhere in a sentence
    const explicitPatterns = [
      /\b(?:subject(?:\s+is)?|exam\s+(?:is\s+)?(?:for|in|on)|studying|preparing\s+for|learning|revising|test\s+(?:is\s+)?(?:in|on|for)|plan\s+for|change\s+subject\s+to|update\s+subject\s+to)\s+(?:my\s+)?([a-zA-Z][a-zA-Z0-9\s&+'().-]{1,48}?)(?=\s*(?:,|;|\bexam\b|\bon\b|\bdate\b|\bin\s+\d|\bnext\b|\btomorrow\b|\bwith\b|\band\b|\bfor\s+\d|\b\d+\s*(?:hours?|hrs?|chapters?|topics?|units?)|\.\s|$))/i,
      /\b(?:i\s+have\s+(?:a|an)\s+)([a-zA-Z][a-zA-Z0-9\s&+'().-]{1,40}?)\s+exam\b/i
    ];

    for (const pattern of explicitPatterns) {
      const m = clean.match(pattern);
      if (m && m[1]) {
        const candidate = tidySubjectName(m[1]);
        if (candidate && !isReservedSubjectWord(candidate)) {
          return validateSubject(candidate);
        }
      }
    }

    // 2) Multi-detail comma-separated opening like "Data Structures, exam on 2026-12-28, 3 hours, 8 chapters"
    if (clean.includes(",") && !currentState.profile.subject) {
      const firstSegment = tidySubjectName(clean.split(",")[0]);
      const looksLikeDataSegment = /\b(\d{4}[-/]\d{1,2}|\d+\s*(?:hours?|hrs?|mins?|chapters?|topics?|units?)|tomorrow|exam)\b/i.test(firstSegment);
      if (firstSegment && !looksLikeDataSegment && !isReservedSubjectWord(firstSegment)) {
        const check = validateSubject(firstSegment);
        if (check.valid) return check;
      }
    }

    // 3) Contextual reply when the bot specifically asked for the subject
    if (currentState.awaitingField === "subject") {
      // Avoid throwing a double subject error if the user tried typing a date/hour/chapter.
      if (extractedSoFar.dateError || extractedSoFar.hoursError || extractedSoFar.chaptersError) {
        return null;
      }
      // Only treat as subject if we didn't just capture a different command/entity alone.
      const hasOnlyOtherFields =
        !extractedSoFar.fields.subject &&
        (extractedSoFar.fields.examDateISO || extractedSoFar.fields.dailyHours || extractedSoFar.fields.chapters);
      if (hasOnlyOtherFields && clean.length < 30) {
        return null;
      }
      // Strip trailing date/hour/chapter chunks if user answered multiple fields without commas.
      const stripped = clean
        .replace(/\b(?:my\s+)?exam\b.*$/i, "")
        .replace(/\b\d+(?:\.\d+)?\s*(?:hours?|hrs?|mins?|chapters?|topics?|units?).*$/i, "")
        .replace(/\bon\s+\d{1,4}[-/]\d{1,2}[-/]\d{1,4}.*$/i, "")
        .trim();
      const candidate = tidySubjectName(stripped || clean);
      if (isReservedSubjectWord(candidate)) return null;
      return validateSubject(candidate);
    }

    return null;
  }

  function tidySubjectName(str) {
    return str
      .replace(/^(my|the|a|an|for|in|of|about|subject|course|class)\s+/i, "")
      .replace(/[.!?,;:\s]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isReservedSubjectWord(str) {
    const lower = str.toLowerCase();
    return [
      "tip", "tips", "revision", "revision tips", "study tips", "advice",
      "progress", "my progress", "timetable", "schedule", "plan", "study plan",
      "skip", "none", "idk", "nothing", "help", "restart", "reset", "tomorrow", "today",
      "a study plan", "my study plan"
    ].includes(lower);
  }

  function validateSubject(name) {
    if (!name || name.length < 2) {
      return {
        valid: false,
        attempted: true,
        error: "Please enter a valid subject name (at least 2 letters, like **Data Structures** or **Biology**)."
      };
    }
    if (name.length > 60) {
      return {
        valid: false,
        attempted: true,
        error: "That subject name is a bit long—could you shorten it to under **60 characters**?"
      };
    }
    if (!/[a-zA-Z]{2,}/.test(name)) {
      return {
        valid: false,
        attempted: true,
        error: "A subject name needs letters—try something like **Calculus**, **Physics 101**, or **Economics**."
      };
    }
    // Clean title-case nicely for short lowercase inputs while preserving acronyms like DBMS / CS101.
    const formatted = name
      .split(" ")
      .map((word) => {
        if (word === word.toUpperCase() && word.length >= 2) return word;
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(" ");
    return { valid: true, attempted: true, value: formatted };
  }

  /* --------------------------------------------------------------------------
     Context Helper: Which required field is still missing?
     -------------------------------------------------------------------------- */
  function getMissingFields(profile) {
    return REQUIRED_FIELDS.filter((field) => profile[field] === null || profile[field] === undefined);
  }

  function getFieldPrompt(field, profile) {
    const subjectLabel = profile.subject ? ` for **${escapeInline(profile.subject)}**` : "";
    switch (field) {
      case "subject":
        return {
          text: `Which **subject** are you preparing for?`,
          hint: "You can type something like **Data Structures**, **Organic Chemistry**, or **Macroeconomics**.",
          chips: ["Data Structures", "Biology", "Calculus", "Database Systems"]
        };
      case "examDateISO":
        return {
          text: `When is your exam${subjectLabel}?`,
          hint: `Enter a date like \`${getFutureISO(14)}\`, \`28 Dec 2026\`, or \`in 10 days\`.`,
          chips: ["In 7 days", "In 14 days", "In 21 days", "In 30 days"]
        };
      case "dailyHours":
        return {
          text: `How many **hours per day** can you realistically study${subjectLabel}?`,
          hint: "Choose anything from **0.5** to **16 hours/day** (e.g., `2.5 hours` or `90 mins`).",
          chips: ["1.5 hours/day", "2 hours/day", "3 hours/day", "4 hours/day"]
        };
      case "chapters":
        return {
          text: `How many **chapters or topics** do you need to complete${subjectLabel}?`,
          hint: "Enter a whole number between **1** and **100** (e.g., `8 chapters`).",
          chips: ["5 chapters", "8 chapters", "12 chapters", "15 chapters"]
        };
      default:
        return { text: "", hint: "", chips: [] };
    }
  }

  /* --------------------------------------------------------------------------
     Personalized Study Timetable Generator
     Creates a realistic, balanced schedule with learning, spaced revision,
     mock practice, and exam-eve buffer days.
     -------------------------------------------------------------------------- */
  function generateTimetable(profile) {
    const today = getTodayLocal();
    const examDate = fromISODate(profile.examDateISO);
    const daysLeft = Math.max(0, daysBetween(today, examDate));
    const chapters = profile.chapters;
    const dailyHours = profile.dailyHours;

    // Study days before the exam (if exam is today, create a 1-day rapid review).
    const studyDayCount = daysLeft === 0 ? 1 : daysLeft;
    const totalHours = Math.round(studyDayCount * dailyHours * 10) / 10;
    const hoursPerChapter = Math.round((totalHours / chapters) * 10) / 10;

    // Determine workload pace badge
    let paceLabel = "Balanced Pace";
    let paceLevel = "balanced";
    if (daysLeft <= 1 || hoursPerChapter < 0.75) {
      paceLabel = "Cram Alert";
      paceLevel = "cram";
    } else if (hoursPerChapter < 1.5 || daysLeft <= 3) {
      paceLabel = "Intensive";
      paceLevel = "intensive";
    } else if (hoursPerChapter >= 4) {
      paceLabel = "Relaxed Pace";
      paceLevel = "relaxed";
    }

    const warnings = [];
    if (daysLeft === 0) {
      warnings.push("Your exam is today! This is a rapid high-impact review sheet—focus only on key formulas, summaries, and staying calm.");
    } else if (hoursPerChapter < 0.8) {
      warnings.push(`You only have about ${hoursPerChapter} hrs per chapter. Prioritize high-weightage topics and past exam questions first, or consider increasing daily hours.`);
    } else if (dailyHours >= 9) {
      warnings.push(`Studying ${dailyHours} hrs/day is very intense. Make sure to take 10-minute breaks every hour and protect your sleep.`);
    }

    const schedule = [];

    // Case A: Exam is today (0 days left)
    if (daysLeft === 0) {
      schedule.push({
        dayNumber: 1,
        dateLabel: formatShortDate(today),
        type: "exam",
        typeLabel: "Exam Day",
        focus: `Rapid overview of Chapters 1–${chapters}: formulas, key definitions & weak spots`,
        tip: "Keep calm, avoid learning brand-new heavy material, and trust your preparation.",
        hours: dailyHours
      });
    }
    // Case B: Very tight timeline (1–2 days left)
    else if (studyDayCount <= 2) {
      for (let d = 0; d < studyDayCount; d++) {
        const startCh = Math.floor((d * chapters) / studyDayCount) + 1;
        const endCh = Math.floor(((d + 1) * chapters) / studyDayCount);
        const chText = startCh === endCh ? `Chapter ${startCh}` : `Chapters ${startCh}–${endCh}`;
        const isLast = d === studyDayCount - 1;

        schedule.push({
          dayNumber: d + 1,
          dateLabel: formatShortDate(addDays(today, d)),
          type: isLast ? "mock" : "learn",
          typeLabel: isLast ? "Final Review" : "Priority Study",
          focus: isLast
            ? `${chText} + quick scan of past questions & error notes`
            : `High-priority concepts in ${chText}`,
          tip: isLast
            ? "Spend the last 25% of your time on flashcards and finish early for sleep."
            : "Use active recall and solved examples instead of passive rereading.",
          hours: dailyHours
        });
      }
    }
    // Case C: Standard / spacious timeline (3+ study days)
    else {
      // Reserve buffer days for mock tests / light exam-eve recap.
      const hasExamEveDay = studyDayCount >= 4;
      const hasMockDay = studyDayCount >= 6;
      const extraReviewDays = studyDayCount >= 14 ? Math.max(1, Math.floor((studyDayCount - 2) * 0.2)) : studyDayCount >= 9 ? 1 : 0;

      const reservedEndDays = (hasExamEveDay ? 1 : 0) + (hasMockDay ? 1 : 0);
      const mainWindow = studyDayCount - reservedEndDays;

      // Distribute chapters across learning days while weaving in spaced review days.
      const reviewIndices = new Set();

      if (extraReviewDays > 0) {
        for (let r = 1; r <= extraReviewDays; r++) {
          const idx = Math.min(mainWindow - 1, Math.round((r * mainWindow) / (extraReviewDays + 1)) - 1);
          reviewIndices.add(Math.max(1, idx));
        }
      }

      // Compute actual number of learning slots based on unique review positions.
      const actualLearnSlots = Math.max(1, mainWindow - reviewIndices.size);
      let learnCounter = 0;
      let highestChapterCovered = 0;

      for (let d = 0; d < mainWindow; d++) {
        const dayDate = addDays(today, d);
        if (reviewIndices.has(d) && highestChapterCovered >= 1) {
          const rangeText = highestChapterCovered === 1
            ? "Chapter 1"
            : `Chapters 1–${highestChapterCovered}`;
          schedule.push({
            dayNumber: d + 1,
            dateLabel: formatShortDate(dayDate),
            type: "review",
            typeLabel: "Spaced Review",
            focus: `Revise ${rangeText} with active recall & practice questions`,
            tip: "Test yourself without notes first—focus extra time on weak spots.",
            hours: dailyHours
          });
        } else {
          const startCh = Math.floor((learnCounter * chapters) / actualLearnSlots) + 1;
          const endCh = Math.floor(((learnCounter + 1) * chapters) / actualLearnSlots);
          learnCounter++;

          let focusText = "";
          let tipText = "";
          if (startCh <= endCh) {
            highestChapterCovered = Math.max(highestChapterCovered, endCh);
            if (startCh === endCh) {
              focusText = `Deep study: Chapter ${startCh} + summary notes`;
              tipText = "Break concepts into Q&A flashcards as you finish.";
            } else {
              focusText = `Study Chapters ${startCh}–${endCh}`;
              tipText = `Aim for ~${formatHours(dailyHours / (endCh - startCh + 1))} per chapter plus short breaks.`;
            }
          } else {
            // More learning days than chapters: assign focused mastery / practice for one chapter.
            const practiceCh = ((learnCounter - 1) % chapters) + 1;
            focusText = `Practice & problem-solving: Chapter ${practiceCh}`;
            tipText = "Solve exercises from memory and log any tricky mistakes.";
          }

          schedule.push({
            dayNumber: d + 1,
            dateLabel: formatShortDate(dayDate),
            type: "learn",
            typeLabel: "Study",
            focus: focusText,
            tip: tipText,
            hours: dailyHours
          });
        }
      }

      if (hasMockDay) {
        const idx = mainWindow;
        schedule.push({
          dayNumber: idx + 1,
          dateLabel: formatShortDate(addDays(today, idx)),
          type: "mock",
          typeLabel: "Mock Test",
          focus: `Full timed mock exam (Chapters 1–${chapters}) & mistake review`,
          tip: "Simulate real exam timing, then review every missed question.",
          hours: dailyHours
        });
      }

      if (hasExamEveDay) {
        const idx = studyDayCount - 1;
        const lightHours = Math.max(1, Math.round(Math.min(dailyHours, 3) * 10) / 10);
        schedule.push({
          dayNumber: idx + 1,
          dateLabel: formatShortDate(addDays(today, idx)),
          type: "exam",
          typeLabel: "Exam-Eve Recap",
          focus: `Light recap of summary sheets, formulas & mistake log`,
          tip: "Avoid cramming late tonight. Pack your essentials and get solid sleep!",
          hours: lightHours
        });
      }
    }

    return {
      generatedAt: new Date().toISOString(),
      subject: profile.subject,
      examDateISO: profile.examDateISO,
      daysLeft,
      dailyHours,
      chapters,
      totalDays: schedule.length,
      totalHours,
      hoursPerChapter,
      paceLabel,
      paceLevel,
      warnings,
      schedule
    };
  }

  /* --------------------------------------------------------------------------
     Revision Tip Selector
     Picks tips tailored to user phrasing, subject type, and days remaining.
     -------------------------------------------------------------------------- */
  function selectRevisionTip(rawText, profile, shownTipIds) {
    const lower = rawText.toLowerCase();
    let preferredCategories = [];

    if (/\b(focus|concentrat|pomodoro|distract|phone|procrastinat)\b/.test(lower)) {
      preferredCategories.push("focus");
    }
    if (/\b(memor|remember|recall|flashcard|forget|retain)\b/.test(lower)) {
      preferredCategories.push("memory");
    }
    if (/\b(stress|anxious|nervous|sleep|burnout|tired|calm)\b/.test(lower)) {
      preferredCategories.push("stress");
    }
    if (/\b(cram|last minute|tomorrow|no time|urgent|panic)\b/.test(lower)) {
      preferredCategories.push("cram");
    }
    if (/\b(past paper|mock|exam day|test|marks|grade)\b/.test(lower)) {
      preferredCategories.push("exam");
    }

    // Add urgency-aware default when exam is <= 3 days away.
    if (profile.examDateISO) {
      const dt = fromISODate(profile.examDateISO);
      if (dt && daysBetween(getTodayLocal(), dt) <= 3) {
        preferredCategories.push("cram");
      }
    }

    // Add subject-aware tip category.
    if (profile.subject) {
      const sub = profile.subject.toLowerCase();
      if (/\b(math|calc|algebra|stat|phys|chem|code|program|data structure|algorithm|computer|cs|dbms|network|engineer|account|finance)\b/.test(sub)) {
        preferredCategories.push("stem");
      } else {
        preferredCategories.push("theory");
      }
    }

    let pool = REVISION_TIPS.filter((tip) => preferredCategories.includes(tip.category));
    if (pool.length === 0) pool = REVISION_TIPS.slice();

    // Avoid repeating already-shown tips until all tips in the pool have been seen.
    let unseen = pool.filter((tip) => !shownTipIds.includes(tip.id));
    if (unseen.length === 0) {
      unseen = REVISION_TIPS.filter((tip) => !shownTipIds.includes(tip.id));
    }
    if (unseen.length === 0) {
      // Every tip shown—cycle cleanly starting from the first match.
      state.shownTipIds = [];
      unseen = pool;
    }

    const chosen = unseen[Math.floor(Math.random() * unseen.length)];
    if (!state.shownTipIds.includes(chosen.id)) {
      state.shownTipIds.push(chosen.id);
    }
    return chosen;
  }

  /* --------------------------------------------------------------------------
     Progress Calculation Helper
     -------------------------------------------------------------------------- */
  function getProgressStats() {
    if (!state.plan || !state.plan.schedule || state.plan.schedule.length === 0) {
      const filled = REQUIRED_FIELDS.filter((f) => state.profile[f] !== null && state.profile[f] !== undefined).length;
      return {
        hasPlan: false,
        setupFilled: filled,
        setupTotal: REQUIRED_FIELDS.length,
        completedCount: 0,
        totalDays: 0,
        percent: 0,
        daysLeft: state.profile.examDateISO
          ? Math.max(0, daysBetween(getTodayLocal(), fromISODate(state.profile.examDateISO)))
          : null
      };
    }

    const totalDays = state.plan.schedule.length;
    const validCompleted = state.completedDayIds.filter((id) => id >= 1 && id <= totalDays);
    const completedCount = validCompleted.length;
    const percent = Math.round((completedCount / totalDays) * 100);
    const daysLeft = Math.max(0, daysBetween(getTodayLocal(), fromISODate(state.plan.examDateISO)));

    return {
      hasPlan: true,
      setupFilled: REQUIRED_FIELDS.length,
      setupTotal: REQUIRED_FIELDS.length,
      completedCount,
      totalDays,
      percent,
      daysLeft
    };
  }

  /* --------------------------------------------------------------------------
     Conversation Orchestrator
     Routes intent + extracted entities + validation into a helpful bot reply.
     -------------------------------------------------------------------------- */
  function processUserMessage(rawText) {
    const extracted = extractEntities(rawText, state);
    const intent = detectIntent(rawText, state, extracted);
    state.lastIntent = intent;

    // 1) Restart intent via chat message
    if (intent === "restart") {
      return {
        openRestart: true,
        text: "No problem! Confirm in the popup if you'd like me to clear your conversation and start fresh.",
        chips: state.plan
          ? ["Show my timetable", "Check my progress"]
          : ["Create a study plan", "Give me revision tips"]
      };
    }

    // 2) Capture any valid extracted fields into conversation memory
    const updatedFields = [];
    const validationErrors = [];

    if (extracted.subjectError) validationErrors.push(extracted.subjectError);
    if (extracted.dateError) validationErrors.push(extracted.dateError);
    if (extracted.hoursError) validationErrors.push(extracted.hoursError);
    if (extracted.chaptersError) validationErrors.push(extracted.chaptersError);

    for (const [key, value] of Object.entries(extracted.fields)) {
      if (state.profile[key] !== value) {
        state.profile[key] = value;
        updatedFields.push(key);
      } else if (intent === "provide_info" || intent === "update_plan") {
        updatedFields.push(key);
      }
    }

    // Check if an explicit command should override the setup flow
    if (intent === "revision_tips") {
      const tip = selectRevisionTip(rawText, state.profile, state.shownTipIds);
      const missing = getMissingFields(state.profile);
      const contextLine = state.profile.subject
        ? `Here's a tip tailored for **${escapeInline(state.profile.subject)}**:`
        : "Here's a proven study tip for you:";

      let followUp = "";
      let chips = ["Another revision tip", "Check my progress", "Show my timetable"];
      if (missing.length > 0 && !state.plan) {
        const nextPrompt = getFieldPrompt(missing[0], state.profile);
        followUp = `\n\nWhenever you're ready to continue your timetable: ${nextPrompt.text}`;
        chips = ["Another revision tip", ...nextPrompt.chips.slice(0, 3)];
      }

      return {
        text: `${contextLine}\n\n**${tip.title}**\n${tip.body}${followUp}`,
        callout: { type: "info", text: "Try applying this tip on your very next study session." },
        chips
      };
    }

    if (intent === "log_progress") {
      return handleLogProgress(extracted.progressUpdate);
    }

    if (intent === "check_progress") {
      return handleCheckProgress();
    }

    if (intent === "show_timetable") {
      if (state.plan) {
        return {
          text: `Here is your current **${escapeInline(state.plan.subject)}** study timetable. Tick off each day as you finish it!`,
          showTimetable: true,
          chips: ["Mark next day done", "Check my progress", "Give me revision tips", "Update my plan"]
        };
      }
      const missing = getMissingFields(state.profile);
      const nextPrompt = getFieldPrompt(missing[0], state.profile);
      return {
        text: `You don't have a timetable yet—let's build one quickly!\n\n${nextPrompt.text}`,
        callout: { type: "info", text: nextPrompt.hint },
        chips: nextPrompt.chips
      };
    }

    if (intent === "help") {
      return {
        text: `Here's what **StudyMate AI** can help you do:\n- **Create a study plan** based on your subject, exam date, daily hours, and chapter count.\n- **Update details anytime** (e.g. *"Change my exam date to ${getFutureISO(20)}"* or *"I can study 4 hours a day"*).\n- **Track your progress** (e.g. *"Check my progress"* or *"Mark next day done"*).\n- **Share revision tips** for memory, focus, stress, or last-minute cramming.\n- **Download your timetable** as a text file to keep offline.`,
        chips: state.plan
          ? ["Show my timetable", "Check my progress", "Give me revision tips"]
          : ["Create a study plan", "Give me revision tips"]
      };
    }

    if (intent === "thanks") {
      return {
        text: "You're very welcome! Keep going one study block at a time—you've got this.",
        chips: state.plan
          ? ["Check my progress", "Give me revision tips", "Show my timetable"]
          : ["Create a study plan", "Give me revision tips"]
      };
    }

    if (intent === "greeting") {
      const missing = getMissingFields(state.profile);
      if (state.plan) {
        const stats = getProgressStats();
        return {
          text: `Hey again! You're **${stats.percent}%** through your **${escapeInline(state.plan.subject)}** plan with **${stats.daysLeft} day${stats.daysLeft === 1 ? "" : "s"}** left until the exam. How can I help right now?`,
          chips: ["Show my timetable", "Check my progress", "Mark next day done", "Give me revision tips"]
        };
      }
      const nextPrompt = getFieldPrompt(missing[0], state.profile);
      return {
        text: `Hello! Let's build your personalized exam timetable together.\n\n${nextPrompt.text}`,
        callout: { type: "info", text: nextPrompt.hint },
        chips: nextPrompt.chips
      };
    }

    if (intent === "create_plan" && updatedFields.length === 0 && validationErrors.length === 0) {
      const missing = getMissingFields(state.profile);
      if (missing.length === 0) {
        // Regenerate fresh timetable if student already has all details.
        state.plan = generateTimetable(state.profile);
        state.completedDayIds = [];
        return {
          text: `I've refreshed your personalized **${escapeInline(state.plan.subject)}** study timetable!`,
          showTimetable: true,
          chips: ["Give me revision tips", "Check my progress", "Mark next day done"]
        };
      }
      state.awaitingField = missing[0];
      const nextPrompt = getFieldPrompt(missing[0], state.profile);
      return {
        text: `Awesome—let's build your study timetable!\n\n${nextPrompt.text}`,
        callout: { type: "info", text: nextPrompt.hint },
        chips: nextPrompt.chips
      };
    }

    if (intent === "update_plan" && updatedFields.length === 0 && validationErrors.length === 0) {
      return {
        text: "Sure! Tell me what you'd like to change—for example:\n- *\"Change subject to Operating Systems\"*\n- *\"Exam date is 2027-01-05\"*\n- *\"I can study 4 hours a day\"*\n- *\"I have 10 chapters\"*",
        chips: ["2 hours/day", "4 hours/day", "In 14 days", "10 chapters"]
      };
    }

    // 3) If validation errors occurred and nothing valid was updated
    if (validationErrors.length > 0 && updatedFields.length === 0) {
      const missing = getMissingFields(state.profile);
      const currentField = missing[0] || state.awaitingField || "subject";
      const prompt = getFieldPrompt(currentField, state.profile);
      return {
        text: validationErrors.join("\n\n"),
        callout: { type: "warn", text: "Please check that input and try again." },
        chips: prompt.chips
      };
    }

    // 4) Acknowledge newly extracted fields
    if (updatedFields.length > 0) {
      const ackParts = [];
      if (updatedFields.includes("subject")) {
        ackParts.push(`**Subject:** ${escapeInline(state.profile.subject)}`);
      }
      if (updatedFields.includes("examDateISO")) {
        const dLeft = Math.max(0, daysBetween(getTodayLocal(), fromISODate(state.profile.examDateISO)));
        ackParts.push(`**Exam date:** ${formatDisplayDate(state.profile.examDateISO)} (${dLeft === 0 ? "today!" : `${dLeft} day${dLeft === 1 ? "" : "s"} left`})`);
      }
      if (updatedFields.includes("dailyHours")) {
        ackParts.push(`**Daily study:** ${formatHours(state.profile.dailyHours)}/day`);
      }
      if (updatedFields.includes("chapters")) {
        ackParts.push(`**Chapters/topics:** ${state.profile.chapters}`);
      }

      const missing = getMissingFields(state.profile);
      const warningNote = validationErrors.length > 0
        ? `\n\n${validationErrors.join("\n")}`
        : "";

      // If all 4 required fields are now available -> Generate the timetable!
      if (missing.length === 0) {
        const hadPlan = Boolean(state.plan);
        const oldLength = state.plan ? state.plan.schedule.length : 0;
        state.plan = generateTimetable(state.profile);
        state.awaitingField = null;

        // Keep checked days that still fall within the updated plan length.
        if (hadPlan) {
          state.completedDayIds = state.completedDayIds.filter((id) => id <= state.plan.schedule.length);
        } else {
          state.completedDayIds = [];
        }

        const verb = hadPlan ? "updated" : "generated";
        const recap = ackParts.length === 1
          ? `Got it! Updated ${ackParts[0]}.`
          : `Awesome! Here's what I saved:\n- ${ackParts.join("\n- ")}`;

        return {
          text: `${recap}${warningNote}\n\nI've ${verb} your personalized **${escapeInline(state.plan.subject)}** study timetable below.${hadPlan && oldLength !== state.plan.schedule.length ? " Your schedule length has been recalculated automatically." : ""}`,
          showTimetable: true,
          chips: ["Give me revision tips", "Check my progress", "Mark next day done", "Change daily hours"]
        };
      }

      // Otherwise ask for the next missing detail!
      state.awaitingField = missing[0];
      const nextPrompt = getFieldPrompt(missing[0], state.profile);
      const ackIntro = ackParts.length === 1
        ? `Got it — ${ackParts[0]}.`
        : `Great, I saved:\n- ${ackParts.join("\n- ")}`;

      return {
        text: `${ackIntro}${warningNote}\n\n${nextPrompt.text}`,
        callout: { type: validationErrors.length > 0 ? "warn" : "info", text: nextPrompt.hint },
        chips: nextPrompt.chips
      };
    }

    // 5) Affirm/Deny simple replies
    if (intent === "affirm" || intent === "deny") {
      const missing = getMissingFields(state.profile);
      if (missing.length > 0) {
        const nextPrompt = getFieldPrompt(missing[0], state.profile);
        return {
          text: intent === "affirm"
            ? `Great! Let's keep going.\n\n${nextPrompt.text}`
            : `No worries! We can take it at your pace. You can ask for revision tips anytime, or reply when you're ready:\n\n${nextPrompt.text}`,
          chips: intent === "affirm" ? nextPrompt.chips : ["Give me revision tips", ...nextPrompt.chips.slice(0, 2)]
        };
      }
      return {
        text: "Everything in your study plan is ready! Would you like to view your timetable, check progress, or get a revision tip?",
        chips: ["Show my timetable", "Check my progress", "Give me revision tips"]
      };
    }

    // 6) Friendly fallback that stays anchored to context
    const missing = getMissingFields(state.profile);
    if (missing.length > 0) {
      const nextPrompt = getFieldPrompt(missing[0], state.profile);
      return {
        text: `I didn't quite catch that, but I'm here to help! Right now I still need one detail to build your timetable:\n\n${nextPrompt.text}`,
        callout: { type: "info", text: nextPrompt.hint },
        chips: [...nextPrompt.chips.slice(0, 3), "Give me revision tips"]
      };
    }

    return {
      text: "I'm not sure I understood that. You can ask me to **show your timetable**, **check your progress**, **update your exam date or hours**, or **give you revision tips**.",
      chips: ["Show my timetable", "Check my progress", "Give me revision tips", "Update my plan"]
    };
  }

  function handleLogProgress(progressUpdate) {
    if (!state.plan) {
      const missing = getMissingFields(state.profile);
      const nextPrompt = getFieldPrompt(missing[0], state.profile);
      return {
        text: `Let's create your study plan first so I can track your progress!\n\n${nextPrompt.text}`,
        chips: nextPrompt.chips
      };
    }

    const totalDays = state.plan.schedule.length;

    if (progressUpdate && progressUpdate.type === "day") {
      const dayNum = progressUpdate.dayNumber;
      if (dayNum < 1 || dayNum > totalDays) {
        return {
          text: `Your plan has **${totalDays} day${totalDays === 1 ? "" : "s"}** (Day 1 to Day ${totalDays}). Which day would you like to mark complete?`,
          chips: ["Mark next day done", "Show my timetable", "Check my progress"]
        };
      }
      if (!state.completedDayIds.includes(dayNum)) {
        state.completedDayIds.push(dayNum);
        state.completedDayIds.sort((a, b) => a - b);
      }
      const stats = getProgressStats();
      return {
        text: `Nice work! Marked **Day ${dayNum}** complete. You're now at **${stats.percent}%** (${stats.completedCount}/${stats.totalDays} days done).`,
        callout: stats.percent === 100
          ? { type: "success", text: "You completed your entire study plan! Best of luck on your exam!" }
          : { type: "info", text: "Keep the streak going with your next scheduled block." },
        chips: stats.percent === 100
          ? ["Give me revision tips", "Restart conversation"]
          : ["Mark next day done", "Check my progress", "Give me revision tips"]
      };
    }

    // Default / "next" / "chapters": mark the next unfinished day complete
    const nextUnfinished = state.plan.schedule.find((d) => !state.completedDayIds.includes(d.dayNumber));
    if (!nextUnfinished) {
      return {
        text: "You've already completed every single day in your study timetable! Amazing consistency—want a calm exam-day tip?",
        callout: { type: "success", text: "100% of your plan is checked off." },
        chips: ["Exam day tips", "Show my timetable"]
      };
    }

    state.completedDayIds.push(nextUnfinished.dayNumber);
    state.completedDayIds.sort((a, b) => a - b);
    const stats = getProgressStats();

    return {
      text: `Awesome job! I checked off **Day ${nextUnfinished.dayNumber}** (*${escapeInline(nextUnfinished.focus)}*).\n\nYou're now **${stats.percent}%** done (**${stats.completedCount}/${stats.totalDays}** study days completed).`,
      callout: stats.percent === 100
        ? { type: "success", text: "All study days finished! Do a light review and get great rest before the exam." }
        : { type: "success", text: `${stats.totalDays - stats.completedCount} study day${stats.totalDays - stats.completedCount === 1 ? "" : "s"} remaining.` },
      chips: stats.percent === 100
        ? ["Give me revision tips", "Show my timetable"]
        : ["Mark next day done", "Check my progress", "Show my timetable"]
    };
  }

  function handleCheckProgress() {
    const stats = getProgressStats();

    if (!stats.hasPlan) {
      const missing = getMissingFields(state.profile);
      const nextPrompt = getFieldPrompt(missing[0], state.profile);
      return {
        text: `Setup progress: **${stats.setupFilled}/${stats.setupTotal}** details saved so far.\nOnce you finish setting up, I'll track your completed study days and exam countdown here!\n\n${nextPrompt.text}`,
        chips: nextPrompt.chips
      };
    }

    const remainingDays = stats.totalDays - stats.completedCount;
    const hoursDone = state.plan.schedule
      .filter((d) => state.completedDayIds.includes(d.dayNumber))
      .reduce((sum, d) => sum + d.hours, 0);

    let encouragement = "Solid start—stay consistent with your daily blocks!";
    let calloutType = "info";
    if (stats.percent === 100) {
      encouragement = "You finished 100% of your plan! Focus on light confidence-boosting review and sleep.";
      calloutType = "success";
    } else if (stats.percent >= 60) {
      encouragement = "You're past the halfway mark—fantastic momentum!";
      calloutType = "success";
    } else if (stats.daysLeft <= 2 && stats.percent < 50) {
      encouragement = "Time is tight—prioritize high-weightage topics and quick past-paper practice.";
      calloutType = "warn";
    }

    const nextDay = state.plan.schedule.find((d) => !state.completedDayIds.includes(d.dayNumber));
    const nextLine = nextDay
      ? `\n- **Next up:** Day ${nextDay.dayNumber} (${nextDay.dateLabel}) — ${escapeInline(nextDay.focus)}`
      : "";

    return {
      text: `Here's your **${escapeInline(state.plan.subject)}** progress snapshot:\n- **Completion:** ${stats.percent}% (${stats.completedCount} of ${stats.totalDays} days done)\n- **Hours logged:** ${formatHours(hoursDone)} / ${formatHours(state.plan.totalHours)}\n- **Exam countdown:** ${stats.daysLeft === 0 ? "Today!" : `${stats.daysLeft} day${stats.daysLeft === 1 ? "" : "s"} left`}\n- **Remaining sessions:** ${remainingDays}${nextLine}`,
      callout: { type: calloutType, text: encouragement },
      chips: remainingDays > 0
        ? ["Mark next day done", "Show my timetable", "Give me revision tips"]
        : ["Give me revision tips", "Show my timetable"]
    };
  }

  /* --------------------------------------------------------------------------
     UI Rendering Functions
     -------------------------------------------------------------------------- */
  function escapeInline(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /**
   * Renders safe markdown-lite text (**bold**, *italic*, `code`, bullet lists)
   * without allowing arbitrary HTML injection.
   */
  function renderRichText(text) {
    const escaped = escapeInline(text);
    const lines = escaped.split("\n");
    let html = "";
    let inList = false;

    const formatInline = (line) =>
      line
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*]+)\*/g, "<em>$1</em>");

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        if (inList) {
          html += "</ul>";
          inList = false;
        }
        continue;
      }

      if (line.startsWith("- ")) {
        if (!inList) {
          html += "<ul>";
          inList = true;
        }
        html += `<li>${formatInline(line.slice(2))}</li>`;
      } else {
        if (inList) {
          html += "</ul>";
          inList = false;
        }
        html += `<p>${formatInline(line)}</p>`;
      }
    }

    if (inList) html += "</ul>";
    return html;
  }

  function buildTimetableElement(plan) {
    const card = document.createElement("div");
    card.className = "timetable-card";
    card.dataset.timetable = "true";

    // Header
    const header = document.createElement("div");
    header.className = "tt-header";
    header.innerHTML = `
      <div>
        <h3 class="tt-title">${escapeInline(plan.subject)} — Study Timetable</h3>
        <p class="tt-subtitle">Exam on ${escapeInline(formatDisplayDate(plan.examDateISO))}</p>
      </div>
      <span class="pace-badge pace-badge--${plan.paceLevel}">${escapeInline(plan.paceLabel)}</span>
    `;
    card.appendChild(header);

    // Metrics grid
    const metrics = document.createElement("div");
    metrics.className = "tt-metrics";
    metrics.innerHTML = `
      <div class="tt-metric">
        <span class="tt-metric-label">Days Left</span>
        <span class="tt-metric-value">${plan.daysLeft === 0 ? "Today" : plan.daysLeft}</span>
      </div>
      <div class="tt-metric">
        <span class="tt-metric-label">Total Hours</span>
        <span class="tt-metric-value">${formatHours(plan.totalHours)}</span>
      </div>
      <div class="tt-metric">
        <span class="tt-metric-label">Chapters</span>
        <span class="tt-metric-value">${plan.chapters}</span>
      </div>
      <div class="tt-metric">
        <span class="tt-metric-label">Hrs / Chapter</span>
        <span class="tt-metric-value">${plan.hoursPerChapter}h</span>
      </div>
    `;
    card.appendChild(metrics);

    // Optional warnings
    if (plan.warnings && plan.warnings.length > 0) {
      const warnWrap = document.createElement("div");
      warnWrap.style.padding = "0 14px";
      for (const warning of plan.warnings) {
        const callout = document.createElement("div");
        callout.className = "inline-callout inline-callout--warn";
        callout.textContent = warning;
        warnWrap.appendChild(callout);
      }
      card.appendChild(warnWrap);
    }

    // Day-by-day list
    const list = document.createElement("div");
    list.className = "tt-list";

    for (const item of plan.schedule) {
      const isDone = state.completedDayIds.includes(item.dayNumber);
      const row = document.createElement("label");
      row.className = `tt-day${isDone ? " is-done" : ""}`;
      row.dataset.dayNumber = String(item.dayNumber);

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "tt-checkbox";
      checkbox.checked = isDone;
      checkbox.setAttribute("aria-label", `Mark Day ${item.dayNumber} complete`);
      checkbox.addEventListener("change", () => {
        toggleDayCompletion(item.dayNumber, checkbox.checked);
      });

      const body = document.createElement("div");
      body.innerHTML = `
        <div class="tt-day-meta">
          <span class="tt-day-label">Day ${item.dayNumber}</span>
          <span class="tt-day-date">${escapeInline(item.dateLabel)}</span>
          <span class="tt-type-tag tt-type-tag--${item.type}">${escapeInline(item.typeLabel)}</span>
        </div>
        <div class="tt-day-focus">${escapeInline(item.focus)}</div>
        <div class="tt-day-tip">${escapeInline(item.tip)}</div>
      `;

      const hrs = document.createElement("span");
      hrs.className = "tt-day-hours";
      hrs.textContent = formatHours(item.hours);

      row.appendChild(checkbox);
      row.appendChild(body);
      row.appendChild(hrs);
      list.appendChild(row);
    }
    card.appendChild(list);

    // Footer with interactive buttons
    const footer = document.createElement("div");
    footer.className = "tt-footer";

    const note = document.createElement("span");
    note.className = "tt-footer-note";
    note.textContent = "Tick off days as you complete them to update progress.";

    const actions = document.createElement("div");
    actions.className = "tt-actions";

    const downloadBtn = document.createElement("button");
    downloadBtn.type = "button";
    downloadBtn.className = "btn-outline-sm";
    downloadBtn.textContent = "Download (.txt)";
    downloadBtn.addEventListener("click", downloadTimetableAsText);

    const tipBtn = document.createElement("button");
    tipBtn.type = "button";
    tipBtn.className = "btn-primary-sm";
    tipBtn.textContent = "Revision Tips";
    tipBtn.addEventListener("click", () => sendMessage("Give me revision tips"));

    actions.appendChild(downloadBtn);
    actions.appendChild(tipBtn);
    footer.appendChild(note);
    footer.appendChild(actions);
    card.appendChild(footer);

    return card;
  }

  function toggleDayCompletion(dayNumber, isChecked) {
    if (isChecked) {
      if (!state.completedDayIds.includes(dayNumber)) {
        state.completedDayIds.push(dayNumber);
        state.completedDayIds.sort((a, b) => a - b);
      }
    } else {
      state.completedDayIds = state.completedDayIds.filter((id) => id !== dayNumber);
    }

    // Keep all visible timetable cards in sync immediately.
    document.querySelectorAll(`.tt-day[data-day-number="${dayNumber}"]`).forEach((row) => {
      row.classList.toggle("is-done", isChecked);
      const cb = row.querySelector(".tt-checkbox");
      if (cb) cb.checked = isChecked;
    });

    updateSidebarUI();
    saveState();
  }

  function downloadTimetableAsText() {
    if (!state.plan) return;
    const p = state.plan;
    const lines = [
      `STUDYMATE AI — PERSONALIZED STUDY TIMETABLE`,
      `==========================================`,
      `Subject:        ${p.subject}`,
      `Exam Date:      ${formatDisplayDate(p.examDateISO)}`,
      `Days Left:      ${p.daysLeft}`,
      `Daily Hours:    ${formatHours(p.dailyHours)}`,
      `Chapters:       ${p.chapters}`,
      `Total Hours:    ${formatHours(p.totalHours)}`,
      `Pace:           ${p.paceLabel}`,
      ``,
      `DAY-BY-DAY SCHEDULE`,
      `-------------------`
    ];

    for (const day of p.schedule) {
      const status = state.completedDayIds.includes(day.dayNumber) ? "[DONE]" : "[    ]";
      lines.push(`${status} Day ${day.dayNumber} (${day.dateLabel}) | ${day.typeLabel} | ${formatHours(day.hours)}`);
      lines.push(`       Focus: ${day.focus}`);
      lines.push(`       Tip:   ${day.tip}`);
      lines.push("");
    }

    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safeName = p.subject.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    a.download = `studymate-${safeName || "study"}-plan.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function appendMessageToDOM(msgObj) {
    const row = document.createElement("div");
    const isBot = msgObj.sender === "bot";
    row.className = `message-row ${isBot ? "message-row--bot" : "message-row--user"}${msgObj.showTimetable ? " message-row--wide" : ""}`;

    const avatar = document.createElement("div");
    avatar.className = `msg-avatar ${isBot ? "msg-avatar--bot" : "msg-avatar--user"}`;
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = isBot ? "SM" : "You";

    const wrap = document.createElement("div");
    wrap.className = "msg-content-wrap";

    const bubble = document.createElement("div");
    bubble.className = `msg-bubble ${isBot ? "msg-bubble--bot" : "msg-bubble--user"}`;

    if (isBot) {
      bubble.innerHTML = renderRichText(msgObj.text);
      if (msgObj.callout && msgObj.callout.text) {
        const callout = document.createElement("div");
        callout.className = `inline-callout inline-callout--${msgObj.callout.type || "info"}`;
        callout.innerHTML = renderRichText(msgObj.callout.text);
        bubble.appendChild(callout);
      }
      if (msgObj.showTimetable && state.plan) {
        bubble.appendChild(buildTimetableElement(state.plan));
      }
    } else {
      bubble.textContent = msgObj.text;
    }

    const timeEl = document.createElement("span");
    timeEl.className = "msg-time";
    timeEl.textContent = msgObj.time || formatTimeNow();

    wrap.appendChild(bubble);
    wrap.appendChild(timeEl);
    row.appendChild(avatar);
    row.appendChild(wrap);

    els.chatMessages.appendChild(row);
    scrollToBottom();
  }

  function showTypingIndicator() {
    const row = document.createElement("div");
    row.id = "typingIndicatorRow";
    row.className = "message-row message-row--bot";
    row.innerHTML = `
      <div class="msg-avatar msg-avatar--bot" aria-hidden="true">SM</div>
      <div class="msg-content-wrap">
        <div class="typing-indicator" aria-label="StudyMate AI is typing">
          <span class="typing-dot"></span>
          <span class="typing-dot"></span>
          <span class="typing-dot"></span>
        </div>
      </div>
    `;
    els.chatMessages.appendChild(row);
    scrollToBottom();
  }

  function removeTypingIndicator() {
    const node = document.getElementById("typingIndicatorRow");
    if (node) node.remove();
  }

  function renderSuggestionChips(chips) {
    els.suggestionChips.innerHTML = "";
    if (!chips || chips.length === 0) return;

    for (const label of chips) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip-btn";
      btn.textContent = label;
      btn.addEventListener("click", () => sendMessage(label));
      els.suggestionChips.appendChild(btn);
    }
  }

  function updateSidebarUI() {
    const { subject, examDateISO, dailyHours, chapters } = state.profile;
    const stats = getProgressStats();

    setSummaryValue(els.summarySubject, subject, "Not set yet");
    setSummaryValue(els.summaryExamDate, examDateISO ? formatDisplayDate(examDateISO) : null, "Not set yet");
    setSummaryValue(
      els.summaryDaysLeft,
      stats.daysLeft !== null ? (stats.daysLeft === 0 ? "Today!" : `${stats.daysLeft} day${stats.daysLeft === 1 ? "" : "s"}`) : null,
      "—"
    );
    setSummaryValue(els.summaryHours, dailyHours !== null ? `${formatHours(dailyHours)}/day` : null, "Not set yet");
    setSummaryValue(els.summaryChapters, chapters !== null ? `${chapters}` : null, "Not set yet");

    // Status pill & header text
    if (stats.hasPlan) {
      if (stats.daysLeft <= 2 && stats.percent < 100) {
        els.profileStatusBadge.textContent = "Exam soon";
        els.profileStatusBadge.className = "status-pill status-pill--urgent";
      } else {
        els.profileStatusBadge.textContent = "Plan ready";
        els.profileStatusBadge.className = "status-pill status-pill--ready";
      }
      els.headerStatusText.textContent = `${state.plan.subject} • ${stats.percent}% complete`;
    } else if (stats.setupFilled > 0) {
      els.profileStatusBadge.textContent = `${stats.setupFilled}/4 ready`;
      els.profileStatusBadge.className = "status-pill status-pill--active";
      els.headerStatusText.textContent = `Setting up your plan (${stats.setupFilled}/4)`;
    } else {
      els.profileStatusBadge.textContent = "Setting up";
      els.profileStatusBadge.className = "status-pill status-pill--neutral";
      els.headerStatusText.textContent = "Ready to plan your exam prep";
    }

    // Mobile drawer badge
    els.mobileBadge.hidden = false;
    els.mobileBadge.textContent = stats.hasPlan ? `${stats.percent}%` : `${stats.setupFilled}/4`;

    // Progress bar
    const displayPercent = stats.hasPlan
      ? stats.percent
      : Math.round((stats.setupFilled / stats.setupTotal) * 100);

    els.progressPercentText.textContent = `${stats.hasPlan ? stats.percent : displayPercent}%`;
    els.progressBarFill.style.width = `${displayPercent}%`;
    els.progressTrack.setAttribute("aria-valuenow", String(displayPercent));

    if (stats.hasPlan) {
      els.progressCaption.textContent = `${stats.completedCount} of ${stats.totalDays} study days completed.`;
    } else {
      els.progressCaption.textContent = `${stats.setupFilled} of ${stats.setupTotal} profile details collected to build your timetable.`;
    }
  }

  function setSummaryValue(el, value, fallback) {
    if (value !== null && value !== undefined && value !== "") {
      el.textContent = value;
      el.classList.remove("is-empty");
    } else {
      el.textContent = fallback;
      el.classList.add("is-empty");
    }
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
    });
  }

  /* --------------------------------------------------------------------------
     Sending Messages & Welcome Flow
     -------------------------------------------------------------------------- */
  function sendMessage(rawText) {
    const text = rawText.trim();
    if (!text || isTyping) return;

    closeSidebar();

    const userMsg = {
      sender: "user",
      text,
      time: formatTimeNow()
    };
    state.messages.push(userMsg);
    appendMessageToDOM(userMsg);
    els.userInput.value = "";

    isTyping = true;
    showTypingIndicator();
    renderSuggestionChips([]);

    // Small delay gives a natural, beginner-friendly conversational rhythm.
    window.setTimeout(() => {
      const reply = processUserMessage(text);
      removeTypingIndicator();

      if (reply.openRestart) {
        // Show confirmation modal when progress exists; otherwise reset cleanly right away.
        const hasProgress = state.profile.subject || state.plan || state.messages.length > 2;
        if (!hasProgress) {
          performRestart();
          return;
        }
        const botMsg = {
          sender: "bot",
          text: reply.text,
          callout: null,
          showTimetable: false,
          chips: reply.chips || [],
          time: formatTimeNow()
        };
        state.messages.push(botMsg);
        appendMessageToDOM(botMsg);
        renderSuggestionChips(botMsg.chips);
        updateSidebarUI();
        saveState();
        isTyping = false;
        openRestartModal();
        return;
      }

      const botMsg = {
        sender: "bot",
        text: reply.text,
        callout: reply.callout || null,
        showTimetable: Boolean(reply.showTimetable),
        chips: reply.chips || [],
        time: formatTimeNow()
      };
      state.messages.push(botMsg);
      appendMessageToDOM(botMsg);
      renderSuggestionChips(botMsg.chips);
      updateSidebarUI();
      saveState();

      isTyping = false;
      if (els.restartModal.hidden) {
        els.userInput.focus();
      }
    }, 360);
  }

  function showWelcomeMessage() {
    const welcome = {
      sender: "bot",
      text: `Hi! I'm **StudyMate AI**, your personal exam-prep buddy.\n\nI can build a custom **study timetable**, share **revision tips**, and help you **track your progress**—all right here in your browser.\n\nLet's get started! Which **subject** are you studying for?`,
      callout: {
        type: "info",
        text: `You can answer one step at a time, or share everything at once (e.g. *Biology, exam on ${getFutureISO(14)}, 3 hours/day, 8 chapters*).`
      },
      chips: ["Data Structures", "Biology", "Calculus", "Give me revision tips"],
      time: formatTimeNow()
    };
    state.messages.push(welcome);
    appendMessageToDOM(welcome);
    renderSuggestionChips(welcome.chips);
    updateSidebarUI();
    saveState();
  }

  /* --------------------------------------------------------------------------
     Restart & Mobile Drawer Controls
     -------------------------------------------------------------------------- */
  function openRestartModal() {
    // If conversation is still empty, reset immediately without an extra popup.
    if (state.messages.length <= 1 && !state.profile.subject && !state.plan) {
      performRestart();
      return;
    }
    closeSidebar();
    els.restartModal.hidden = false;
    els.confirmRestartBtn.focus();
  }

  function closeRestartModal() {
    els.restartModal.hidden = true;
  }

  function performRestart() {
    closeRestartModal();
    isTyping = false;
    removeTypingIndicator();
    state = createInitialState();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (err) {
      // Ignore storage errors.
    }
    els.chatMessages.innerHTML = "";
    showWelcomeMessage();
    els.userInput.value = "";
    els.userInput.focus();
  }

  function openSidebar() {
    els.sidebar.classList.add("is-open");
    els.drawerBackdrop.classList.add("is-open");
    els.openSidebarBtn.setAttribute("aria-expanded", "true");
  }

  function closeSidebar() {
    els.sidebar.classList.remove("is-open");
    els.drawerBackdrop.classList.remove("is-open");
    els.openSidebarBtn.setAttribute("aria-expanded", "false");
  }

  /* --------------------------------------------------------------------------
     Event Listeners & Initialization
     -------------------------------------------------------------------------- */
  function bindEvents() {
    els.chatForm.addEventListener("submit", (event) => {
      event.preventDefault();
      sendMessage(els.userInput.value);
    });

    // Quick action buttons in the sidebar
    document.querySelectorAll(".quick-action-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const prompt = btn.getAttribute("data-prompt");
        if (prompt) sendMessage(prompt);
      });
    });

    // Restart buttons & modal controls
    els.headerRestartBtn.addEventListener("click", openRestartModal);
    els.sidebarRestartBtn.addEventListener("click", openRestartModal);
    els.cancelRestartBtn.addEventListener("click", closeRestartModal);
    els.confirmRestartBtn.addEventListener("click", performRestart);
    els.restartModal.addEventListener("click", (event) => {
      if (event.target === els.restartModal) closeRestartModal();
    });

    // Mobile drawer controls
    els.openSidebarBtn.addEventListener("click", openSidebar);
    els.closeSidebarBtn.addEventListener("click", closeSidebar);
    els.drawerBackdrop.addEventListener("click", closeSidebar);

    // Close modal or drawer on Escape key
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (!els.restartModal.hidden) closeRestartModal();
        if (els.sidebar.classList.contains("is-open")) closeSidebar();
      }
    });
  }

  function init() {
    bindEvents();

    const saved = loadState();
    if (saved && saved.messages.length > 0) {
      state = saved;
      for (const msg of state.messages) {
        appendMessageToDOM(msg);
      }
      const lastBotMsg = [...state.messages].reverse().find((m) => m.sender === "bot");
      renderSuggestionChips(lastBotMsg && lastBotMsg.chips ? lastBotMsg.chips : []);
      updateSidebarUI();
    } else {
      showWelcomeMessage();
    }
  }

  init();
})();
