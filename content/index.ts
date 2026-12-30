// AI-Pilot [AAP-820]: public contract of the shared content module.
export { CONTENT_VERSION } from './version';
export { questions, questionSchema, questionsSchema, type Question } from './questions';
export { scoringRules, redFlags, ageBands, bmiBands, bandSchema, bandsSchema, type Band, scoringRuleSchema, scoringRulesSchema, redFlagSchema, redFlagsSchema, type ScoringRule, type RedFlag } from './scoring';
export { disclaimer, disclaimerSchema, type Disclaimer } from './disclaimer';
export { consentNotice, consentNoticeSchema, type ConsentNotice } from './consent-notice';
export { withdrawalText, withdrawalSchema, type Withdrawal } from './withdrawal';
export { dietKeywords, dietKeywordsSchema, type DietKeywords } from './diet-keywords';
export { references, referenceSchema, referencesSchema, type Reference } from './references';
export { feedbackQuestions, feedbackQuestionSchema, feedbackQuestionsSchema, type FeedbackQuestion } from './feedback-questions';
export { launchGates, launchGateSchema, launchGatesSchema, type LaunchGate } from './launch-gates';
