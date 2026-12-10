/**
 * People counts and vulnerable groups (children under 5, older adults, people with disability) are not shown in
 * exports or generated text. The risk engine still uses them to compute the score; only their display is off.
 * SHOW_PEOPLE_FIGURES=true brings them back (reports, plan CSV, AI context).
 */
export const showPeople = (env: NodeJS.ProcessEnv = process.env): boolean => env.SHOW_PEOPLE_FIGURES === "true";
