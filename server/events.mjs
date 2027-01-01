// What one part of the server tells the others: 'character' (account number as text, { look } or { gender } or { title }).
import { EventEmitter } from 'node:events';
export const events = new EventEmitter();
