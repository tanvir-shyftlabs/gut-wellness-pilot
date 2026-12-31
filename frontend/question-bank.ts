// AI-Pilot [AAP-833]: mirrors content/questions.ts (kept in sync by tests/question-bank-sync.test.ts); frontend cannot import content/ because zod does not resolve from there
export interface BankOption {
  id: string;
  label: string;
}

export interface BankQuestion {
  id: string;
  topic: string;
  text: string;
  why: string;
  options: BankOption[];
  multi?: boolean;
  showWhen?: { questionId: string; optionId: string };
}

export const dietPreferenceId = 'diet-preference';

export const questions: BankQuestion[] = [
  {
    "id": "largest-meal",
    "topic": "meals",
    "text": "When is your largest meal of the day?",
    "why": "Late heavy meals are linked with acidity and slower digestion.",
    "options": [
      {
        "id": "largest-meal-lunch",
        "label": "Lunch, 12 to 2 pm"
      },
      {
        "id": "largest-meal-early-evening",
        "label": "Early evening, 5 to 7 pm"
      },
      {
        "id": "largest-meal-late-dinner",
        "label": "Dinner, after 9 pm"
      },
      {
        "id": "largest-meal-varies",
        "label": "It changes every day"
      }
    ]
  },
  {
    "id": "water-intake",
    "topic": "hydration",
    "text": "How much water do you drink on a usual day?",
    "why": "Fluids and fibre work together to keep stools regular.",
    "options": [
      {
        "id": "water-under-1l",
        "label": "Under 1 litre"
      },
      {
        "id": "water-1-2l",
        "label": "1 to 2 litres"
      },
      {
        "id": "water-2-3l",
        "label": "2 to 3 litres"
      },
      {
        "id": "water-over-3l",
        "label": "Over 3 litres"
      }
    ]
  },
  {
    "id": "sleep-hours",
    "topic": "sleep",
    "text": "How many hours do you sleep on a weeknight?",
    "why": "Short sleep changes hunger signals and gut rhythm.",
    "options": [
      {
        "id": "sleep-under-5h",
        "label": "Under 5 hours"
      },
      {
        "id": "sleep-5-6h",
        "label": "5 to 6 hours"
      },
      {
        "id": "sleep-7-8h",
        "label": "7 to 8 hours"
      },
      {
        "id": "sleep-over-8h",
        "label": "Over 8 hours"
      }
    ]
  },
  {
    "id": "veg-protein-foods",
    "topic": "meals",
    "text": "Which protein foods do you eat most weeks?",
    "why": "Protein variety affects fibre, fullness and how heavy meals feel.",
    "options": [
      {
        "id": "veg-protein-dal",
        "label": "Dal and legumes"
      },
      {
        "id": "veg-protein-paneer-curd",
        "label": "Paneer or curd"
      },
      {
        "id": "veg-protein-soy-tofu",
        "label": "Soy or tofu"
      },
      {
        "id": "veg-protein-sprouts-nuts",
        "label": "Sprouts and nuts"
      },
      {
        "id": "veg-protein-eggless",
        "label": "Eggless"
      }
    ],
    "multi": true,
    "showWhen": {
      "questionId": "diet-preference",
      "optionId": "vegetarian"
    }
  },
  {
    "id": "nonveg-cooking-method",
    "topic": "meals",
    "text": "How is your meat or fish usually cooked?",
    "why": "Frying and heavy gravies slow digestion more than grilling or light curries.",
    "options": [
      {
        "id": "cooking-fried",
        "label": "Fried"
      },
      {
        "id": "cooking-oily-gravy",
        "label": "Rich, oily gravy"
      },
      {
        "id": "cooking-light-curry",
        "label": "Light curry"
      },
      {
        "id": "cooking-grilled-baked",
        "label": "Grilled or baked"
      }
    ],
    "showWhen": {
      "questionId": "diet-preference",
      "optionId": "non-vegetarian"
    }
  },
  // AI-Pilot [AAP-851]: mirrors the stress and activity questions in content/questions.ts.
  {
    "id": "stress-days",
    "topic": "stress",
    "text": "On how many days in a usual week do you feel stressed?",
    "why": "Stress can affect digestion and appetite.",
    "options": [
      {
        "id": "stress-rarely",
        "label": "Rarely or never"
      },
      {
        "id": "stress-1-2-days",
        "label": "1 to 2 days"
      },
      {
        "id": "stress-3-4-days",
        "label": "3 to 4 days"
      },
      {
        "id": "stress-5-plus-days",
        "label": "5 days or more"
      }
    ]
  },
  {
    "id": "activity-days",
    "topic": "activity",
    "text": "On how many days in a usual week are you active for 30 minutes or more, such as brisk walking?",
    "why": "Regular movement helps keep digestion moving.",
    "options": [
      {
        "id": "activity-5-plus-days",
        "label": "5 days or more"
      },
      {
        "id": "activity-3-4-days",
        "label": "3 to 4 days"
      },
      {
        "id": "activity-1-2-days",
        "label": "1 to 2 days"
      },
      {
        "id": "activity-rarely",
        "label": "Rarely or never"
      }
    ]
  },
  {
    "id": "weekly-symptoms",
    "topic": "symptoms",
    "text": "Which of these do you notice at least once a week?",
    "why": "Your answer decides which follow-up questions you see next.",
    "options": [
      {
        "id": "symptom-bloating",
        "label": "Bloating after meals"
      },
      {
        "id": "symptom-acidity",
        "label": "Acidity or heartburn"
      },
      {
        "id": "symptom-constipation",
        "label": "Constipation"
      },
      {
        "id": "symptom-blood-in-stool",
        "label": "Blood in stool or black stool"
      },
      {
        "id": "symptom-none",
        "label": "None of these symptoms"
      }
    ],
    "multi": true
  },
  {
    "id": "health-conditions",
    "topic": "symptoms",
    "text": "Do you live with any of these health conditions?",
    "why": "Some conditions change what is safe to suggest, so the report adds a note to check with your doctor.",
    "options": [
      {
        "id": "condition-diabetes",
        "label": "Diabetes"
      },
      {
        "id": "condition-thyroid",
        "label": "Thyroid condition"
      },
      {
        "id": "condition-high-bp",
        "label": "High blood pressure"
      },
      {
        "id": "condition-pcos",
        "label": "Polycystic ovary syndrome (PCOS)"
      },
      {
        "id": "condition-ibs",
        "label": "Irritable bowel syndrome"
      },
      {
        "id": "condition-food-allergy",
        "label": "Food allergy"
      },
      {
        "id": "condition-none",
        "label": "None of these conditions"
      }
    ],
    "multi": true
  }
];
