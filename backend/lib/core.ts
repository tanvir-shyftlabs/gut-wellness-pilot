// AI-Pilot [AAP-830]: single CJS bundle entry so the JS backend reuses scoring and content
export { score, InvalidAnswerError } from './scoring';
export { questions, ageBands, bmiBands, dietKeywords, disclaimer, references, CONTENT_VERSION } from '../../content/index';
export { dietPreference, dietPreferenceOptions } from '../../content/questions';
export { PLACEHOLDER_EXCERPT } from '../../content/references/schema';
