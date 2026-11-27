import type {
  ConnectionType,
  LoadProfileType,
  MotorOperatingMode,
  SimulationScenarioId,
  SupplyMode,
} from '../contracts/MotorState';

export const NBSP = '\u00A0';

export const OPERATING_MODE_LABELS_CS: Readonly<Record<MotorOperatingMode, string>> = {
  STOPPED: 'Stroj v klidu',
  COASTING: 'Doběh (bez napájení)',
  DC_BRAKING: 'DC brzdění (stejnosměrný proud)',
  PLUGGING_BRAKING: 'Brzdění protiproudem',
  REGEN_BRAKING: 'Generátorické / rekuperační brzdění',
  NO_LOAD_NEAR_SYNC: 'Chod naprázdno u synchronismu',
  MOTORING: 'Motorický chod',
};

export const SUPPLY_MODE_LABELS_CS: Readonly<Record<SupplyMode, string>> = {
  AC: 'AC',
  DC_INJECTION: 'DC brzdění',
  OPEN: 'Odpojeno',
};

export const SUPPLY_MODE_SELECT_LABELS_CS: Readonly<Record<SupplyMode, string>> = {
  AC: 'Trojfázové střídavé (AC)',
  DC_INJECTION: 'DC brzdění (svorky U–V)',
  OPEN: 'Odpojeno (bez napájení)',
};

export function formatConnectionSymbol(connection: ConnectionType): 'Δ' | 'Y' {
  return connection === 'D' ? 'Δ' : 'Y';
}

export const CONNECTION_LABELS_CS: Readonly<Record<ConnectionType, string>> = {
  D: 'Trojúhelník (Δ)',
  Y: 'Hvězda (Y)',
};

export const LOAD_PROFILE_LABELS_CS: Readonly<Record<LoadProfileType, string>> = {
  CONSTANT_PASSIVE: 'Konstantní pasivní (třecí brzda)',
  LINEAR_VISCOUS: 'Lineární viskózní (kalibrační dynamo)',
  QUADRATIC_FAN: 'Kvadratická (ventilátor / čerpadlo)',
  ACTIVE_HOIST: 'Aktivní břemeno (jeřáb / výtah)',
};

export interface ScenarioDescriptionCs {
  readonly title: string;
  readonly summary: string;
}

export const SCENARIO_DESCRIPTIONS_CS: Readonly<
  Record<SimulationScenarioId, ScenarioDescriptionCs>
> = {
  DOL_START: {
    title: 'Přímý rozběh ze sítě (Δ)',
    summary:
      'Přímé připojení statoru v zapojení Δ na 400&nbsp;V / 50&nbsp;Hz proti jmenovité zátěži. Sledujte záběrový proud (≈&nbsp;6,8×&nbsp;<i>I</i><sub>N</sub>) a krátkodobé rotorové ztráty Δ<i>P</i><sub>Cu2</sub>.',
  },
  YD_START: {
    title: 'Rozběh hvězda–trojúhelník (Y → Δ)',
    summary:
      'Motor se rozbíhá v Y (proud i moment klesají na 1/3) proti ventilátorové zátěži, po 1,5&nbsp;s následuje 40&nbsp;ms prodleva stykačů a přepnutí do Δ. Zkuste změnit zátěž na konstantní 26,2&nbsp;Nm – v Y se nerozběhne.',
  },
  VFD_SCALAR_RAMP: {
    title: 'Měnič U/f (rozběh 0–50\u00A0Hz, řízení do 80\u00A0Hz)',
    summary:
      'Skalární řízení <i>U</i>/<i>f</i> s rampou 25&nbsp;Hz/s a kompenzací <i>U</i><sub>0</sub>&nbsp;=&nbsp;12&nbsp;V. Do 50&nbsp;Hz je tok konstantní; po rozběhu na 50&nbsp;Hz zvyšte posuvníkem frekvenci až na 80&nbsp;Hz (oblast odbuzování), kde je napětí zastropováno na 400&nbsp;V a moment zvratu klesá.',
  },
  PLUGGING_REVERSE: {
    title: 'Reverzace / brzda protiproudem',
    summary:
      'Po 2,0&nbsp;s se prohodí sled fází (<i>s</i>&nbsp;&gt;&nbsp;1). Zapnuté odpojení u nuly vypne stykač při průchodu nulou; bez něj se motor rozběhne opačným směrem.',
  },
  DC_INJECTION_STOP: {
    title: 'Brzdění stejnosměrným proudem',
    summary:
      'Odpojení AC a vstřikování proudu <i>I</i><sub>DC</sub> do svorek U–V vytváří stojící pole (pole <i>B</i><sub>s</sub> stojí). Moment brzdí bez reverzace, ale v nule klesá na 0&nbsp;Nm.',
  },
  MANUAL: {
    title: 'Ruční laboratorní režim',
    summary:
      'Volné nastavování napájení, zapojení Y/Δ, frekvence <i>f</i><sub>1</sub>, sledu fází, zátěže, momentu setrvačnosti <i>J</i><sub>zát</sub> a přídržné brzdy.',
  },
};

export const POWER_P2_TOOLTIP_CS =
  'P₂ = (M_e − M_mech)·ω_m je čistý mechanický výkon motoru po odečtení vlastních mechanických ztrát; v ustáleném chodu bez sepnuté brzdy se rovná P_zát, během rozběhu a brzdění se od P_zát liší o zrychlovací výkon celé rotující soustavy (J_motor + J_zát)·ω_m·dω_m/dt.';

export const POWER_PLOAD_TOOLTIP_CS =
  'P_zát = M_zát·ω_m je výkon předávaný připojené zátěži. P₂ = (M_e − M_mech)·ω_m je čistý mechanický výkon motoru po odečtení vlastních mechanických ztrát; v ustáleném chodu bez sepnuté brzdy se rovná P_zát, během rozběhu a brzdění se od P_zát liší o zrychlovací výkon celé rotující soustavy (J_motor + J_zát)·ω_m·dω_m/dt.';

export const TORQUE_M2_TOOLTIP_CS =
  'M₂ = M_e − M_mech je ustálené zjednodušení momentu na hřídeli; v přechodových dějích část tohoto momentu urychluje setrvačnost rotoru.';
