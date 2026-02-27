// CHERNOBYL – Waste Deck  (canonical data, do not alter)
// 50 waste cards drawn from the Waste Coordinate Table.
// Each card has 3–5 coordinates and an event-symbol flag.
// Event symbol appears on ~1/3 of cards (cards 3,6,9…every 3rd).
// Coordinates: col 0–12 (A=0…M=12), row 0–12 (1→0…13→12)

import { Coord, WasteCard } from '../types';

function c(letter: string, num: number): Coord {
  return { col: letter.charCodeAt(0) - 65, row: num - 1 };
}

function ev(id: number): boolean {
  // Every 3rd card carries an event symbol
  return id % 3 === 0;
}

export const WASTE_DECK: readonly WasteCard[] = [
  { id:  1, hasEventSymbol: ev( 1), coordinates: [c('F',7),c('K',3),c('J',4),c('C',1),c('G',4)] },
  { id:  2, hasEventSymbol: ev( 2), coordinates: [c('H',5),c('K',8),c('F',11),c('A',5),c('G',12)] },
  { id:  3, hasEventSymbol: ev( 3), coordinates: [c('B',7),c('D',13),c('F',9),c('H',9),c('A',9)] },
  { id:  4, hasEventSymbol: ev( 4), coordinates: [c('D',11),c('J',5),c('I',5),c('A',2),c('F',4)] },
  { id:  5, hasEventSymbol: ev( 5), coordinates: [c('D',2),c('H',6),c('G',7),c('D',3),c('E',10)] },
  { id:  6, hasEventSymbol: ev( 6), coordinates: [c('I',2),c('L',9),c('H',7),c('E',3),c('I',7)] },
  { id:  7, hasEventSymbol: ev( 7), coordinates: [c('G',4),c('E',1),c('D',4),c('I',4),c('F',1)] },
  { id:  8, hasEventSymbol: ev( 8), coordinates: [c('C',11),c('D',1),c('C',2),c('F',10),c('E',11)] },
  { id:  9, hasEventSymbol: ev( 9), coordinates: [c('I',8),c('E',13),c('C',9),c('A',7),c('B',11)] },
  { id: 10, hasEventSymbol: ev(10), coordinates: [c('C',12),c('M',5),c('C',10),c('K',1),c('D',7)] },
  { id: 11, hasEventSymbol: ev(11), coordinates: [c('I',4),c('J',1),c('M',1),c('M',3),c('J',13)] },
  { id: 12, hasEventSymbol: ev(12), coordinates: [c('J',5),c('F',13),c('E',4),c('D',10),c('I',6)] },
  { id: 13, hasEventSymbol: ev(13), coordinates: [c('M',11),c('B',6),c('M',6),c('F',9),c('L',8)] },
  { id: 14, hasEventSymbol: ev(14), coordinates: [c('A',1),c('G',9),c('D',5),c('E',5),c('L',3)] },
  { id: 15, hasEventSymbol: ev(15), coordinates: [c('H',8),c('I',11),c('G',10),c('J',10),c('L',7)] },
  { id: 16, hasEventSymbol: ev(16), coordinates: [c('E',6),c('H',10),c('G',3),c('M',13),c('G',6)] },
  { id: 17, hasEventSymbol: ev(17), coordinates: [c('G',7),c('J',4),c('A',13),c('F',10),c('L',6)] },
  { id: 18, hasEventSymbol: ev(18), coordinates: [c('I',8),c('E',9),c('C',7),c('G',2),c('E',8)] },
  { id: 19, hasEventSymbol: ev(19), coordinates: [c('J',7),c('D',4),c('J',9),c('A',6),c('H',9)] },
  { id: 20, hasEventSymbol: ev(20), coordinates: [c('G',7),c('H',4),c('H',10),c('J',8),c('C',5)] },
  { id: 21, hasEventSymbol: ev(21), coordinates: [c('J',12),c('B',9),c('I',5),c('K',11),c('B',13)] },
  { id: 22, hasEventSymbol: ev(22), coordinates: [c('E',8),c('I',13),c('M',12),c('H',3),c('D',7)] },
  { id: 23, hasEventSymbol: ev(23), coordinates: [c('L',10),c('E',7),c('H',7),c('L',5),c('A',11)] },
  { id: 24, hasEventSymbol: ev(24), coordinates: [c('E',10),c('I',10),c('F',4),c('I',9),c('H',6)] },
  { id: 25, hasEventSymbol: ev(25), coordinates: [c('D',12),c('B',3),c('K',10),c('I',3),c('M',4)] },
  { id: 26, hasEventSymbol: ev(26), coordinates: [c('G',7),c('M',8),c('J',8),c('K',12),c('B',2)] },
  { id: 27, hasEventSymbol: ev(27), coordinates: [c('F',7),c('D',10),c('E',6),c('F',12),c('B',10)] },
  { id: 28, hasEventSymbol: ev(28), coordinates: [c('B',12),c('G',10),c('G',11),c('E',4),c('F',2)] },
  { id: 29, hasEventSymbol: ev(29), coordinates: [c('D',6),c('B',5),c('M',7),c('D',8),c('C',4)] },
  { id: 30, hasEventSymbol: ev(30), coordinates: [c('C',8),c('M',9),c('E',7),c('I',9),c('M',2)] },
  { id: 31, hasEventSymbol: ev(31), coordinates: [c('F',8),c('G',13),c('J',6),c('G',5)] },
  { id: 32, hasEventSymbol: ev(32), coordinates: [c('L',13),c('E',2),c('K',4),c('E',12)] },
  { id: 33, hasEventSymbol: ev(33), coordinates: [c('B',8),c('C',13),c('K',6),c('L',11)] },
  { id: 34, hasEventSymbol: ev(34), coordinates: [c('H',2),c('F',8),c('F',3),c('H',11)] },
  { id: 35, hasEventSymbol: ev(35), coordinates: [c('A',10),c('L',1),c('C',6),c('D',8)] },
  { id: 36, hasEventSymbol: ev(36), coordinates: [c('K',7),c('A',8),c('L',2),c('G',8)] },
  { id: 37, hasEventSymbol: ev(37), coordinates: [c('H',8),c('J',9),c('I',7),c('G',8)] },
  { id: 38, hasEventSymbol: ev(38), coordinates: [c('A',4),c('F',6),c('J',7),c('D',9)] },
  { id: 39, hasEventSymbol: ev(39), coordinates: [c('F',5),c('B',4),c('B',1),c('G',6)] },
  { id: 40, hasEventSymbol: ev(40), coordinates: [c('H',12),c('K',9),c('E',5),c('D',9)] },
  { id: 41, hasEventSymbol: ev(41), coordinates: [c('G',9),c('G',5),c('K',13)] },
  { id: 42, hasEventSymbol: ev(42), coordinates: [c('D',6),c('L',4),c('A',12)] },
  { id: 43, hasEventSymbol: ev(43), coordinates: [c('J',10),c('L',12),c('M',10)] },
  { id: 44, hasEventSymbol: ev(44), coordinates: [c('H',5),c('D',5),c('K',2)] },
  { id: 45, hasEventSymbol: ev(45), coordinates: [c('H',1),c('I',1),c('E',9)] },
  { id: 46, hasEventSymbol: ev(46), coordinates: [c('I',12),c('J',2),c('J',11)] },
  { id: 47, hasEventSymbol: ev(47), coordinates: [c('I',10),c('H',4),c('A',3)] },
  { id: 48, hasEventSymbol: ev(48), coordinates: [c('I',6),c('J',3),c('F',5)] },
  { id: 49, hasEventSymbol: ev(49), coordinates: [c('K',5),c('F',6),c('J',6)] },
  { id: 50, hasEventSymbol: ev(50), coordinates: [c('G',1),c('C',3),c('H',13)] },
] as const;
