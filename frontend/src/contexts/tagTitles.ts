import { createContext } from 'react';

/** What each tag of the project's catalog means, by tag, for tooltips on cards (RAD-200). */
export const TagTitlesContext = createContext<Record<string, string>>({});
