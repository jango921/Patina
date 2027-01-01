// Short messages over the whole screen, as the game client showed them: its own NotificationSystem.swf (NotificationHandler in client_original/decoded/ScriptsBase.lua).
import { runMovie } from './windows.js';
import { label } from './text.js';

let system = null;
function layer() {
  return system ??= (async () => {
    const box = document.createElement('div'); box.id = 'messages'; document.body.append(box);
    const m = await runMovie(box, 'NotificationSystem.swf', { scaled: false }); await m.until('_root.showNotification'); return m;
  })().catch((e) => { system = null; throw e; });
}
export const show = (type, values, id) => layer().then((m) => m.call('showNotification', type, Object.entries(values).map(([k, v]) => `${k}^${String(v).replace(/[|^]/g, ' ')}|`).join(''), id)).catch((e) => console.warn('no message', e));

export const hide = (id) => { if (system) layer().then((m) => m.call('hideNotification', id)).catch(() => {}); };

// showGenericMessage and showErrorMessage: white or red, one under the other
export const say = (text, color) => { if (text) show('Text', { text, fontSize: 18, textWidth: 600, isStacked: 1, duration: 4, ...(color && { fontColor: color }) }); };
export const sayError = (text) => say(text, '0xFF0000');
// showCreditsReceived: small sums passed in silence
export function sayCredits(n) { if (n > 20) show('CreditsReceived', { text: `${label('ui_notify_Received')} ${n} ${label('ui_notify_Credits')}`, x: 0.5, y: 0.5, relativepos: 1, isQueued: 1 }, 'CreditsReceived'); }
