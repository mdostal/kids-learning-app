/*
 * The train table, as the table check is handed it (docs/dev.md "The table check"):
 * `npm run table:check` and the unit tests load this file.
 */
export { train as adapter } from './adapter';
export { ABOUT as about } from './starts';
