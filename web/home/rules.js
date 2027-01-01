// What an account may look like. The page uses these to show its ticks, the server to decide. Each returns what is wrong, or ''.
const COMMON = ['password', 'passwort', 'qwerty', 'qwertz', 'azerty', 'asdfgh', 'iloveyou', 'letmein', 'welcome', 'starwars', 'clonewars', 'skywalker', 'lightsaber', 'football', 'baseball', 'dragon', 'monkey', 'sunshine', 'princess', 'superman', 'pokemon', 'minecraft', 'fortnite', 'abc123', 'admin', 'changeme', 'trustno'];
const plain = (s) => s.normalize('NFKC').toLowerCase().replace(/[@4]/g, 'a').replace(/0/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[$5]/g, 's').replace(/[^a-z]/g, '');

export const checkName = (s) => (/^[A-Za-z]+( [A-Za-z]+)*$/.test(s) && s.length >= 3 && s.length <= 20 ? '' : 'Use 3 to 20 letters. Single spaces are fine.');
export const checkGender = (s) => (s === 'male' || s === 'female' ? '' : 'Please choose Male or Female.');
export const checkUsername = (s) => (/^[A-Za-z0-9_]{3,20}$/.test(s) ? '' : 'Use 3 to 20 letters, numbers or underscores.');
export const checkEmail = (s) => (s.length <= 254 && /^[^\s@<>"',;:\\()[\]]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(s) ? '' : 'Please enter a valid e-mail address.');
export function checkPasswordRules(s, username = '', name = '') {
  if ([...s].length < 10) return 'Use at least 10 characters.';
  if (s.length > 128) return 'Use at most 128 characters.';
  if (new Set(s).size < 5) return 'Too easy to guess: use more different characters.';
  const low = s.toLowerCase(), mine = [username, ...name.split(' '), name.replaceAll(' ', '')].map((x) => x.toLowerCase()).filter((x) => x.length >= 4);
  if (mine.some((x) => low.includes(x))) return 'Do not use your own name in it.';
  const left = COMMON.reduce((t, w) => t.replaceAll(plain(w), ''), plain(s)).length, other = low.replace(/[a-z]/g, '');
  if (/^\d+$/.test(s) || (left < 4 && COMMON.some((w) => plain(s).includes(plain(w)))) || (left < 4 && '01234567890123456789 09876543210987654321'.includes(other) && other.length > 5)) return 'Too easy to guess: try a few words in a row.';
  return '';
}
