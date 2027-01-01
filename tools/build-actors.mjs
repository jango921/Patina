// People, droids and moving props: skinned models with the game's own animations.
//   web/assets/glb/actors/<name>.glb ; where they stand is in web/src/people.js
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseDme, remapSkinToSkeleton } from './dme.mjs';
import { readAdr, dress } from './adr.mjs';
import { loadGR2 } from './gr2.mjs';
import { oaat } from './jenkins.mjs';
import { Glb, CT } from './glb.mjs';
import { buildClips } from './anim.mjs';

const ROOT = join(import.meta.dirname, '..'), EX = join(ROOT, 'extracted'), OUT = join(ROOT, 'web/assets/glb/actors');
mkdirSync(OUT, { recursive: true });
const index = (d) => new Map(readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), f]));
const DDS = index('dds'), DME = index('dme'), ADR = index('adr'), GR2 = index('gr2');
const real = (map, n) => map.get(n.toLowerCase());

// name: [parts (.adr), clips { name: gr2 }, look (texture name listed in the .adr)]
const BODY = 'Char_HumanMaleBody_', LADY = 'Char_HumanFemaleBody_';
const outfit = (...l) => ['Char_HumanMaleBody', ...l.map((x) => { const [p, look] = x.split(' '), part = 'Wear_Human_Male_' + p, s = (readAdr(join(EX, 'adr', part + '.adr')).swaps[0] ?? []).find((y) => y.slot === 'texture' && y.label === look); if (!s) throw new Error('no look ' + x); return [part, s.name, null, null, s.hides]; })];
const jedi = (n, idle, talk) => [[`Char_${n}Body`, `Char_${n}Head`], { idle, ...(talk && { talk }) }];
export const ACTORS = {
  Yoda: [['Char_Yoda'], { idle: 'Char_Yoda_Loc_Stand', talk: 'Char_Yoda_Loc_Dialogue_Welcome' }],
  MaceWindu: jedi('MaceWindu', 'Char_MaceWinduBody_Amb_TableStand', 'Char_MaceWinduBody_Amb_TableTalk'),
  ObiWan: jedi('ObiwanKenobi', 'Char_ObiwanKenobiBody_Amb_DialogIdle', 'Char_ObiwanKenobiBody_Amb_DialogTalk_Loop1'),
  Anakin: jedi('Anakin', BODY + 'Loc_Stand', BODY + 'Amb_DialogTalk_Loop2'),
  Ahsoka: jedi('AhsokaTano', LADY + 'Loc_Stand', LADY + 'Amb_DialogTalk'),
  PloKoon: jedi('PloKoon', BODY + 'Loc_Stand', 'Char_PloKoonBody_Amb_DialogTalk'),
  KitFisto: jedi('KitFisto', 'Char_KitFistoBody_Amb_SpeederIdle', 'Char_KitFistoBody_Amb_SpeederTalk'),   // made for him sitting on a speeder, feet up
  Luminara: jedi('Luminara', 'Char_LuminaraBody_Loc_Stand', 'Char_LuminaraBody_Amb_DialogTalk'),
  AaylaSecura: jedi('AaylaSecura', 'Char_AaylaSecuraBody_Loc_Stand', 'Char_AaylaSecuraBody_Amb_DialogTalk'),
  ShaakTi: jedi('ShaakTi', LADY + 'Loc_Stand', LADY + 'Amb_DialogTalk'),
  KiAdiMundi: jedi('KiAdiMundi', 'Char_KiAdiMundiBody_Loc_Stand', 'Char_KiAdiMundiBody_Amb_DialogTalk'),
  JocastaNu: jedi('JocastaNu', 'Char_JocastaNuBody_Loc_Stand', 'Char_JocastaNuBody_Amb_Dialogue_Holocron_01b'),
  Yularen: jedi('WullfYularen', BODY + 'Amb_GuardStand', 'Char_WullfYularenBody_Amb_DialogTalk_Loop1'),
  Clone: [['Char_CloneNPC'], { idle: BODY + 'Loc_Stand' }],
  CloneGuard: [['Char_CloneSeason4NPC'], { idle: BODY + 'Amb_GuardStand' }],
  // the generic bodies come without a head; these are the game's own heads, hair, horns and head tails.
  // A part is an .adr name or [name, texture, hair colour].
  CloneBare: [['Char_CloneNPCNoHelmet', 'Char_CloneHead', ['Cust_Clone_Hair_Flattop', null, [0.16, 0.12, 0.1, 1]]], { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Med' }],
  CloneDancer: [['Char_CloneNPCNoHelmet', 'Char_CloneHead', ['Cust_Clone_Hair_Caesar', null, [0.2, 0.15, 0.12, 1]]], { idle: BODY + 'Amb_Dance_Snappy' }],
  JediMan: [['Char_MaleJediNPC', ['Char_HumanMaleHead', 'Char_HumanMaleHead_HumanTan_CT.dds'], ['Cust_HumanMale_Hair_Jaybo', null, [0.35, 0.22, 0.13, 1]]], { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Long' }],
  JediManBlue: [['Char_MaleJediNPC', 'Char_ZabrakMaleHead', 'Cust_ZabrakMale_Horns_Spiky'], { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Loop2' }, 'Char_JediNPC_TwoToneVBlue_C.dds'],
  JediWoman: [['Char_FemaleJediNPC', 'Char_HumanFemaleHead', ['Cust_HumanFemale_Hair_Braid', null, [0.55, 0.36, 0.2, 1]]], { idle: LADY + 'Loc_Stand', talk: LADY + 'Amb_DialogTalk' }],
  JediWomanRed: [['Char_FemaleJediNPC', ['Char_TwilekFemaleHead', 'Char_TwilekFemaleHead_TwilekTeal_CT.dds'], 'Cust_TwilekFemale_Tails_BothSides'], { idle: LADY + 'Loc_Stand', talk: LADY + 'Amb_DialogTalk' }, 'Char_JediNPC_BorderRed_C.dds'],
  JediDancer: [['Char_FemaleJediNPC', ['Char_HumanFemaleHead', 'Char_HumanFemaleHead_HumanBrown_CT.dds'], ['Cust_HumanFemale_Hair_Short', null, [0.15, 0.1, 0.09, 1]]], { idle: LADY + 'Amb_Dance_Jig' }, 'Char_JediNPC_BorderPurple_C.dds'],
  // the crowd at the Club's stage: two of the game's dances each, which they change between
  ClubPurple: [['Char_CloneNPCNoHelmet', 'Char_CloneHead', ['Cust_Clone_Hair_Razorhawk', null, [0.16, 0.12, 0.1, 1]]], { idle: BODY + 'Emo_DanceRunningMan', talk: BODY + 'Emo_DanceBasic1' }, 'Char_CloneNPCNoHelmet_SquaresPurple_C.dds'],
  ClubBlue: [['Char_CloneNPCNoHelmet', 'Char_CloneHead', ['Cust_Clone_Hair_CornRows', null, [0.12, 0.09, 0.08, 1]]], { idle: BODY + 'Emo_DanceShuffle', talk: BODY + 'Emo_DanceBasic2' }, 'Char_CloneNPCNoHelmet_ThinStripesBlue_C.dds'],
  ClubOrange: [['Char_CloneNPCNoHelmet', 'Char_CloneHead', ['Cust_Clone_Hair_TopKnot', null, [0.2, 0.14, 0.1, 1]]], { idle: BODY + 'Emo_DanceSprinkler', talk: BODY + 'Amb_ShootingRange_Idle_Cheer' }, 'Char_CloneNPCNoHelmet_SquaresOrange_C.dds'],
  ClubHelmet: [['Char_CloneNPC'], { idle: BODY + 'Emo_DanceBasic3', talk: BODY + 'Emo_DanceGunganStyle' }],
  ClubCheer: [['Char_CloneNPCNoHelmet', 'Char_CloneHead', ['Cust_Clone_Hair_Curly', null, [0.15, 0.11, 0.09, 1]]], { idle: BODY + 'Amb_ShootingRange_Idle_Cheer', talk: BODY + 'Emo_DanceBad' }, 'Char_CloneNPCNoHelmet_ThinStripesGreen_C.dds'],
  ClubJedi: [['Char_MaleJediNPC', ['Char_HumanMaleHead', 'Char_HumanMaleHead_HumanLightBrown_CT.dds'], ['Cust_HumanMale_Hair_FauxHawk', null, [0.14, 0.1, 0.08, 1]]], { idle: BODY + 'Emo_DanceBasic2', talk: BODY + 'Amb_Dance_Thriller' }, 'Char_JediNPC_TwoToneVGreen_C.dds'],
  ClubTwilek: [['Char_FemaleJediNPC', ['Char_TwilekFemaleHead', 'Char_TwilekFemaleHead_TwilekPink_CT.dds'], ['Cust_TwilekFemale_Tails_Twist', 'Cust_TwilekFemale_Tails_Thin_TwilekPink_C.dds']], { idle: LADY + 'Emo_DanceBasic1', talk: LADY + 'Emo_DanceShuffle' }, 'Char_JediNPC_DesignPurple_C.dds'],
  ClubTogruta: [['Char_FemaleJediNPC', ['Char_TogrutaFemaleHead', 'Char_TogrutaFemaleHead_TogrutaRed_CT.dds'], 'Cust_TogrutaFemale_HeadTails_ForkTop'], { idle: LADY + 'Emo_DanceBasic3', talk: LADY + 'Emo_DanceRunningMan' }, 'Char_JediNPC_DesignGreen_C.dds'],
  ClubPantoran: [['Char_FemaleJediNPC', ['Char_PantoranFemaleHead', 'Char_PantoranFemaleHead_PantoranBlue_CT.dds'], ['Cust_PantoranFemale_Hair_PigTails', null, [0.5, 0.4, 0.62, 1]]], { idle: LADY + 'Amb_Dance_Snappy', talk: LADY + 'Emo_DanceBasic2' }, 'Char_JediNPC_BorderPurple_C.dds'],
  ClubR2: [['Char_AstroMechR2'], { idle: 'Char_AstroMechR2_Emo_Dance' }, 'Char_AstroMechR2_R2M5_CG.dds'],
  ClubProtocol: [['Char_ProtocolDroid3PO'], { idle: 'Char_ProtocolDroid_Amb_Stand_Dance' }, 'Char_ProtocolDroid3PO_TC14_CE.dds'],
  // The Training Room. Who does what there is known from the server project Oxide (see people.js); what each looks like is the game's own
  // recipe for that person (extracted/agr). The first thirteen clips are made in room space: played from the room's origin, everyone is on his net, block or pillar.
  CourseCloneA: ['Grp_HumanMale_cloneBasic', { idle: BODY + 'Amb_TrainingRoomObstacles_CloneA' }],
  CourseCloneB: ['Grp_Clone_Generic01_Aqua', { idle: BODY + 'Amb_TrainingRoomObstacles_CloneB' }],
  CourseJediA: ['Grp_TwilekMale_jediSimple05', { idle: BODY + 'Amb_TrainingRoomObstacles_JediA' }],
  CourseJediB: ['Grp_HumanMale_jediSimple02', { idle: BODY + 'Amb_TrainingRoomObstacles_JediB' }],
  WallCloneA: ['Grp_Clone_Generic01_Blue', { idle: BODY + 'Amb_TrainingRoomWall_CloneA' }],
  WallCloneB: ['Grp_Clone_Generic01_Orange', { idle: BODY + 'Amb_TrainingRoomWall_CloneB' }],
  WallCloneC: ['Grp_Clone_Generic01_Purple', { idle: BODY + 'Amb_TrainingRoomWall_CloneC' }],
  WallCloneD: ['Grp_Clone_Generic01_Red', { idle: BODY + 'Amb_TrainingRoomWall_CloneD' }],
  WallCloneE: ['Grp_HumanMale_cloneBasic', { idle: BODY + 'Amb_TrainingRoomWall_CloneE' }],
  WallJedi: ['Grp_HumanMale_jediSimple01', { idle: BODY + 'Amb_TrainingRoomWall_Jedi' }],
  PillarJedi: ['Grp_HumanMale_jediSimple02', { idle: BODY + 'Amb_TrainingRoomPillars_Jedi' }],
  PillarCloneA: ['Grp_Clone_Generic01_Aqua', { idle: BODY + 'Amb_TrainingRoomPillars_CloneA' }],
  PillarCloneB: ['Grp_Clone_Generic01_Green', { idle: BODY + 'Amb_TrainingRoomPillars_CloneB' }],
  AdiGallia: ['Grp_AdiGallia', { idle: 'Char_AdiGalliaBody_TrainingRoom_DialogueIdle', talk: 'Char_AdiGalliaBody_TrainingRoom_Dialogue_01', talk2: 'Char_AdiGalliaBody_TrainingRoom_Dialogue_04' }],
  ObiWanV2: ['Grp_ObiwanKenobi', { idle: 'Char_ObiwanKenobiBody_Amb_DialogIdle', talk: 'Char_ObiwanKenobiBody_Amb_DialogTalk_Loop1' }],
  CommanderStone: ['Grp_HumanMale_cloneStone_gun', { idle: BODY + 'Amb_ShootingRangeShoot', talk: BODY + 'Amb_ShootingRangeRexTalk' }],
  RangeClone: ['Grp_Clone_BasicNoHelmet_Blaster', { idle: BODY + 'Loc_BlasterRifle_Stand', shoot: BODY + 'Amb_ShootingRangeShoot' }],
  DrillSergeant: ['Grp_HumanMale_uniform02', { idle: BODY + 'Amb_GuardStand' }],
  PushUpClone: ['Grp_HumanMale_cloneBasic', { idle: BODY + 'Amb_PushUps' }],
  ConsoleClone: ['Grp_HumanMale_cloneBasic', { idle: BODY + 'Amb_StandAtConsole' }],
  ConsoleOfficerA: ['Grp_HumanMale_uniform01', { idle: BODY + 'Amb_WarRoomConsole1' }],
  ConsoleOfficerB: ['Grp_HumanMale_uniform02', { idle: BODY + 'Amb_WarRoomConsole1' }],
  CutterHuman: ['Grp_JediHumanWallCarving', { idle: BODY + 'Amb_WallCarveFrustrated' }],
  CutterTwilek: ['Grp_JediTwilekWallCarving', { idle: BODY + 'Amb_WallCarveGood' }],
  CutterTogruta: ['Grp_JediTogrutaWallCarving', { idle: BODY + 'Amb_WallCarvePoor' }],
  CutWallHuman: [['Char_WallCarved'], { idle: 'Char_WallCarved_Amb_WallCarveFrustrated' }],
  CutWallTwilek: [['Char_WallCarved'], { idle: 'Char_WallCarved_Amb_WallCarveGood' }],
  CutWallTogruta: [['Char_WallCarved'], { idle: 'Char_WallCarved_Amb_WallCarvePoor' }],
  HandstandJedi: ['Grp_HumanMale_jediSimple01', { idle: BODY + 'Amb_HandstandIdle', fall: BODY + 'Amb_HandstandFall' }],
  HandstandCrates: [['Char_ThreeSmallCrates'], { idle: 'Char_ThreeSmallCrates_Amb_HandstandIdle', fall: 'Char_ThreeSmallCrates_Amb_HandstandFall' }],
  TwirlRodian: ['Grp_RodianMale_jedi_saber01', { idle: BODY + 'Amb_TwirlLightSaberInFront' }],
  TwirlHuman: ['Grp_HumanMale_jedi_saber01', { idle: BODY + 'Amb_TwirlLightSaberJump' }],
  TwirlTogruta: ['Grp_TogrutaMale_jedi_saber01', { idle: BODY + 'Amb_TwirlLightSaberAround' }],
  LizardYellow: [['Char_KowakianMonkeyLizard'], { idle: 'Char_KowakianMonkeyLizard_Loc_Stand', look: 'Char_KowakianMonkeyLizard_Loc_FidgetLook', scratch: 'Char_KowakianMonkeyLizard_Loc_FidgetScratch' }, 'Char_KowakianMonkeyLizard_Yellow_C.dds'],
  RoomWoman: ['Grp_HumanFemale_Ambient12', { idle: LADY + 'Loc_Stand', talk: LADY + 'Amb_DialogTalk' }],
  RoomCloneA: ['Grp_Clone_Ambient10', { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Med' }],
  RoomCloneB: ['Grp_Clone_Generic03_Purple', { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Loop1' }],
  RoomCloneC: ['Grp_Clone_Ambient13', { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Loop2' }],
  RoomCloneD: ['Grp_Clone_Generic02_Purple', { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Med' }],
  RoomCloneE: ['Grp_Clone_Generic02_Aqua', { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Loop2' }],
  RoomTwilekMan: ['Grp_TwilekMale_AmbientJedi06', { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Loop1' }],
  RoomTwilekA: ['Grp_TwilekFemale_AmbientJedi07', { idle: LADY + 'Loc_Stand', talk: LADY + 'Amb_DialogTalk' }],
  RoomTwilekB: ['Grp_TwilekFemale_AmbientJedi09', { idle: LADY + 'Loc_Stand', talk: LADY + 'Amb_DialogTalk' }],
  RoomTogruta: ['Grp_TogrutaMale_AmbientJedi03', { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Long' }],
  // ---- the other rooms, the same way: who is there is from Oxide, the looks are the game's recipes ----
  Joker: ['Grp_HumanMale_cloneBasic04', { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Med' }],
  Spanner: ['Grp_HumanMale_cloneBasic02', { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Loop2' }],
  // The clones of the Republic Outposts (web/src/people.js). No recipe of the game names them: they wear the outfits sold under their names, as they do in the films of Umbara.
  CaptainRex: [outfit('Body_CloneRexV2Armor CloneRexV2', 'Hands_CloneSeason4AsymGloves CloneRexV2', 'Feet_CloneSeason4AsymBoots CloneRexV2', 'Head_CloneRexV2Helm CloneRexV2'), { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Med' }],
  Fives: [outfit('Body_CloneFivesSeason4Suit Fives', 'Hands_CloneFivesSeason4Gloves Fives', 'Feet_CloneFivesSeason4Boots Fives', 'Head_CloneFivesSeason4Helm Fives'), { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Med' }],
  Kix: [outfit('Body_CloneKixArmor CloneKix', 'Hands_CloneSeason4Gloves CloneKix', 'Feet_CloneSeason4Boots CloneBasic', 'Head_CloneSeason4Helm CloneKix'), { idle: BODY + 'Amb_GuardStand', talk: BODY + 'Amb_DialogTalk_Med' }],
  CommanderWolffe: [['Char_CommanderWolffe'], { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_Med' }],
  OutpostGuard: [['Char_CloneArcTrooperNPC'], { idle: BODY + 'Loc_BlasterRifle_Stand' }],
  WolfpackGuard: [['Char_CloneDC15aNPC_Wolfpack'], { idle: BODY + 'Loc_BlasterRifle_Stand' }],
  ConsoleCloneA: [['Char_CloneNPCNoHelmet', 'Char_CloneHead', ['Cust_Clone_Hair_TopKnot', null, [0.2, 0.14, 0.1, 1]]], { idle: BODY + 'Amb_StandAtConsole' }],
  ConsoleCloneB: [['Char_CloneNPCNoHelmet', 'Char_CloneHead', ['Cust_Clone_Hair_Caesar', null, [0.2, 0.14, 0.1, 1]]], { idle: BODY + 'Loc_Stand' }],
  ConsoleClone: [['Char_CloneNPC'], { idle: BODY + 'Loc_Stand' }],
  ATRT: [['Mount_ATRT'], { idle: 'Mount_ATRT_Loc_StandStill' }, 'Mount_ATRT_CG.dds'],
  CaptainBreaker: ['Grp_CaptainBreaker_MaskOpened', { idle: BODY + 'Loc_Stand', talk: 'Char_CaptainBreakerBody_Amb_DialogTalk_Loop1' }],
  MissileRackClone: ['Grp_CloneMissileRack', { idle: BODY + 'Amb_MissileRackIdle', trick: BODY + 'Amb_MissileRackCatch' }],
  MissileRack: [['Char_MissileRack'], { idle: 'Char_MissileRack_Amb_MissileRackIdle', trick: 'Char_MissileRack_Amb_MissileRackCatch' }],
  Barrel: [['Infested_Barrel_01'], { idle: 'Infested_Barrel_01_stand', trick: 'Infested_Barrel_01_popup' }],
  Cannisters: [['Char_ThreeCannisters'], { idle: 'Char_ThreeCannisters_Idle', trick: 'Char_ThreeCannisters_Swappy' }],
  ThreeCrates: [['Char_ThreeSmallCrates'], { idle: 'Char_ThreeSmallCrates_Idle', trick: 'Char_ThreeSmallCrates_Twirl' }],
  OneCrate: [['Char_SingleCrate'], { idle: 'Char_SingleCrate_Idle', trick: 'Char_SingleCrate_Rattle' }],
  ArmWrestleA: ['Grp_Clone_Generic02_Aqua', { idle: BODY + 'Amb_LoungeArmWrestleIdle_CloneA', trick: BODY + 'Amb_LoungeArmWrestle_CloneA' }],
  ArmWrestleB: ['Grp_Clone_Generic03_Aqua', { idle: BODY + 'Amb_LoungeArmWrestleIdle_CloneB', trick: BODY + 'Amb_LoungeArmWrestle_CloneB' }],
  ArchiveReader: ['Grp_HumanFemale_jediSimple01', { idle: LADY + 'Amb_ArchivesConsoleIdle', trick: LADY + 'Amb_ArchivesConsoleFix' }],
  ArchiveSleeper: ['Grp_HumanMale_ArchiveJedi', { idle: BODY + 'Amb_ArchivesConsoleSleep', trick: BODY + 'Amb_ArchivesConsoleWake' }],
  LepDroid: ['Grp_LEPServantDroidWithProjector', { idle: 'Char_LEPServantDroid_Loc_Stand' }],
  DroidPile: [['Char_DroidPile'], { idle: 'Char_DroidPile_Amb_RobotsIdle', trick: 'Char_DroidPile_Amb_Robots' }],
  DroidTorso: [['Char_ProtocolDroid3PODamagedTorso'], { idle: 'Char_ProtocolDroid3PODamagedTorso_Idle', trick: 'Char_ProtocolDroid3PODamagedTorso_WakeUp' }],
  BenchDroid: [['Char_BattleDroid_NoGun'], { idle: 'Char_BattleDroid_Amb_WorktableIdle', trick: 'Char_BattleDroid_Amb_Worktable' }],
  RunningGonk: [['Char_PowerDroid'], { idle: 'Char_PowerDroid_Loc_Run' }],
  LizardGreen: [['Char_KowakianMonkeyLizard'], { idle: 'Char_KowakianMonkeyLizard_Jedi_Stand_Character', trick: 'Char_KowakianMonkeyLizard_Jedi_Flourish1_Character' }, 'Char_KowakianMonkeyLizard_Green_C.dds'],
  LizardBlue: [['Char_KowakianMonkeyLizard'], { idle: 'Char_KowakianMonkeyLizard_Loc_Stand', look: 'Char_KowakianMonkeyLizard_Loc_FidgetLook', scratch: 'Char_KowakianMonkeyLizard_Loc_FidgetScratch' }, 'Char_KowakianMonkeyLizard_Blue_C.dds'],
  R2KT: [['Char_AstroMechR2'], { idle: 'Char_AstroMechR2_Loc_StandThreeLegs' }, 'Char_AstroMechR2_R2KT_CG.dds'],
  R3S6: [['Char_AstroMechR2'], { idle: 'Char_AstroMechR2_Loc_StandThreeLegs' }, 'Char_AstroMechR2_R3S6_CG.dds'],
  R4J1: ['3D_R4J1', { idle: null }],
  TC3: [['Char_ProtocolDroid3PO'], { idle: 'Char_ProtocolDroid_Loc_Stand' }, 'Char_ProtocolDroid3PO_TC3_CE.dds'],
  ImbueTwilek: ['Grp_TwilekMale_jediSimple05', { idle: BODY + 'Amb_ImbueCrystal', talk: BODY + 'Amb_ImbueCrystal_Disrupt' }],
  ImbueTogruta: ['Grp_TogrutaMale_jediRobe01', { idle: BODY + 'Amb_ImbueCrystal' }],
  ImbueRodian: ['Grp_RodianMale_jediSimple01', { idle: BODY + 'Amb_ImbueCrystal' }],
  MeditatingA: ['Grp_HumanMale_AmbientJedi_Meditate01', { idle: BODY + 'Amb_FloatingMeditation' }],
  MeditatingB: ['Grp_HumanMale_AmbientJedi_Meditate02', { idle: BODY + 'Amb_FloatingMeditation' }],
  KiAdiMundiV: ['Grp_KiAdiMundi', { idle: 'Char_KiAdiMundiBody_Loc_Stand', talk: 'Char_KiAdiMundiBody_Amb_DialogTalk' }],
  YodaCane: ['Grp_YodaWithCane', { idle: 'Char_Yoda_Loc_Stand', talk: 'Char_Yoda_Loc_Dialogue_Welcome' }],
  JarJar: [['Char_JarJar'], { idle: 'Char_JarJar_Loc_Stand', trick: 'Char_JarJar_Emo_DanceGunganStyle' }],
  ClubTable: [['Char_ClubTableWithChairs'], { idle: 'Char_ClubTableWithChairs_Amb_ClubTableIdle', trick: 'Char_ClubTableWithChairs_Amb_ClubTableForceLift' }],
  ClubTableJediA: ['Grp_HumanMale_jediRobe01', { idle: BODY + 'Amb_ClubTableIdle_HumanA', trick: BODY + 'Amb_ClubTableForceLift_HumanA' }],
  ClubTableJediB: ['Grp_HumanMale_jediRobe02', { idle: BODY + 'Amb_ClubTableIdle_HumanB', trick: BODY + 'Amb_ClubTableForceLift_HumanB' }],
  CardPlayTable: [['Char_ClubTableWithChairs'], { idle: 'Char_ClubTableWithChairs_Amb_LoungeCardPlaying' }],
  CardPlayA: ['Grp_CloneCardPlayer', { idle: BODY + 'Amb_LoungeCardPlaying_HumanA' }],
  CardPlayB: ['Grp_CloneCardPlayer', { idle: BODY + 'Amb_LoungeCardPlaying_HumanB' }],
  ThrillerDancer: ['Grp_HumanMale_ThrillerDance', { idle: BODY + 'Amb_Dance_Thriller' }],
  HoloA: [['Hologram_Tower_ArcTrooper_Rank5'], { idle: 'Hologram_Tower_ArcTrooper_Rank5' }],
  HoloB: [['Hologram_Med_BattleDroid_Walk'], { idle: 'Hologram_BattleDroid_Walk' }],
  HoloC: [['Hologram_Med_SuperBattleDroid_Stand'], { idle: 'Hologram_SuperBattleDroid_Walk' }],
  HoloD: [['Hologram_Droideka_Walk'], { idle: 'Hologram_Droideka_Walk' }],
  // the Officers Club's guests: they stand and talk; those marked dance are at the stage
  ...Object.fromEntries(Object.entries({
    Clone_Generic01_Aqua: 1, Clone_Ambient07: 1, HumanMale_cloneBasic: 1, Clone_Generic01_Green: 1, Clone_Generic02_Aqua: 1, PantoranFemale_AmbientJedi05: 0, Clone_Generic01_Orange: 1, ZabrakMale_Ambient01: 1, ZabrakMale_Ambient02: 1,
    HumanFemale_Ambient09: 0, Clone_Ambient01: 1, TrandoshanFemale_Ambient03: 0, Clone_Generic01_Red: 1, TogrutaFemale_jediSimple04: 0, Clone_Generic02_Purple: 1, Clone_Ambient15: 1, HumanFemale_officer01: 0, PantoranMale_Ambient2: 1,
    TogrutaMale_obiwanTunic: 1, TogrutaMale_jediRobe01: 1, TwilekMale_AmbientJedi02: 1, TogrutaFemale_Ambient02: 0, TwilekMale_AmbientJedi05: 1, TogrutaFemale_Ambient04: 0, TrandoshanMale_Ambient05: 1, Clone_Ambient06: 1,
  }).map(([r, man], i) => ['Guest_' + r, ['Grp_' + r, man ? { idle: BODY + 'Loc_Stand', talk: BODY + 'Amb_DialogTalk_' + ['Med', 'Loop1', 'Loop2', 'Long'][i % 4], dance: BODY + 'Emo_Dance' + ['Basic1', 'Basic2', 'Basic3', 'Shuffle', 'RunningMan', 'Sprinkler'][i % 6] }
    : { idle: LADY + 'Loc_Stand', talk: LADY + 'Amb_DialogTalk', dance: LADY + 'Emo_Dance' + ['Basic1', 'Basic2', 'Basic3', 'Shuffle', 'RunningMan'][i % 5] }]])),
  // ---- the visitors of the rooms (web/src/visitors.js) ---- looks and animations are the game's; that these people are here is our choice.
  // Two little scenes the game has animations for, each made around one spot: juggling with the Force and a dropped helmet.
  HallJuggleJedi: ['Grp_TogrutaMale_AmbientJedi01', { idle: BODY + 'Amb_ForceJugglingIdle_Jedi', trick: BODY + 'Amb_ForceJuggling_Jedi' }],
  HallJuggleA: ['Grp_HumanMale_jediSimple02', { idle: BODY + 'Amb_ForceJugglingIdle_PadawanA', trick: BODY + 'Amb_ForceJuggling_PadawanA' }],
  HallJuggleB: ['Grp_TwilekMale_jediSimple05', { idle: BODY + 'Amb_ForceJugglingIdle_PadawanB', trick: BODY + 'Amb_ForceJuggling_PadawanB' }],
  HallJuggleItems: [['Char_MiscItemSet'], { idle: 'Char_MiscItemSet_Amb_ForceJugglingIdle', trick: 'Char_MiscItemSet_Amb_ForceJuggling' }],
  HallHelmetA: ['Grp_Clone_LHand_Helmet', { idle: BODY + 'Amb_TalkingWithHelmetIdle_CloneA', trick: BODY + 'Amb_TalkingWithHelmetDrop_CloneA' }],
  HallHelmetB: ['Grp_Clone_Generic01_Blue', { idle: BODY + 'Amb_TalkingWithHelmetIdle_CloneB', trick: BODY + 'Amb_TalkingWithHelmetDrop_CloneB' }],
  HallDataPad: ['Grp_CloneS4_DataPad', { idle: BODY + 'Amb_DataPadIdle' }],
  HallMeditateA: ['Grp_ZabrakFemale_AmbientJedi04', { idle: LADY + 'Loc_ForceMeditate' }],
  HallMeditateB: ['Grp_HumanMale_AmbientJedi06', { idle: BODY + 'Loc_ForceMeditate' }],
  // those who stand and talk, and those who walk about
  ...Object.fromEntries(['HumanMale_AmbientJedi02', 'HumanFemale_AmbientJedi03', 'TwilekFemale_AmbientJedi05', 'ZabrakMale_AmbientJedi02', 'PantoranFemale_AmbientJedi02', 'TogrutaMale_AmbientJedi05', 'RodianMale_jediSimple02',
    'ZabrakFemale_AmbientJedi01', 'Clone_Ambient09', 'CloneS4_Ambient02', 'CloneS4_Ambient01', 'Clone_uniform02', 'HumanFemale_uniform01', 'TwilekMale_AmbientJedi03',
    'PantoranFemale_AmbientJedi04', 'HumanMale_AmbientJedi04', 'TwilekFemale_AmbientJedi11', 'PantoranMale_AmbientJedi03', 'CloneS4_Ambient04', 'Clone_Ambient03', 'Clone_Ambient04',
    'Clone_Ambient05', 'Clone_Generic01_Green', 'Clone_Generic01_Purple', 'Clone_Generic01_Red', 'Clone_Generic02_Blue', 'Clone_Generic02_Green', 'Clone_Generic02_Orange',
    'Clone_Generic02_Red', 'Clone_Generic03_Blue', 'Clone_Generic03_Green', 'Clone_Generic03_Orange', 'Clone_uniform01', 'Clone_uniform03', 'HumanFemale_Ambient01',
    'HumanFemale_AmbientJedi02', 'HumanFemale_AmbientJedi04', 'HumanFemale_AmbientJedi05', 'HumanMale_AmbientJedi03', 'HumanMale_AmbientJedi07', 'HumanMale_uniform02', 'HumanMale_uniform04',
    'HumanMale_uniform05', 'PantoranFemale_AmbientJedi01', 'PantoranFemale_AmbientJedi06', 'PantoranFemale_uniform01', 'PantoranMale_AmbientJedi01', 'PantoranMale_AmbientJedi04', 'PantoranMale_AmbientJedi05',
    'PantoranMale_uniform01', 'TogrutaFemale_uniform01', 'TogrutaMale_AmbientJedi06', 'TwilekFemale_AmbientJedi03', 'TwilekFemale_AmbientJedi12', 'TwilekMale_AmbientJedi01',
    'TwilekMale_uniform01', 'TwilekMale_uniform02', 'ZabrakFemale_AmbientJedi02', 'ZabrakFemale_AmbientJedi03', 'ZabrakFemale_AmbientJedi05', 'ZabrakMale_AmbientJedi03', 'ZabrakMale_AmbientJedi04',
    'ZabrakMale_AmbientJedi05', 'ZabrakMale_uniform01',
    'CloneS4_Ambient05', 'Clone_Ambient08', 'Clone_Ambient11', 'Clone_Ambient14', 'Clone_uniform04', 'HumanFemale_AmbientJedi06', 'HumanMale_uniform03', 'HumanMale_uniform06', 'PantoranFemale_AmbientJedi03', 'PantoranMale_AmbientJedi02', 'PantoranMale_uniform02', 'TogrutaMale_AmbientJedi04', 'TwilekMale_AmbientJedi04', 'ZabrakMale_AmbientJedi01', 'Clone_Generic01_Blue']
    .map((r, i) => { const b = /Female/.test(r) ? LADY : BODY; return ['HallTalk_' + r, ['Grp_' + r, { idle: b + 'Loc_Stand', talk: b + 'Amb_DialogTalk' + (b === LADY ? '' : '_' + ['Med', 'Loop1', 'Loop2', 'Long'][i % 4]), laugh: b + 'Emo_Laugh', nod: b + 'Emo_NodYes', wave: b + 'Emo_Wave' }]]; })),
  ...Object.fromEntries(['HumanFemale_AmbientJedi01', 'HumanMale_AmbientJedi01', 'TwilekFemale_AmbientJedi01', 'TwilekMale_jediRobe04', 'ZabrakFemale_AmbientJedi06', 'CloneS4_Ambient03', 'Clone_Ambient12', 'HumanMale_uniform01']
    .map((r) => { const b = /Female/.test(r) ? LADY : BODY; return ['HallWalk_' + r, ['Grp_' + r, { idle: b + 'Loc_Stand', walk: b + 'Loc_Walk', talk: b + 'Amb_DialogTalk' + (b === LADY ? '' : '_Med'), nod: b + 'Emo_NodYes', wave: b + 'Emo_Wave' }]]; })),
  HallWalkR2: [['Char_AstroMechR2'], { idle: 'Char_AstroMechR2_Loc_StandThreeLegs', walk: 'Char_AstroMechR2_Loc_Run' }, 'Char_AstroMechR2_R2M5_CG.dds'],
  HallWalkPit: [['Char_PitDroid'], { idle: 'Char_PitDroid_Loc_Stand', walk: 'Char_PitDroid_Loc_Walk' }, 'Char_PitDroid_Bronze_C.dds'],
  HallMechanic: ['Grp_Clone_FleetMechanic_Datapad', { idle: BODY + 'Amb_DataPadIdle' }],
  HallReader: ['Grp_ZabrakMale_Bodysuit_Datapad', { idle: BODY + 'Amb_DataPadIdle' }],
  HallBallJedi: ['Grp_HumanMale_AmbientJedi05', { idle: BODY + 'Loc_ForceJuggle' }],
  HallBalls: [['Char_ThreeBallsJuggling'], { idle: 'Char_ThreeBallsJuggling_Loc_ForceJuggle' }],
  HallWaiter: [['Char_ProtocolDroid3PO', 'Cust_ProtocolDroid3PO_DrinkTray'], { idle: 'Char_ProtocolDroid_Loc_DrinkTray_Stand' }, 'Char_ProtocolDroid3PO_TC14_CE.dds'],
  HallWalkMouse: [['Char_MouseDroid'], { idle: 'Char_MouseDroid_Loc_Stand', walk: 'Char_MouseDroid_Loc_Walk' }],
  HallWalkGonk: [['Char_PowerDroid'], { idle: 'Char_PowerDroid_Loc_Stand', walk: 'Char_PowerDroid_Loc_Walk' }],
  R2D2: [['Char_AstroMechR2'], { idle: 'Char_AstroMechR2_Loc_StandTwoLegs' }, 'Char_AstroMechR2_R2D2_CG.dds'],
  R2Red: [['Char_AstroMechR2'], { idle: 'Char_AstroMechR2_Loc_StandThreeLegs' }, 'Char_AstroMechR2_R2M5_CG.dds'],
  C3PO: [['Char_ProtocolDroid3PO'], { idle: 'Char_ProtocolDroid_Loc_Stand' }, 'Char_ProtocolDroid3PO_C3PO_CE.dds'],
  ProtocolSilver: [['Char_ProtocolDroid3PO'], { idle: 'Char_ProtocolDroid_Loc_Stand3' }, 'Char_ProtocolDroid3PO_TC14_CE.dds'],
  ShopDroid: [['Char_ShopKeeperDroid'], { idle: 'Char_ProtocolDroid_Loc_Stand', talk: 'Char_ProtocolDroid_Loc_Stand2' }, 'Char_ShopKeeperDroid_Blue_CE.dds'],
  ShopDroidGold: [['Char_ShopKeeperDroid'], { idle: 'Char_ProtocolDroid_Loc_Stand2' }, 'Char_ShopKeeperDroid_Gold_CE.dds'],
  ShopDroidRed: [['Char_ShopKeeperDroid'], { idle: 'Char_ProtocolDroid_Loc_Stand' }, 'Char_ShopKeeperDroid_Red_CE.dds'],
  ShopDroidSilver: [['Char_ShopKeeperDroid'], { idle: 'Char_ProtocolDroid_Loc_Stand', talk: 'Char_ProtocolDroid_Loc_Stand2' }, 'Char_ShopKeeperDroid_Silver_CE.dds'],
  ShopDroidBlack: [['Char_ShopKeeperDroid'], { idle: 'Char_ProtocolDroid_Loc_Stand3', talk: 'Char_ProtocolDroid_Loc_Stand2' }, 'Char_ShopKeeperDroid_Black_CE.dds'],
  ShopDroidEP216: [['Char_ShopKeeperDroid'], { idle: 'Char_ProtocolDroid_Loc_Stand', talk: 'Char_ProtocolDroid_Loc_Stand2' }, 'Char_ShopKeeperDroid_EP216_CE.dds'],
  PitDroid: [['Char_PitDroid'], { idle: 'Char_PitDroid_Loc_Stand' }, 'Char_PitDroid_Bronze_C.dds'],
  PowerDroid: [['Char_PowerDroid'], { idle: 'Char_PowerDroid_Loc_Stand' }],
  MouseDroid: [['Char_MouseDroid'], { idle: 'Char_MouseDroid_Loc_Stand' }],
  TrainingDroid: [['Char_SithTrainingDroid'], { idle: null }],
  MaxRebo: [['Char_MaxRebo'], { idle: 'Char_MaxRebo_Amb_KeyboardGrooving' }],
  Bith: [['Char_Bith'], { idle: 'Char_Bith_Amb_BandJam' }],
  Fan: [['JediTemple_Lounge_Fan'], { idle: 'JediTemple_Lounge_Fan_Spin' }],
  Buckets: [['JediTemple_Workshop_Buckets'], { idle: 'JediTemple_Workshop_Buckets_Idle' }],
  MagnetConsole: [['JediTemple_Workshop_MagnetConsole'], { idle: 'JediTemple_Workshop_MagnetConsole_Loc_Stand' }],
};

// The game's recipe for a person (.agr): which pieces, and for each the names of its looks. Eye and hair colours are numbers from Tints.xml.
// Pieces for the hand are left to people.js.
const TINTS = new Map([...readFileSync(join(EX, 'xml/Tints.xml'), 'utf8').matchAll(/TintVal id="(\d+)"[^>]* r="([\d.]+)" g="([\d.]+)" b="([\d.]+)"/g)].map((m) => [m[1], m.slice(2).map(Number)]));
// What clothes cover is not drawn (the lists are the game's, see looks.js): otherwise skin shows through them. Sleeves and trousers come in three lengths, the longest one left is worn.
const LENGTHS = [[12, 13, 20], [14, 15, 21]];
// A piece of a sleeve or leg can belong to two lengths: it goes only when both do.
const LONG = LENGTHS.flat().reduce((n, b) => n | 1 << b, 0), gone = (region, hide) => (region & hide & ~LONG) || ((region & LONG) && !(region & LONG & ~hide));
function covered(list) {
  let hide = list.reduce((n, p) => n | (p[4] ?? 0), 0);
  for (const l of LENGTHS) { const on = l.find((b) => !(hide >>> b & 1)); for (const b of l) if (b !== on) hide |= 1 << b; }
  return hide;
}
function recipe(agr) {
  const t = readFileSync(join(EX, 'agr', agr + '.agr'), 'latin1'), tint = Object.fromEntries([...t.matchAll(/TagName="(\w+)" TintId="(\d+)"/g)].map((m) => [m[1], TINTS.get(m[2])]));
  const list = [];
  for (const m of t.matchAll(/<Actor ([^>]*?)(\/>|>([\s\S]*?)<\/Actor>)/g)) {
    const part = /name="([^"]+)\.adr"/.exec(m[1])[1], labels = [...(m[3] ?? '').matchAll(/TextureAlias name="([^"]*)"/g)].map((x) => x[1]).filter(Boolean);
    if (/^Wield_(?!YodaCane|OneHandGadget_DataPad_LEFT)|^Char_WallCarved|^Char_MissileRack/.test(part)) continue;
    const def = readAdr(join(EX, 'adr', real(ADR, part + '.adr'))), swaps = def.swaps[0] ?? [], look = swaps.find((s) => s.slot === 'texture' && labels.includes(s.label)) ?? swaps.find((s) => s.slot === 'texture'), pick = (slot) => swaps.find((s) => s.slot === slot && labels.includes(s.label))?.name;
    // numbers beyond the table (78 on two people) get the plain brown
    const hair = /^Cust_/.test(part) && !/Twilek/.test(part) ? [...(tint.HairTint ?? (/Togruta/.test(part) ? TINTS.get('32') : TINTS.get('12'))), 1] : null, mark = pick('ao');
    list.push([part, pick('texture'), hair, /Head$/.test(part) && { ...(tint.EyeTint && { eyes: tint.EyeTint }), ...(mark && /_CA\.dds$/i.test(mark) && { overlay: real(DDS, mark) ?? mark }) }, look?.hides ?? def.hides]);
  }
  return list.sort((a, b) => /^Char_\w*(Body|NPC)\w*$/.test(b[0]) - /^Char_\w*(Body|NPC)\w*$/.test(a[0]));   // the body first: the others go on its bones
}

export function build(name, [list, clips, look], dir = OUT) {
  let hide = 0; if (typeof list === 'string') { list = recipe(list); hide = covered(list); } else if (list.some((p) => p[4])) hide = covered(list);
  const extra = list.map((p) => (Array.isArray(p) ? p : [p])), parts = extra.map((p) => p[0]);
  const defs = parts.map((p) => readAdr(join(EX, 'adr', real(ADR, p + '.adr') ?? p + '.adr')));
  const models = defs.map((d, i) => {
    let f = d.model; while (f && !real(DME, f) && f.length > 8) f = f.slice(1);
    if (!f || !real(DME, f)) f = parts[i] + (real(DME, parts[i] + '_LOD0.dme') ? '_LOD0.dme' : '_LOD.dme');
    const m = parseDme(readFileSync(join(EX, 'dme', real(DME, f)))); dress(m, d, null);
    if (look && !i) for (const mesh of m.meshes) if (mesh.texture && /_(C|CT|CG|CE)\.dds$|^Tower_Base_/i.test(mesh.texture)) mesh.texture = look;
    for (const mesh of m.meshes) if (hide && mesh.region) { const kept = []; for (let k = 0; k < mesh.indices.length; k += 3) if (!gone(mesh.region[mesh.indices[k]], hide)) kept.push(...mesh.indices.slice(k, k + 3)); mesh.indices = new Uint32Array(kept); }
    for (const mesh of m.meshes) { if (extra[i][1]) mesh.texture = extra[i][1]; if (extra[i][2]) (mesh.material.set ??= {}).tint = extra[i][2]; if (extra[i][3]) { mesh.face = extra[i][3]; delete mesh.material.ao; } }
    return m;
  });
  if (!clips.idle) clips.idle = defs[0].clips.find((c) => /_Stand\.gr2$/i.test(c)).replace(/\.gr2$/i, '');
  const file = (c) => join(EX, 'gr2', real(GR2, c + '.gr2') ?? c + '.gr2');
  const bones = loadGR2(file(clips.idle)).root.Skeletons[0].Bones, names = bones.map((b) => b.Name = b.Name.replace(/^.*\|/, ''));   // one clip has the model's name in front of its bones
  const bind = new Map(models.flatMap((m, i) => (i ? [] : m.bones.map((b) => [b.namehash, b.invBind]))));
  const glb = new Glb();
  const node = bones.map((b) => glb.node({ name: b.Name, translation: b.Transform.position.map(Number), rotation: b.Transform.orientation.map(Number),
    scale: [0, 4, 8].map((k) => +b.Transform.scaleShear[k]) }));
  bones.forEach((b, i) => { if (b.ParentIndex >= 0) (glb.json.nodes[node[b.ParentIndex]].children ||= []).push(node[i]); });
  const ibm = bones.flatMap((b) => [...(bind.get(oaat(b.Name)) ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])]);
  const roots = node.filter((_, i) => bones[i].ParentIndex < 0);
  const skin = glb.skin({ joints: node, inverseBindMatrices: glb.accessor(ibm, 'MAT4', CT.FLOAT), skeleton: roots[0] });
  const meshes = models.map((m, i) => {
    // a separate head has its own "root" at the body's upper spine, and face bones the body lacks
    if (i && m.bones.length && !/^Wear_\w+_(Body|Hands|Feet)_/.test(parts[i])) {
      for (const b of m.bones) if (b.namehash === oaat('root')) b.namehash = oaat('spineUpper');
      // some parts were modelled around their own origin: move their head bone onto the body's
      const own = m.bones.find((b) => b.namehash === oaat('head'))?.invBind, to = bind.get(oaat('head'));
      if (!own) console.warn('  no head bone in', parts[i]);
      else for (const mesh of m.meshes) for (let v = 0; v < mesh.positions.length; v++) mesh.positions[v] += own[12 + v % 3] - to[12 + v % 3];
    }
    if (i && !m.bones.length) {                         // a cane, a hand of cards: stiff, and made around the hand that holds it
      const hand = /Card|HelmetProp|_LEFT$/.test(parts[i]) ? 'L_wield' : /HoloProjector/.test(parts[i]) ? 'ears' : 'R_wield', b = bind.get(oaat(hand)), j = names.indexOf(hand);
      for (const mesh of m.meshes) {
        const turned = (a, off) => { for (let v = 0; v < a.length; v += 3) { const q = [0, 1, 2].map((k) => a[v + k] - (off ? b[12 + k] : 0)); for (let k = 0; k < 3; k++) a[v + k] = b[k * 4] * q[0] + b[k * 4 + 1] * q[1] + b[k * 4 + 2] * q[2]; } };
        turned(mesh.positions, true); if (mesh.normals) turned(mesh.normals, false);
        mesh.skinIndex = null; mesh.joints = new Uint16Array(mesh.vc * 4); mesh.skinWeight = new Float32Array(mesh.vc * 4);
        for (let v = 0; v < mesh.vc; v++) { mesh.joints[v * 4] = j; mesh.skinWeight[v * 4] = 1; }
      }
    }
    const rep = remapSkinToSkeleton(m, names, Math.max(0, i ? names.indexOf('head') : names.findIndex((n) => /^head$/i.test(n))));
    const primitives = m.meshes.filter((x) => x.indices.length).map((mesh) => {
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      mesh.positions.forEach((v, k) => { mn[k % 3] = Math.min(mn[k % 3], v); mx[k % 3] = Math.max(mx[k % 3], v); });
      const attributes = { POSITION: glb.accessor(mesh.positions, 'VEC3', CT.FLOAT, { min: mn, max: mx }, 34962) };
      if (mesh.normals) attributes.NORMAL = glb.accessor(mesh.normals, 'VEC3', CT.FLOAT, {}, 34962);
      if (mesh.uvs) attributes.TEXCOORD_0 = glb.accessor(mesh.uvs, 'VEC2', CT.FLOAT, {}, 34962);
      if (mesh.uv1) attributes.TEXCOORD_1 = glb.accessor(mesh.uv1, 'VEC2', CT.FLOAT, {}, 34962);
      if (mesh.joints) { attributes.JOINTS_0 = glb.accessor(mesh.joints, 'VEC4', CT.USHORT, {}, 34962); attributes.WEIGHTS_0 = glb.accessor(mesh.skinWeight, 'VEC4', CT.FLOAT, {}, 34962); }
      const dds = mesh.texture && (real(DDS, mesh.texture) ?? mesh.texture), { def, set = {}, ao, glow } = mesh.material ?? {};
      const keep = Object.fromEntries(Object.entries(set).filter(([k, v]) => (k === 'tint' ? v.some((x) => x !== 1) : v)));
      return { attributes, indices: glb.accessor(mesh.indices, 'SCALAR', CT.UINT, {}, 34963), material: glb.material({ doubleSided: true,
        pbrMetallicRoughness: { metallicFactor: 0 }, extras: { dds, def, ...(mesh.face && Object.keys(mesh.face).length && { face: mesh.face }), ...(Object.keys(keep).length && { set: keep }),
          ...(ao && mesh.uv1 && { ao: real(DDS, ao) ?? ao }), ...(glow && { glow: real(DDS, glow) ?? glow }) } }) };
    });
    return { rep, node: glb.node({ name: parts[i], mesh: glb.mesh({ primitives }), skin }) };
  });
  glb.json.scenes[0].nodes = [...roots, ...meshes.map((m) => m.node)];
  const log = console.log; console.log = () => {};
  const meta = buildClips(glb, Object.fromEntries(Object.entries(clips).map(([k, c]) => [k, { gr2: (real(GR2, c + '.gr2') ?? c).replace(/\.gr2$/i, ''), loop: !/^(open|shut|attack|death\d?|recoil\d?|entrance)$/.test(k) }])), join(EX, 'gr2'), names, node);
  console.log = log;
  const out = glb.build(); writeFileSync(join(dir, name + ".glb"), out);
  const box = models[0].bbox.map((v) => +v.toFixed(2));
  console.log(`${name}: ${out.length >> 10} KB, bones ${meshes.map((m) => m.rep.matched + '/' + m.rep.total).join(' ')}, clips ${meta.map((m) => m.name + ' ' + m.duration.toFixed(1) + 's').join(', ')}, box ${box}, ` +
    [...new Set(models.flatMap((m) => m.meshes.map((x) => x.texture)))].join(' '));
}
const only = process.argv.slice(2);
if (process.argv[1] === import.meta.filename) for (const [name, def] of Object.entries(ACTORS)) if (!only.length || only.includes(name)) try { build(name, def); } catch (e) { console.warn('FAILED', name, e.message); }
