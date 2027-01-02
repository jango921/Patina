// The card table of Card Assault for tools/build-cards.mjs (see there, and web/src/cards/rules.js for what the abilities mean).
// From the game: cost, attack, defense, holocrons, faction and picture of every card with a start screen ('sNN') or on trading_cards_strip ('strip-N'); the names, stages, prizes and
// what an opponent starts with (locale texts 51869 to 51932 and 53771 to 53810); the text of the Destroyer Droid; the five bonus cards by name (53820 to 53824).
// Ours, as the card game's own client is lost: all other abilities (t: 'o'), the numbers of cards without such a picture (n: 'o'), the decks, and the wording of SAYS and LESSON.
const base = (id, f, kind, name, type, art, gems, text, fx) => ({ id, f, kind, name, type, art, gems, text, fx, t: 'o', ...(/^\d/.test(art) && { n: 'o' }) });
const U = (id, f, name, type, art, [cost, a, d], gems, text, ...fx) => ({ ...base(id, f, 'unit', name, type, art, gems, text, fx), cost, a, d });
const T = (id, f, name, type, art, cost, gems, text, what, when) => ({ ...base(id, f, 'tactic', name, type, art, gems, text, []), cost, do: what, ...(when && { when }) });
const R = (id, f, name, type, art, gems, text, ...fx) => ({ ...base(id, f, 'resource', name, type, art, gems, text, fx), cost: 0 });
// the abilities that come often
const gems = (need, ...what) => ({ on: 'gems', need, do: what }), when = (on, ...what) => ({ on, do: what }), pay = (credits, ...what) => ({ on: 'pay', credits, do: what }), force = (n, ...what) => ({ on: 'force', force: n, do: what });
const me = (x) => ({ on: 'static', who: 'me', ...x }), others = (x) => ({ on: 'static', who: 'others', ...x }), allies = (x) => ({ on: 'static', who: 'allies', ...x }), att = (n) => ['att', n], def = (n) => ['def', n], draw = (n) => ['draw', n], score = (n) => ['score', n];

export const CARDS = [
  // ---- the prizes of Series One ----
  T('doubledefense', 'R', 'Double Defense', 'Maneuver', 's01', 3, 'ry', '+4 defense.', [def(4)], 'defending'),
  U('atte', 'R', 'AT-TE', 'Vehicle, Walker', 's02', [4, 4, 6], 'yyy', 'Collect 2: +2 attack.', me({ a: 2, collect: 2 })),
  R('rexsidearm', 'R', "Rex's Sidearm", 'Weapon', 's03', 'ry', '{f}1 {>} +1 attack and +1 defense.', force(1, att(1), def(1))),
  U('rex', 'H', 'Captain Rex', 'Hero, Clone, Soldier', 's04', [5, 4, 6], 'ryyb', 'Your other Republic units get +1 attack.\n{r}{y}: +2 attack.', others({ f: 'R', a: 1 }), gems('ry', att(2))),
  T('superior', 'U', 'Superior Position', 'Maneuver', 's05', 3, 'rg', '+3 attack. If you win, draw a card.', [att(3), ['later', {}, draw(1)]], 'attacking'),
  U('bobaboy', 'U', 'Boba Fett', 'Bounty Hunter', 's06', [2, 4, 3], 'r', 'When I am destroyed, draw a card.', when('destroyed', draw(1))),
  R('aurrablaster', 'U', "Aurra Sing's Blaster", 'Weapon', 's07', 'rgg', '{f}2 {>} +2 attack.', { ...force(2, att(2)), when: 'attacking' }),
  U('aurra', 'H', 'Aurra Sing', 'Hero, Bounty Hunter', 's08', [5, 5, 6], 'rygg', '{g}{g}: +2 attack.\nWhen I win while attacking, draw a card.', gems('gg', att(2)), { ...when('win', draw(1)), attacking: true }),
  T('twinattack', 'S', 'Twin Attack', 'Maneuver', 's09', 3, 'gb', 'Turn over 2 more cards.', [['flips', 2]]),
  U('karis', 'S', 'Karis', 'Nightsister, Warrior', 's10', [3, 4, 3], 'bb', '{b}: +1 attack and +1 defense.', gems('b', att(1), def(1))),
  R('asajjsabers', 'S', "Asajj's Lightsabers", 'Weapon, Lightsaber', 's11', 'gbb', 'Your Warriors get +1 attack.', allies({ type: 'Warrior', a: 1 })),
  U('asajj', 'H', 'Asajj Ventress', 'Hero, Warrior', 's12', [5, 6, 6], 'rgbb', '{b}{b}: +2 attack.', gems('bb', att(2))),
  T('tables', 'U', 'Turning the Tables', 'Trick', 's13', 2, 'rg', 'The other unit gets -2 attack and -2 defense.', [['weaken', 2]]),
  U('xanadu', 'U', 'Xanadu Blood', 'Vehicle, Starship', 's14', [3, 3, 4], 'gg', 'When I patrol, draw a card.', when('patrol', draw(1))),
  R('baneblaster', 'U', "Cad Bane's Blaster", 'Weapon', 's15', 'rrg', '{f}2 {>} +1 attack. If you win, draw a card.', { ...force(2, att(1), ['later', {}, draw(1)]), when: 'attacking' }),
  U('bane', 'H', 'Cad Bane', 'Hero, Bounty Hunter', 's16', [5, 4, 5], 'rryg', 'When I come into play, exhaust and stun the unit opposite.\n{r}{r}: +3 attack.', when('enter', ['stunFoe']), gems('rr', att(3))),
  T('unstoppable', 'S', 'Unstoppable', 'Rage', 's17', 2, 'ggbb', '+2 attack. Warriors get +4 instead.', [['plus', { type: 'Warrior', a: 2, a2: 4 }]], 'attacking'),
  U('savage', 'S', 'Savage Opress', 'Warrior', 's18', [3, 4, 4], 'gg', 'While attacking: +1 attack.', me({ a: 1, when: 'attacking' })),
  R('maulsaber', 'S', "Darth Maul's Lightsaber", 'Weapon, Lightsaber', 's19', 'gb', '{f}2 {>} +2 attack.', { ...force(2, att(2)), when: 'attacking' }),
  U('maul', 'H', 'Darth Maul', 'Hero, Warrior', 's20', [5, 6, 4], 'ygbb', 'When I win by 4 or more while attacking, you may ready me.', { ...when('win', ['readyMe']), attacking: true, may: true, by: 4 }),
  T('desperate', 'R', 'Desperate Block', 'Maneuver', 's21', 4, 'rryy', 'Your unit is not destroyed in this battle.', [['safe']], 'defending'),
  U('anakinship', 'R', "Anakin's Starfighter", 'Vehicle, Starship', 's22', [3, 0, 4], 'yy', 'I get +1 attack and +1 defense for each of your other units in battle.\nWhen I patrol, draw a card.', when('attacks', ['per', 'allies', 1, 1]), when('attacked', ['per', 'allies', 1, 1]), when('patrol', draw(1))),
  R('anakinsaber', 'R', "Anakin's Lightsaber", 'Weapon, Lightsaber', 's23', 'rryy', 'Your Jedi get +1 attack and +1 defense.', allies({ type: 'Jedi', a: 1, d: 1 })),
  U('anakin', 'H', 'Anakin Skywalker', 'Hero, Jedi, Warrior', 's24', [5, 4, 5], 'rryg', '{r}: +2 attack.\n{y}: +2 defense.', gems('r', att(2)), gems('y', def(2))),
  T('affairs', 'I', 'Affairs of State', 'Diplomacy', 's25', 3, 'yybb', 'End this battle. Nobody wins. Draw a card.', [['safe'], ['noScore'], draw(1)], 'defending'),
  U('coronet', 'I', 'Coronet', 'Vehicle, Starship', 's26', [4, 5, 4], 'bbb', 'Your other units get +1 defense.', others({ d: 1 })),
  R('deactivator', 'I', 'Droid Deactivator', 'Gadget', 's27', 'yybb', '{c}3 {>} Stun a unit.', pay(3, ['stun', {}])),
  U('satine', 'H', 'Satine Kryze', 'Hero, Senator', 's28', [5, 6, 6], 'ryyb', 'When I patrol, draw a card.', when('patrol', draw(1))),
  T('invisibility', 'I', 'Mystical Invisibility', 'Magic', 's29', 2, 'yb', '+2 defense. Nightsisters get +4 instead.', [['plus', { type: 'Nightsister', d: 2, d2: 4 }]], 'defending'),
  U('naaleth', 'I', "Naa'leth", 'Nightsister, Warrior', 's30', [3, 3, 3], 'yy', '{y}{b}: +3 attack and +3 defense.', gems('yb', att(3), def(3))),
  R('energybow', 'I', 'Nightsister Energy Bow', 'Weapon', 's31', 'yb', 'Your Nightsisters get +2 attack.', allies({ type: 'Nightsister', a: 2 })),
  U('talzin', 'H', 'Mother Talzin', 'Hero, Nightsister', 's32', [5, 5, 6], 'rybb', 'Your other Nightsisters get +1 attack and +1 defense.\n{b}{b}: +2 attack.', others({ type: 'Nightsister', a: 1, d: 1 }), gems('bb', att(2))),
  // ---- the prizes of Series Two ----
  R('hiredhelp', 'S', 'Hired Help', 'Ally', 's40', 'ggb', '{c}3 {>} Draw 2 cards, then discard one.', pay(3, draw(2), ['toss'])),
  U('kalani', 'S', 'General Kalani', 'Droid, Commander', 's41', [4, 5, 5], 'ggg', 'Your other Droids get +1 attack.', others({ type: 'Droid', a: 1 })),
  R('survivor', 'U', 'Survivor', 'Event', 's42', 'rg', 'When one of your units is destroyed, you may turn me face down to return it to your hand.', { on: 'saves', turn: true, to: 'hand', do: [] }),
  U('derrown', 'U', 'Derrown', 'Bounty Hunter', 's43', [4, 5, 4], 'ggg', '{g}: +1 attack and +1 defense.', gems('g', att(1), def(1))),
  T('massacre', 'S', 'Massacre', 'Rage', 's44', 2, 'gb', '+2 attack. If you win by 4 or more, score a card.', [att(2), ['later', { by: 4 }, score(1)]], 'attacking'),
  U('ig100', 'S', 'IG-100 MagnaGuard', 'Droid, Warrior', 's45', [4, 5, 4], 'bbb', 'While defending: +2 defense.', me({ d: 2, when: 'defending' })),
  R('probelaunch', 'S', 'Probe Launch', 'Event', 's46', 'gbb', '{c}2 {>} Look at the top card of your deck. You may discard it. Draw a card.', pay(2, ['peek'], draw(1))),
  U('eval', 'H', 'Moralo Eval', 'Hero, Bounty Hunter', 's47', [5, 6, 6], 'ygbb', 'When I win, the other side discards a scored card from its pile here.', when('win', ['unscoreHere'])),
  T('crippled', 'U', 'Crippled', 'Trick', 's48', 2, 'rg', 'The other unit is exhausted and stunned.\n+1 attack and +1 defense.', [att(1), def(1), ['stunFoe']]),
  U('bobafett', 'U', 'Boba Fett', 'Bounty Hunter', 's49', [4, 4, 4], 'ggg', 'I cost 2 less if you have another Bounty Hunter in play.', { on: 'cost', less: 2, ally: 'Bounty Hunter' }),
  R('traitors', 'U', 'Traitors', 'Event', 's50', 'rrg', '{c}4 {>} Exchange two of the other side\'s units.', pay(4, ['swap', 'foe'])),
  U('jabba', 'H', 'Jabba the Hutt', 'Hero, Hutt', 's51', [5, 5, 4], 'rygg', 'When I come into play, draw a card.\nYour Bounty Hunters get +1 attack.', when('enter', draw(1)), others({ type: 'Bounty Hunter', a: 1 })),
  T('deathwatch', 'I', 'Welcome to Death Watch', 'Maneuver', 's52', 3, 'yyb', '+2 attack and +2 defense. Mandalorians get +4 instead.', [['plus', { type: 'Mandalorian', a: 2, d: 2, a2: 4, d2: 4 }]]),
  R('evading', 'I', 'Evading the Police', 'Event', 's53', 'yybb', '{c}2 {>} Move one of your units to an empty space.', pay(2, ['move', 'own'])),
  R('ritual', 'I', 'Initiation Ritual', 'Event', 's54', 'yb', 'Your Mandalorians and Nightsisters get +1 attack.', allies({ type: 'Mandalorian|Nightsister', a: 1 })),
  U('bokatan', 'H', 'Bo-Katan', 'Hero, Mandalorian', 's55', [5, 6, 5], 'rgbb', 'Your other Mandalorians get +1 attack and +1 defense.\n{b}: +1 attack.', others({ type: 'Mandalorian', a: 1, d: 1 }), gems('b', att(1))),
  T('train', 'R', 'Train and Observe', 'Training', 's56', 2, 'ry', '+2 attack. Draw a card.', [att(2), draw(1)], 'attacking'),
  R('plea', 'R', 'A Plea for Help', 'Event', 's57', 'rry', '{c}3 {>} Take a unit from your discard pile into your hand.', pay(3, ['fetch', { kind: 'unit' }])),
  R('speech', 'R', 'Inspiring Speech', 'Event', 's58', 'ry', '{c}3 {>} Your other units get +1 attack this turn.', pay(3, ['turnAtt', 1])),
  U('krell', 'H', 'Pong Krell', 'Hero, Jedi, Warrior', 's59', [5, 6, 7], 'rryb', 'When I am destroyed, discard a card.', when('destroyed', ['toss'])),

  // ---- Republic ----
  U('cadet', 'R', 'Clone Private', 'Clone, Soldier', 100020289, [1, 2, 2], 'r', 'When I am relieved, draw a card.', when('relieved', draw(1))),
  U('r2', 'R', 'R2-D2', 'Droid, Astromech', 100020313, [1, 1, 2], 'yy', 'Your Starships get +1 attack.', others({ type: 'Starship', a: 1 })),
  U('atrt', 'R', 'AT-RT', 'Vehicle, Walker', 100020325, [2, 3, 2], 'y', 'While attacking: +1 attack.', me({ a: 1, when: 'attacking' })),
  U('echo', 'R', 'Clone Trooper Echo', 'Clone, Soldier', 100020340, [2, 2, 3], 'r', '{r}: +2 defense.', gems('r', def(2))),
  U('clone', 'R', 'Clone Trooper', 'Clone, Soldier', 100022567, [3, 3, 4], 'ry', '{y}: +1 attack and +1 defense.', gems('y', att(1), def(1))),
  U('ywing', 'R', 'BTL-B Y-wing', 'Vehicle, Starship', 100022569, [3, 4, 3], 'yy', 'When I patrol, draw a card.', when('patrol', draw(1))),
  U('cody', 'R', 'Commander Cody', 'Clone, Commander', 100022528, [4, 4, 5], 'ry', 'Your other Clones get +1 attack.', others({ type: 'Clone', a: 1 })),
  U('gunship', 'R', 'Republic Gunship', 'Vehicle, Starship', 100022533, [4, 4, 4], 'ryy', 'When I come into play, you may play a cost 1 unit from your hand into an empty space for free.', when('enter', ['free', { cost: 1 }])),
  U('kit', 'R', 'Kit Fisto', 'Jedi', 'strip-1', [4, 4, 4], 'rrr', '{r}{r}: +3 attack.', gems('rr', att(3))),
  U('obiwan', 'H', 'Obi-Wan Kenobi', 'Hero, Jedi', 100022531, [5, 4, 6], 'ryyb', '{y}: +2 defense.\n{f}2 {>} +2 attack.', gems('y', def(2)), force(2, att(2))),
  T('covering', 'R', 'Covering Fire', 'Maneuver', 100022553, 2, 'ry', '+2 attack and +2 defense.', [att(2), def(2)]),
  T('rally', 'R', 'Rally the Troops', 'Maneuver', 100022556, 1, 'r', '+1 attack and +1 defense for each of your other units.', [['per', 'allies', 1, 1]]),
  R('bridge', 'R', 'Cruiser Bridge', 'Location', 100020307, 'ry', '{c}2 {>} Draw a card.', pay(2, draw(1))),
  R('surveillance', 'R', 'Surveillance', 'Event', 100020311, 'ry', '{f}2 {>} +2 defense.', { ...force(2, def(2)), when: 'defending' }),
  // ---- Separatists ----
  U('stap', 'S', 'Battle Droid', 'Droid, Soldier', 100022560, [1, 3, 2], 'g', 'When I am relieved, draw a card.', when('relieved', draw(1))),
  U('recon', 'S', 'Separatist Recon Droid', 'Droid', 100022559, [1, 1, 2], 'b', 'When I come into play, look at the top card of your deck. You may discard it.', when('enter', ['peek'])),
  U('hyena', 'S', 'Hyena Droid Bomber', 'Droid, Starship', 100022552, [2, 3, 2], 'gb', 'While attacking: +1 attack.', me({ a: 1, when: 'attacking' })),
  U('b2', 'S', 'Super Battle Droid', 'Droid, Soldier', 100022571, [3, 4, 3], 'gg', '{g}: +1 attack.', gems('g', att(1))),
  { ...U('droideka', 'S', 'Destroyer Droid', 'Droid', 'strip-4', [3, 4, 4], 'gg', 'Collect 3: +2 attack.\n{b}: Play a cost 1 unit into an empty space for free.', me({ a: 2, collect: 3 }), gems('b', ['free', { cost: 1 }])), t: undefined },
  U('nute', 'S', 'Nute Gunray', 'Leader', 100022512, [2, 1, 4], 'gb', 'When another of your units wins by 4 or more, draw a card.', { ...when('allyWin', draw(1)), by: 4 }),
  U('recusant', 'S', 'Banking Clan Frigate', 'Vehicle, Starship', 100020330, [4, 4, 5], 'gb', 'When I patrol, draw a card.', when('patrol', draw(1))),
  U('battleship', 'S', 'Invincible', 'Vehicle, Starship', 100022545, [4, 5, 4], 'gbb', '{b}: +2 defense.', gems('b', def(2))),
  U('malevolence', 'S', 'Malevolence', 'Vehicle, Starship', 100020305, [5, 5, 6], 'ggb', 'When I come into play, stun the unit opposite.', when('enter', ['stunFoe'])),
  U('sidious', 'H', 'Darth Sidious', 'Hero, Sith', 100022532, [5, 5, 5], 'rgbb', '{b}: The other unit gets -2 attack and -2 defense.', gems('b', ['weaken', 2])),
  T('swarm', 'S', 'Droid Swarm', 'Maneuver', 100022511, 3, 'gb', '+2 attack. If you win, score a card.', [att(2), ['later', {}, score(1)]], 'attacking'),
  T('overload', 'S', 'Shield Generator', 'Gadget', 100022540, 2, 'g', '+3 defense.', [def(3)], 'defending'),
  R('assault', 'S', 'Droid Assault', 'Event', 100022530, 'gb', '{c}2 {>} Draw a card.', pay(2, draw(1))),
  R('rage', 'S', 'Fueled by Rage', 'Event', 100020306, 'gb', '{f}2 {>} +2 attack.', { ...force(2, att(2)), when: 'attacking' }),
  // ---- Underworld ----
  U('pirate', 'U', 'Todo 360', 'Droid', 100022517, [1, 2, 2], 'r', 'When I am relieved, draw a card.', when('relieved', draw(1))),
  U('lizard', 'U', 'Pilf Mukmuk', 'Creature', 100020310, [1, 3, 1], 'g', 'When I win, draw a card.', when('win', draw(1))),
  U('starhawk', 'U', 'CK-6 Swoop', 'Vehicle, Speeder', 100020345, [2, 3, 3], 'g', 'While attacking: +1 attack.', me({ a: 1, when: 'attacking' })),
  U('greedo', 'U', 'Bannamu', 'Thief', 100022568, [2, 3, 3], 'r', 'When I win, draw a card.', when('win', draw(1))),
  U('teeva', 'U', 'Gha Nachkt', 'Trader', 100020301, [2, 3, 2], 'rg', 'When I patrol, draw a card.', when('patrol', draw(1))),
  U('shahan', 'U', 'Shahan Alama', 'Bounty Hunter', 100022564, [3, 3, 4], 'rg', 'When I win while attacking, draw a card.', { ...when('win', draw(1)), attacking: true }),
  U('cato', 'U', 'Cato Parasitti', 'Bounty Hunter', 100022577, [3, 4, 4], 'gg', '{g}: +2 attack.', gems('g', att(2))),
  U('sugi', 'U', 'Sugi', 'Bounty Hunter', 100022576, [4, 4, 5], 'rg', 'Your other Bounty Hunters get +1 defense.', others({ type: 'Bounty Hunter', d: 1 })),
  U('claw', 'U', "Vulture's Claw", 'Vehicle, Starship', 100020317, [4, 5, 5], 'rr', '{r}: +1 attack.', gems('r', att(1))),
  U('hondo', 'H', 'Hondo Ohnaka', 'Hero, Pirate', 100022542, [5, 5, 5], 'rrgg', 'When I win, draw 2 cards.', when('win', draw(2))),
  T('ambush', 'U', 'Ambush', 'Maneuver', 100022566, 2, 'rg', '+3 attack.', [att(3)], 'attacking'),
  T('bluff', 'U', 'Bluff', 'Trick', 100022554, 1, 'g', 'The other unit gets -1 attack and -1 defense.', [['weaken', 1]]),
  R('longshot', 'U', 'Long Shot', 'Event', 100022514, 'rg', '{f}2 {>} +2 attack.', { ...force(2, att(2)), when: 'attacking' }),
  R('hideout', 'U', 'Hideout', 'Location', 100020326, 'rg', '{c}2 {>} Draw a card.', pay(2, draw(1))),
  // ---- Independents ----
  U('jarjar', 'I', 'Jar Jar Binks', 'Gungan', 100020341, [1, 1, 3], 'y', 'When I am destroyed, draw a card.', when('destroyed', draw(1))),
  U('peppi', 'I', 'Peppi Bow', 'Gungan', 100020334, [1, 2, 2], 'b', 'When I am relieved, draw a card.', when('relieved', draw(1))),
  U('thisen', 'I', 'Thi-Sen', 'Talz, Warrior', 100022575, [2, 3, 3], 'y', '{b}: +1 attack.', gems('b', att(1))),
  U('chuchi', 'I', 'Riyo Chuchi', 'Senator', 100022519, [2, 2, 3], 'yb', 'When I patrol, draw a card.', when('patrol', draw(1))),
  U('padme', 'I', 'Senator Amidala', 'Senator', 100020299, [3, 3, 4], 'yb', 'Your other Senators get +1 attack and +1 defense.', others({ type: 'Senator', a: 1, d: 1 })),
  U('commando', 'I', 'Senate Commando', 'Soldier, Guard', 100020346, [3, 3, 4], 'b', 'While defending: +1 defense.', me({ d: 1, when: 'defending' })),
  U('bail', 'I', 'Bail Organa', 'Senator', 100020322, [3, 3, 3], 'yb', 'When I come into play, draw a card.', when('enter', draw(1))),
  U('typho', 'I', 'Gregar Typho', 'Soldier, Guard', 100022322, [4, 4, 5], 'yb', '{y}: +2 defense.', gems('y', def(2))),
  U('chewie', 'I', 'Chewbacca', 'Wookiee, Warrior', 100022810, [4, 5, 4], 'yy', '{y}: +1 attack.', gems('y', att(1))),
  U('vizsla', 'H', 'Pre Vizsla', 'Hero, Mandalorian', 100022537, [5, 5, 5], 'rybb', '{b}: +2 attack.', gems('b', att(2))),
  T('negotiate', 'I', 'Negotiation', 'Diplomacy', 100022557, 2, 'yb', '+3 defense.', [def(3)], 'defending'),
  T('resolve', 'I', 'Stand Together', 'Maneuver', 100022534, 2, 'yb', '+2 attack and +2 defense.', [att(2), def(2)]),
  R('spaceport', 'I', 'Spaceport', 'Location', 100020332, 'yb', '{c}2 {>} Draw a card.', pay(2, draw(1))),
  R('senate', 'I', 'Senate Chamber', 'Location', 100022513, 'yb', '{f}2 {>} +2 defense.', { ...force(2, def(2)), when: 'defending' }),
  // ---- the bonus cards of the Scoundrel ----
  R('buildsaber', 'R', 'Building a Lightsaber', 'Event', 100020353, 'rry', 'Your Jedi get +2 attack.', allies({ type: 'Jedi', a: 2 })),
  T('teamwork', 'U', 'Teamwork', 'Maneuver', 100022527, 2, 'rgg', '+2 attack and +2 defense for each of your other units.', [['per', 'allies', 2, 2]]),
  T('dazzling', 'I', 'Dazzling Performance', 'Trick', 100020339, 2, 'ybb', '+2 defense. Draw a card.', [def(2), draw(1)], 'defending'),
  R('forearmed', 'S', 'Forearmed', 'Event', 100020344, 'ggb', 'Your Droids get +1 attack and +1 defense.', allies({ type: 'Droid', a: 1, d: 1 })),
  U('hahsoka', 'H', 'Ahsoka Tano', 'Hero, Jedi, Warrior', 'strip-2', [5, 4, 6], 'rygb', '{g}: +1 attack and +1 defense.', gems('g', att(1), def(1))),
];

export const DECKS = {
  R: { name: 'Republic', cards: 'cadet3 r2,3 atrt3 echo3 clone3 ywing3 cody3 gunship3 kit2 obiwan2 covering3 rally3 bridge3 surveillance3' },
  S: { name: 'Separatist', cards: 'stap3 recon3 hyena3 b2,3 droideka3 nute2 recusant3 battleship3 malevolence3 sidious2 swarm3 overload3 assault3 rage3' },
  U: { name: 'Underworld', cards: 'pirate3 lizard3 starhawk3 greedo3 teeva3 shahan3 cato3 sugi3 claw3 hondo2 ambush3 bluff3 longshot3 hideout2' },
  I: { name: 'Independent', cards: 'jarjar3 peppi3 thisen3 chuchi3 padme3 commando3 bail3 typho3 chewie2 vizsla2 negotiate3 resolve3 spaceport3 senate3' },
  rex: { cards: 'cadet3 r2,2 atrt3 echo3 clone3 cody3 gunship3 atte3 rex3 covering3 doubledefense3 rally2 rexsidearm3 bridge3' },
  aurra: { cards: 'pirate3 lizard3 starhawk3 greedo3 shahan3 cato3 sugi3 bobaboy3 aurra3 ambush3 superior3 bluff2 aurrablaster3 hideout2' },
  asajj: { cards: 'stap3 recon3 hyena3 b2,3 droideka3 recusant3 battleship2 karis3 asajj3 swarm2 overload3 twinattack3 asajjsabers3 assault3' },
  bane: { cards: 'pirate3 lizard3 greedo3 teeva3 shahan3 cato3 sugi2 claw3 xanadu3 bane3 ambush3 tables3 baneblaster3 hideout2' },
  maul: { cards: 'stap3 recon3 hyena3 b2,3 droideka3 karis3 battleship2 savage3 maul3 swarm3 unstoppable3 overload2 maulsaber3 rage3' },
  anakin: { cards: 'cadet3 r2,3 atrt3 clone3 ywing3 kit3 gunship2 anakinship3 anakin3 covering3 desperate3 rally2 anakinsaber3 bridge3' },
  satine: { cards: 'jarjar3 peppi3 thisen3 chuchi3 padme3 commando3 typho3 coronet3 satine3 negotiate3 affairs3 resolve2 deactivator3 spaceport2' },
  talzin: { cards: 'jarjar2 peppi3 thisen3 chuchi3 commando3 chewie3 typho2 naaleth3 karis3 talzin3 resolve3 invisibility3 energybow3 senate3' },
  eval: { cards: 'stap3 recon3 hyena3 b2,3 droideka3 kalani3 ig100,3 battleship2 eval3 massacre3 swarm3 overload2 hiredhelp2 probelaunch2 rage2' },
  jabba: { cards: 'pirate3 lizard3 greedo3 shahan3 cato3 sugi3 derrown3 bobafett3 jabba3 crippled3 ambush3 bluff2 survivor2 traitors1 longshot2' },
  bokatan: { cards: 'jarjar2 peppi3 thisen3 chuchi3 commando3 padme3 chewie3 typho2 vizsla3 bokatan3 deathwatch3 resolve3 evading1 ritual3 spaceport2' },
  krell: { cards: 'cadet3 r2,2 atrt3 echo3 clone3 kit3 cody3 gunship3 krell3 train3 covering3 rally2 plea2 speech1 surveillance3' },
};
export const FOES = { rex: ['Captain Rex', 's04'], aurra: ['Aurra Sing', 's08'], asajj: ['Asajj Ventress', 's12'], bane: ['Cad Bane', 's16'], maul: ['Darth Maul', 's20'], anakin: ['Anakin Skywalker', 's24'], satine: ['Satine Kryze', 's28'], talzin: ['Mother Talzin', 's32'],
  eval: ['Moralo Eval', 's47'], jabba: ['Jabba the Hutt', 's51'], bokatan: ['Bo-Katan', 's55'], krell: ['Pong Krell', 's59'] };
export const BONUS = ['buildsaber', 'teamwork', 'dazzling', 'forearmed', 'hahsoka'];

// The first series: eight opponents with four stages each, for a tactic, a unit, a resource and the hero. They say themselves what they start with.
const four = (foe, tactic, unit, resource, hero) => [[foe, tactic, []], [foe, unit, [unit]], [foe, resource, [unit, resource]], [foe, hero, []]];
export const SERIES = [
  { id: 'a', label: 53811, group: 116, back: 'CardAssaultSeries1', text: (i) => [51869 + 2 * i, 51870 + 2 * i], stages: [...four('rex', 'doubledefense', 'atte', 'rexsidearm', 'rex'), ...four('aurra', 'superior', 'bobaboy', 'aurrablaster', 'aurra'), ...four('asajj', 'twinattack', 'karis', 'asajjsabers', 'asajj'),
    ...four('bane', 'tables', 'xanadu', 'baneblaster', 'bane'), ...four('maul', 'unstoppable', 'savage', 'maulsaber', 'maul'), ...four('anakin', 'desperate', 'anakinship', 'anakinsaber', 'anakin'), ...four('satine', 'affairs', 'coronet', 'deactivator', 'satine'), ...four('talzin', 'invisibility', 'naaleth', 'energybow', 'talzin')] },
  { id: 'b', label: 53812, group: 126, back: 'CardAssaultSeries2', text: (i) => [53771 + i, 53791 + i], stages: [['eval', 'hiredhelp', []], ['eval', 'kalani', ['rage']], ['jabba', 'survivor', []], ['jabba', 'derrown', ['longshot']], ['krell', 'train', []], ['krell', 'plea', []], ['krell', 'speech', []], ['jabba', 'crippled', []], ['jabba', 'bobafett', []], ['jabba', 'traitors', []],
    ['eval', 'massacre', []], ['eval', 'ig100', []], ['eval', 'probelaunch', []], ['eval', 'eval', []], ['jabba', 'jabba', []], ['bokatan', 'deathwatch', []], ['bokatan', 'evading', []], ['bokatan', 'ritual', []], ['bokatan', 'bokatan', ['spaceport']], ['krell', 'krell', ['surveillance']]] },
];

// What the two say, and the lines of the log. %: a card or a name
export const SAYS = {
  victory: 'Victory!', defeat: 'Defeat', won1: 'You have won the match.', lost1: 'You have lost the match.', readies: 'Ready Phase',
  turn: 'begins a turn.', played: 'plays %.', stock: 'puts % into the inventory.', down: 'puts a card face down into the inventory.', relieved: '% is relieved.', able: 'uses %.', back: 'takes % back.', battle: 'attacks %.', patrol: 'patrols and scores a card.', redraw: '% draws a new hand.', shuffle: 'shuffles the discard pile into a new deck.', won: 'wins the battle.', tie: 'The battle is a tie.',
  thinks: { ready: 'Getting ready ...', stock: 'Choosing a card for the inventory ...', set: 'Playing cards ...', go: 'Planning an attack ...', tactic: 'Thinking about tactics ...', any: 'Thinking ...' },
  ask: { hand: 'Keep these cards, or draw six new ones?', stock: 'Put a card into your inventory.', set: 'Play units or use abilities.', setDone: 'Nothing more to play. Click END.', go: 'Attack or patrol with your units.', patrol: 'The way is clear: send your units on patrol.', goDone: 'All units are exhausted. Click END.',
    tactic: 'Play a tactic or use an ability?', tacticDone: 'You have no tactic to play.', react: 'Use %?', peek: 'Your next card is %.', discard: 'Choose a card to discard.', holocrons: 'Choose a resource to turn face down.', ready: 'Choose a unit to ready.', tire: 'Choose a unit to exhaust.', trade: 'Choose a unit to give up.', take: 'Choose a card.', free: 'Choose a unit to play for free.', place: 'Choose a space for it.',
    pile: 'Choose a pile of scored cards.', shift: 'Choose where it goes.', kill: 'Choose a unit to destroy.', stun: 'Choose a unit to stun.', home: 'Choose a unit to send back.', own: 'Choose one of your units.', freeAttack: 'Choose a unit to attack with.', move: 'Choose a unit to move.', moveTo: 'Choose an empty space.', swap: 'Choose a unit.', cover: 'Choose a resource to turn face down.', sort: 'Which card comes first?',
    relieve: 'Replace the unit that is there?', column: 'Choose a space for this unit.', over: 'The match is over.' },
};

// "Learn to Play". The steps are in web/src/cards/lesson.js; each text belongs to one of them by its number.
export const LESSON = [
  'Welcome to Card Assault, cadet! I am Captain Rex. We join a match that is almost decided.', 'The first side to **score 12 cards** wins. You have 6, I have 10. Time to catch up!', 'Every turn has three phases.\n[phases G]\nIt is your **Go Phase**: your units may act.', 'Nobody stands opposite your *Super Battle Droid*. Double-click it to send it on **patrol**.',
  '[score patrol]\nA patrol always scores one card.', 'Your *Battle Droid* faces a *CK-6 Swoop*. Double-click it to **attack**.',
  'Each side turned over a card. Every **holocron** on it adds 1. Your attack is higher than my defense: you win!', '[score attack]\nThe loser is destroyed, and the attacker scores a card.', 'Your units are exhausted. Click **END** to finish your turn.',
  'Now I attack you. When you are attacked, your **defense** counts.', 'You have no tactics to play. Click **PASS**.', 'Both sides are equal: a **tie**.', 'In a tie both units are destroyed, and nobody scores.',
  'Your turn again.\n[phases R]\nIn the **Ready Phase** your units are readied.', 'You also draw two cards.\n[hand]', '[phases S]\nIn the **Set Phase** you first put one card into your **inventory**.', { text: 'Double-click *Droid Assault*. It is a resource, so it lies face up and its ability can be used.', mark: 'stock' },
  '[credits 4]\nEvery card in your inventory gives you one **credit** each turn.', 'Credits pay for units and abilities.\n[line {c}2 {>} Draw a card.]', 'Double-click *Droid Assault* in your inventory to draw a card.', 'Nothing else is cheap enough now. Click **END**.', 'The space opposite your *Super Battle Droid* is empty. Send it on patrol!', 'Well done. Click **END**.',
  'I can patrol too. That is 11 cards for me: you have to win this turn!', { text: 'Any card can go into the inventory. Put *Malevolence* there: it lies face down and still gives a credit.', mark: 'stock' }, 'Five credits: enough for a hero! Play *Ahsoka Tano* into the left space.', 'All credits are spent. Click **END**.', 'Attack *Bannamu* with *Ahsoka Tano*!',
  '[force 5]\nIn a battle every card in your inventory gives you one **Force**. It pays for **tactics**.', 'Double-click *Droid Swarm* to play it.', 'Attack, tactic and holocrons together: a clear victory.', '[score attack]\nOne card for the attack, and *Droid Swarm* scores one more.', 'One card to go. Attack with your *Super Battle Droid*!', 'No tactics left. Click **PASS**.', 'You win the battle, and with it ...',
  '[victory]', 'You know all you need, cadet. Choose a stage, win its cards, and build a deck of your own!',
].map((x) => (typeof x === 'string' ? { text: x } : x));
