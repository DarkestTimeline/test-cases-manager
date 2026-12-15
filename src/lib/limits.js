// Text limits. The database enforces the same numbers (CHECK constraints), so
// the forms can show a readable message before the database has to refuse.
export const MAX_NAME_LENGTH = 200; // projects, modules, suites
export const MAX_TITLE_LENGTH = 300; // test cases, step blocks
export const MAX_DISPLAY_NAME_LENGTH = 100;
export const MAX_RUN_FIELD_LENGTH = 100; // a run's OS and build version
// Passwords. 72 bytes is the most bcrypt (used by Supabase Auth) looks at.
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 72;
