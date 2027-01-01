// The words of the original windows. They are the game's own: tools/build-locale.mjs takes them from its text file (locale/en_us_data.dat)
// and writes those the page needs to web/assets/ui/texts.js, by name and by number.
import ORIGINAL from '../assets/ui/texts.js';

// What the game had no words for, as its server sent them. "Recently Played" is ours.
const OURS = { 900006: 'Recently Played', ui_items_ItemCollection: 'Get more' };
// Texts the windows ask for by number, besides those of the minigames
export const NUMBERS = `
  60026 32911 32914 50488 50489 50490 51157 51158 51159 51160 51161 4309 4835 10 11 4115 4116 50474 50492 51170 51169 50454 50455 50599 50600 50601 50603 50604 51787 51596 51597 51598 51600 60273 16821 3982 3983 3984 3985 3986 3989 3990 10578 8555 18474 18478 19300 19860 32455 50704 50705 50706 50707 54061 53054 6381 51452 52693 52770 52773 53009 53811 53812`.trim().split(/\s+/);
// What the minigames are handed when they start
export const GAME_WORDS = `
  1078 5177 8388 8389 8395 8396 8405 8406 8417 8418 8419 8952 8953 8954 8955 8956 8957 8963 8964 8965 8966 8973 8974 8975 8976 9332 9333 9334 9846 9847 9848 9849 9850 9851
  9852 9853 9854 9855 9856 9857 9858 9859 9860 9861 9862 9863 9864 11344 13688 14065 14066 14999 15174 16758 19141 19142 19143 19144 19145 19201 19208 19209 19210 19211
  19212 19213 19214 19229 19724 19725 19726 19727 19728 19729 19730 19731 19732 19734 52692 53474 MGButtonPlay MGButtonLoading ui_Next ui_mgFlow_PlayAgain
  ui_mgFlow_YouReceive ui_mgFlow_Credits ui_mgFlow_TopScores ui_mgFlow_YourHiScore ui_mgFlow_TotalScore ui_mgFlow_FriendsOnly ui_mgFlow_ViewHiScores ui_mgFlow_InviteFriends
  ui_mgFlow_ChallengeLabel ui_ActivityMap_BecomeMember ui_mgLs_GameOver ui_mgLs_YouWin ui_mgFlow_NoTrophies ui_mgFlow_Buy ui_xp ui_minigame_endscreen_upsell
  mg_general_Score mg_general_Time mg_general_Computer mg_general_YouWin mg_general_YouLost mg_general_RoundScore mg_general_TotalScore mg_general_PerfectRound
  mg_general_TimeBonus ui_mg_general_WaitingForOpponent ui_mg_general_YouLose ui_mgRd_Start Tcg_Event.WaitingText BT_Accuracy BT_Goal BT_Points BT_Rank BT_TimeRemaining
  mg_cz_AimHigh mg_cz_CourierDroids mg_cz_SmokingSpeeders mg_cz_GreenSpeeders mg_cz_BewareTodo mg_cz_LongJumps mg_cz_SpeedLanes mg_cz_ClunkerCentral mg_cz_HeavyTraffic
  mg_cz_TodoAttacks mg_cz_TimeWarning mg_cz_ApproachingZiro mg_cz_OutOfTime mg_cz_Time mg_cz_endScreen_JumpStreak mg_cz_endScreen_DroidsJumped mg_cz_endScreen_ObjectsJumped
  mg_cz_endRound_JumpStreak mg_cz_endRound_RoundScore mg_cz_endRound_TotalScore mg_cz_ui_Timer ui_mg_flc_ShipPlacement ui_mg_flc_StealthShip ui_mg_flc_ConsularFrigate
  ui_mg_flc_PeltaFrigate ui_mg_flc_VenatorCruiser ui_mg_flc_RecusantDestroyer ui_mg_flc_ProvidenceDestroyer ui_mg_flc_MunificentFrigate ui_mg_flc_Trident
  ui_mg_flc_AutoPlace ui_mg_flc_DisabledPowerup ui_mg_flc_HomingMissile ui_mg_flc_Bomber ui_mg_flc_Fighters mg_fc_PowerupReminder mg_fc_TimeUp mg_fc_MatchesToWin FP_Time
  FP_Points FP_Found FP_ForceSense mg_memory_Matches mg_memory_Guesses mg_ca_Round mg_memory_Match mg_memory_NoMatch mg_memory_endScreen_Guesses
  mg_memory_endScreen_MatchesMade mg_memory_endScreen_TotalGuesses mg_memory_endScreen_TotalMatches mg_memory_AaylaSecura mg_memory_AdiGallia mg_memory_AhsokaTano
  mg_memory_AnakinSkywalker mg_memory_Anooba mg_memory_AquaDroid mg_memory_ArmoredAssaultTank mg_memory_AsajjVentress mg_memory_Astromech mg_memory_B1Droid
  mg_memory_B2Droid mg_memory_BARCSpeeder mg_memory_BaelOrgana mg_memory_BarissOffee mg_memory_CadBane mg_memory_Chewbacca mg_memory_CountDooku mg_memory_Droideka
  mg_memory_EethKoth mg_memory_GeneralGrievous mg_memory_HailfireTank mg_memory_Jabba mg_memory_JarJar mg_memory_JediStarfighter mg_memory_JocastaNu mg_memory_KiAdiMundi
  mg_memory_KitFisto mg_memory_Kowakian mg_memory_LEPServantDroid mg_memory_LuminaraUnduli mg_memory_MaceWindu mg_memory_MagnaGuard mg_memory_Momong mg_memory_NantexFighter
  mg_memory_NossorRi mg_memory_ObiWan mg_memory_Octuptarra mg_memory_Orphne mg_memory_PadmeAmidala mg_memory_PloKoon mg_memory_PoraxFighter mg_memory_PowerDroid
  mg_memory_ProtocolDroid mg_memory_QuinlanVos mg_memory_RepublicCruiser mg_memory_SavageOpress mg_memory_ShaakTi mg_memory_SpiderDroid mg_memory_Starhawk
  mg_memory_TechnoServiceDroid mg_memory_TriFighter mg_memory_VultureDroid mg_memory_WullfYularen mg_memory_Yoda mg_memory_Ywing mg_memory_ZephyrG Current_Stage SG_Score
  ui_rr_Points mb_Round mb_Score mb_Goal mb_Mines mb_Lives mg_rg_Lives mg_rg_EnemiesDestroyed mg_rg_PlayTime SG_Distance SG_ForcePush mg_aa_blaster_power
  mg_aa_blaster_speed mg_aa_health mg_aa_life mg_aa_thermal_mine mg_general_EnemiesDestroyed mg_ca_AttemptFailed mg_ca_BiggestMultiplier mg_ca_BiggestTurn mg_ca_FreeTurn
  mg_ca_Go mg_ca_Multiplier mg_ca_RoundScore mg_ca_S mg_ca_Score mg_ca_TryAgain mg_ca_Turn mg_ca_TurnLost mg_ca_TurnsLeft mg_ca_Victory ST_Lives ST_Score ST_Streak
  ST_Multiplier ui_rr_CollectionBonus ui_rr_EndScreen_ExtraLivesCollected ui_rr_EndScreen_FuelUpsCollected ui_rr_EndScreen_PointsCollected ui_rr_FreeLife ui_rr_Fuel
  ui_rr_FuelUp ui_rr_Lives ui_rr_StageComplete ui_rr_WarningFuelLow ui_ld_Combo ui_ld_Vs ui_ld_GameOver ui_ld_GetReady ui_ld_Opponent ui_ld_OpponentWins ui_ld_Points
  ui_ld_PressKey ui_ld_Round ui_ld_RoundOver ui_ld_RoundStart ui_ld_WaitingOnOpponent ui_ld_Wins ui_ld_WinsReceiving ui_dd_inst_Force`.trim().split(/\s+/);

const changed = {}, small = new Map(Object.keys(ORIGINAL).map((k) => [k.toLowerCase(), k]));      // capitals do not count
const find = (key) => changed[key] ?? ORIGINAL[key] ?? ORIGINAL[small.get(String(key).toLowerCase())] ?? OURS[key];
export const setText = (key, text) => { changed[key] = text; };
// Keys without words get something readable made of the key; a tooltip is left out instead (tips.js).
const made = new Set(); export const isMade = (text) => made.has(String(text).toUpperCase());
const note = (t) => { made.add(t.toUpperCase()); return t; };
export const label = (key) => find(key) ?? note(String(key).replace(/^ui_[a-z]+_(?:inst_)?/i, '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2'));
export const gameWords = () => GAME_WORDS.map((k) => [k, label(k)]);
export const allWords = () => Object.entries({ ...OURS, ...ORIGINAL, ...changed });
