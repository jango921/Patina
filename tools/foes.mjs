// The enemies of the ground battles: models and clips, as their .adr files list them. Which gun each one holds is not in the files: it is the one made for its kind (ours).
// death1, death2 ...: one of them is taken.
const BD = 'Char_BattleDroid_', SBD = 'Char_SuperBattleDroid_', UMB = 'Char_Umbaran_', DW = 'Char_DeathWatchBody_Male_Com_', MAN = 'Char_HumanMaleBody_', COM = 'Char_CommandoDroid_';
const umbaran = { idle: UMB + 'Com_Stand', walk: UMB + 'Loc_Walk', run: UMB + 'Loc_Run', attack: UMB + 'Com_ShootCycle', recoil: UMB + 'Com_Recoil', death1: UMB + 'Com_DeathBackA', death2: UMB + 'Com_DeathBackB', death3: UMB + 'Com_DeathForwardA' };
const droid = { idle: BD + 'Com_Stand', walk: BD + 'Loc_Walk', run: BD + 'Loc_Run', attack: BD + 'Com_ShootCycle', recoil: BD + 'Com_RecoilBackward1', death1: BD + 'Com_DeathBackward1', death2: BD + 'Com_DeathForward1', death3: BD + 'Com_DeathLeft1', death4: BD + 'Com_DeathRight1' };
const watch = { idle: MAN + 'Loc_BlasterRifle_Stand', walk: MAN + 'Loc_Walk', run: MAN + 'Loc_BlasterRifle_Run', attack: DW + 'BlasterAttack', recoil: DW + 'Range_Recoil1', death1: DW + 'Range_Death1', death2: DW + 'Range_Death2', death3: DW + 'Range_Death3' };
const pirate = (way) => ({ idle: MAN + `Com_${way}_Stand`, walk: MAN + 'Loc_Walk', run: MAN + `Loc_${way}_Run`, attack: MAN + `Com_${way}_Basic_Attack_1`, recoil: MAN + `Com_${way}_Recoil1`, death1: MAN + `Com_${way}_Death`, death2: MAN + 'Com_Range_Death1' });
export const FOES = {
  Umbaran: [['Char_Umbaran_Combat'], umbaran, 'Char_Umbaran_Green_CG.dds'], UmbaranBlue: [['Char_Umbaran_Combat'], umbaran, 'Char_Umbaran_Blue_CG.dds'],
  UmbaranGeneral: [['Char_UmbaranGeneral_Combat'], umbaran],
  BattleDroid: [['Char_BattleDroid_Combat'], droid, 'Char_BattleDroid_Soldier_CG.dds'], BattleDroidCommander: [['Char_BattleDroid_Combat'], droid, 'Char_BattleDroid_Commander_CG.dds'],
  SuperBattleDroid: [['Char_SuperBattleDroid_Combat'], { idle: SBD + 'Com_Stand', walk: SBD + 'Loc_Walk', run: SBD + 'Loc_Run', attack: SBD + 'Com_ShootCycle', recoil: SBD + 'Com_RecoilRight', death1: SBD + 'Com_Death_B', death2: SBD + 'Com_Death_Forward_A', death3: SBD + 'Com_Death_Left_A' }, 'Char_SuperBattleDroid_Soldier_CG.dds'],
  CommandoDroid: [['Char_CommandoDroid_Combat'], { ...droid, idle: COM + 'Com_Stand', run: COM + 'Loc_Run', attack: COM + 'Loc_AttackShort', recoil: COM + 'Com_RecoilBackward1' }, 'Char_CommandoDroid_Soldier_CG.dds'],
  Droideka: [['Char_Droideka_Combat'], { idle: 'Char_Droideka_Loc_Stand', walk: 'Char_Droideka_Loc_Walk', run: 'Char_Droideka_Loc_Run', attack: 'Char_Droideka_Com_AttackShort', death1: 'Char_Droideka_Loc_DieBackwards', death2: 'Char_Droideka_Loc_DieForwards' }],
  Millicreep: [['Char_Millicreep_Combat'], { idle: 'Char_Millicreep_Loc_Stand', run: 'Char_Millicreep_Loc_Run', attack: 'Char_Millicreep_Com_Attack', death1: 'Char_Millicreep_Com_Death' }],
  Rancor: [['Char_Rancor_Combat'], { idle: 'Char_Rancor_Loc_Stand', walk: 'Char_Rancor_Loc_Walk', run: 'Char_Rancor_Loc_Run', attack: 'Char_Rancor_Com_Attack', death1: 'Char_Rancor_Loc_Death', death2: 'Char_Rancor_Loc_Death2' }, 'Char_Rancor_Umbaran_CG.dds'],
  Gundark: [['Char_Gundark_Combat'], { idle: 'Char_Gundark_Com_Stand', walk: 'Char_Gundark_Loc_Walk', run: 'Char_Gundark_Loc_Run', attack: 'Char_Gundark_Com_Attack1', death1: 'Char_Gundark_Com_Death1', death2: 'Char_Gundark_Com_Death2' }, 'Char_Gundark_Gundark_C.dds'],
  DeathWatch: [['Char_DeathWatchInfantryNPCMale'], watch], DeathWatchElite: [['Char_DeathWatchEliteNPCMale'], watch],
  Pistoleer: [['Char_TrandoshanNPC01'], pirate('Pistol'), 'Char_TrandoshanNPC01_Pirate01_C.dds'], Rifler: [['Char_TrandoshanNPC02'], pirate('BlasterRifle'), 'Char_TrandoshanNPC02_Pirate01_C.dds'],
};
export const GUNS = { umbaran: ['Wield_BlasterRifle_Umbaran', 'blasterrifle'], b1: ['Wield_BlasterRifle_B1', 'blasterrifle'], watch: ['Wield_BlasterRifle_DeathWatch_BlasterRifle', 'blasterrifle'], pistol: ['Wield_Pistol_DL18', 'pistol'] };
