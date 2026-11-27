import type {
  LoadProfileType,
  MotorOperatingMode,
  SimulationScenarioId,
} from '../contracts/MotorState';

const RAD_S_TO_RPM = 60 / (2 * Math.PI);

export function radSToRpm(omegaRadS: number): number {
  return omegaRadS * RAD_S_TO_RPM;
}

export function ratioToPercent(ratio: number): number {
  return ratio * 100;
}

export function wattsToKw(watts: number): number {
  return watts / 1000;
}

export function joulesToKj(joules: number): number {
  return joules / 1000;
}

export function formatCz(value: number, digits = 2): string {
  const cleaned = Math.abs(value) < Math.pow(10, -(digits + 2)) ? 0 : value;
  return cleaned.toFixed(digits).replace('.', ',');
}

export function formatNullableCz(
  value: number | null,
  digits = 2,
  transform?: (v: number) => number,
): string {
  if (value === null || !Number.isFinite(value)) {
    return '–';
  }
  const scaled = transform ? transform(value) : value;
  return formatCz(scaled, digits);
}

export const OPERATING_MODE_LABELS_CS: Readonly<Record<MotorOperatingMode, string>> = {
  STOPPED: 'Stroj v klidu',
  COASTING: 'Doběh (bez napájení)',
  DC_BRAKING: 'DC brzdění (stejnosměrný proud)',
  PLUGGING_BRAKING: 'Brzdění protiproudem',
  REGEN_BRAKING: 'Generátorické / rekuperační brzdění',
  NO_LOAD_NEAR_SYNC: 'Chod naprázdno u synchronismu',
  MOTORING: 'Motorický chod',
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
    title: 'Přímý rozběh (DOL, D)',
    summary:
      'Přímé připojení statoru v zapojení D na 400 V / 50 Hz proti jmenovité zátěži. Sledujte záběrový proud (≈ 6,8× I_N) a krátkodobé rotorové ztráty ΔP_Cu2.',
  },
  YD_START: {
    title: 'Rozběh hvězda–trojúhelník (Y → D)',
    summary:
      'Motor se rozbíhá v Y (proud i moment klesají na 1/3) proti ventilátorové zátěži, po 1,5 s následuje 40 ms prodleva stykačů a přepnutí do D. Zkuste změnit zátěž na konstantní 26,2 Nm – v Y se nerozběhne.',
  },
  VFD_SCALAR_RAMP: {
    title: 'Měnič U/f (rampa 0–80 Hz)',
    summary:
      'Skalární řízení U/f s rampou 25 Hz/s a boostem 12 V. Do 50 Hz je tok konstantní; nad 50 Hz (odbuzování) je napětí zastropováno na 400 V a moment zvratu klesá.',
  },
  PLUGGING_REVERSE: {
    title: 'Reverzace / brzda protiproudem',
    summary:
      'Po 2,0 s se prohodí sled fází (s > 1). Zapnuté odpojení u nuly vypne stykač při průchodu nulou; bez něj se motor rozběhne opačným směrem.',
  },
  DC_INJECTION_STOP: {
    title: 'Brzdění stejnosměrným proudem',
    summary:
      'Odpojení AC a vstřikování proudu I_DC do svorek U–V vytváří stojící pole (B_s stojí). Moment brzdí bez reverzace, ale v nule klesá na 0 Nm.',
  },
  MANUAL: {
    title: 'Ruční laboratorní režim',
    summary:
      'Volné nastavování napájení, zapojení Y/D, frekvence f_1, sledu fází, zátěže, setrvačnosti J_load a přídržné brzdy.',
  },
};
