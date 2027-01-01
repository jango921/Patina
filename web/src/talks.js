// The conversations of the clones at the Republic Outposts, by the game's own numbers: [text, recording]. Which recording belongs to which text was settled by listening to them; that it came step by step
// with "Next" is filmed (Fives, youtube.com/watch?v=XeXpVzcTQec). ask: the first line is a question. mission: the last one offers a mission (not built). The other answers, Yes, No and Close, are our guess.
// Rex has a recording about a checkpoint, too (5713), but its text is not in the files.
export const ANSWERS = { next: 3794, yes: 3981, no: 3988, close: 32245 };
export const TALKS = {
  CaptainRex: { name: 'Captain Rex', ask: true, lines: [[50397, 5711], [50400, 5712], [50402, 5714], [50404, 5715]] },
  Kix: { name: 'Kix', lines: [[50650, 5981]] },
  Fives: { name: 'Fives', under: '<501st Legion>', mission: true, lines: [[50412, 5776], [50414, 5777], [50416, 5778]] },
  CommanderWolffe: { name: 'Commander Wolffe', ask: true, lines: [[51712, 5986], [51716, 5987], [51718, 5988], [51720, 5991], [51722, 5989]] },
};
