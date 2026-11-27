import type { MotorPartId } from '../contracts/MotorState';

export interface MotorPartDescriptor {
  readonly id: MotorPartId;
  readonly czechName: string;
  readonly assemblyLabel: string;
  readonly material: string;
  readonly functionSummary: string;
  readonly explodeOffset: readonly [number, number, number];
  readonly spinsWithRotor: boolean;
  readonly spinSpeedFactor: number;
}

/**
 * 13 inspectable 3D part descriptors covering the 12 mandatory functional assemblies
 * of the 3-phase squirrel-cage induction motor (CSN EN IEC 60034 / SPSE).
 * Strictly aligned with simulation scope (no out-of-scope thermal claims).
 */
export const MOTOR_PARTS_CATALOG: Readonly<Record<MotorPartId, MotorPartDescriptor>> = {
  stator_frame: {
    id: 'stator_frame',
    czechName: 'Kostra statoru (žebrovaná skříň s patkami)',
    assemblyLabel: 'Statorová skříň (IC411)',
    material: 'Tlakově litá hliníková slitina (AlSi)',
    functionSummary:
      'Mechanicky nese statorový svazek i oba ložiskové štíty a patkami přenáší reakční moment na základ. Podélná žebra zvětšují povrch pro proudění vzduchu od vnějšího ventilátoru při odvodu celkových ztrát ΔP_celk.',
    explodeOffset: [0, 0.23, 0],
    spinsWithRotor: false,
    spinSpeedFactor: 0,
  },
  terminal_box: {
    id: 'terminal_box',
    czechName: 'Svorkovnice (U1–V1–W1 / W2–U2–V2, propojky Y/D)',
    assemblyLabel: 'Připojovací svorkovnice (ČSN EN IEC 60034-8)',
    material: 'Al slitina, termosetová izolační deska, mosazné svorky a můstky',
    functionSummary:
      'Umožňuje připojení trojfázové sítě nebo měniče a přepínání zapojení vinutí mezi hvězdou (Y, k_conn = 3, vodorovné můstky) a trojúhelníkem (D, k_conn = 1, svislé můstky). Určuje fázové napětí na cívce U_vinutí.',
    explodeOffset: [0, 0.37, 0],
    spinsWithRotor: false,
    spinSpeedFactor: 0,
  },
  stator_core: {
    id: 'stator_core',
    czechName: 'Statorový svazek plechů s drážkami',
    assemblyLabel: 'Magnetický obvod statoru',
    material: 'Křemíková elektrotechnická ocel (dynamoplechy ~0,5 mm, oboustranně izolované)',
    functionSummary:
      'Vede točivý magnetický tok vzduchovou mezerou s minimálním magnetickým odporem. Složení z tenkých izolovaných plechů potlačuje vířivé proudy a omezuje ztráty v železe ΔP_Fe.',
    explodeOffset: [-0.04, 0, 0],
    spinsWithRotor: false,
    spinSpeedFactor: 0,
  },
  stator_windings: {
    id: 'stator_windings',
    czechName: 'Statorové vinutí (fáze U, V, W)',
    assemblyLabel: 'Třífázové rozložené vinutí',
    material: 'Smaltovaný měděný vodič (Cu), drážková izolace třídy F',
    functionSummary:
      'Tři fázová vinutí prostorově posunutá o 120° el. vytvářejí při napájení ze soustavy točivé magnetické pole o synchronních otáčkách n_0 = 60·f_1/p (v DC brzdění pak stojící pole). Protékající proud vyvolává Joulovy ztráty ΔP_Cu1.',
    explodeOffset: [0.13, 0, 0],
    spinsWithRotor: false,
    spinSpeedFactor: 0,
  },
  rotor_assembly: {
    id: 'rotor_assembly',
    czechName: 'Rotorový svazek plechů',
    assemblyLabel: 'Rotor (magnetický obvod)',
    material: 'Křemíková elektrotechnická ocel s šikmými drážkami',
    functionSummary:
      'Uzavírá dráhu magnetického toku přes úzkou vzduchovou mezeru δ. Společně se zalitou klecí nakrátko tvoří funkční celek rotoru.',
    explodeOffset: [0.29, 0, 0],
    spinsWithRotor: true,
    spinSpeedFactor: 1,
  },
  rotor_cage: {
    id: 'rotor_cage',
    czechName: 'Klec nakrátko (zkosené tyče a zkratovací kruhy)',
    assemblyLabel: 'Rotor (klec nakrátko)',
    material: 'Tlakově litý čistý hliník (Al 99,5 %) se zkosením tyčí a lopatkami',
    functionSummary:
      'Točivé pole indukuje v tyčích klece proudy o skluzové frekvenci f_2 = |s|·f_1 (v DC režimu f_r). Interakcí proudů s tokem vzniká elektromagnetický moment M_e a rotorové ztráty ΔP_Cu2 = s·P_δ.',
    explodeOffset: [0.46, 0, 0],
    spinsWithRotor: true,
    spinSpeedFactor: 1,
  },
  shaft: {
    id: 'shaft',
    czechName: 'Hřídel rotoru s perem',
    assemblyLabel: 'Mechanický výstup (DE čep)',
    material: 'Zušlechtěná konstrukční ocel (42CrMo4 / C45) + těsné pero',
    functionSummary:
      'Přenáší užitečný výstupní moment M_shaft na připojenou zátěž dle pohybové rovnice J·dω/dt = M_e − M_mech_ztr − M_zátěž − M_brzda. Asymetrické pero na čepu usnadňuje kontrolu směru otáčení.',
    explodeOffset: [0.29, 0, 0],
    spinsWithRotor: true,
    spinSpeedFactor: 1,
  },
  end_shield_front: {
    id: 'end_shield_front',
    czechName: 'Přední ložiskový štít (hnací strana DE)',
    assemblyLabel: 'Uložení rotoru (hnací strana)',
    material: 'Tlakově litá hliníková slitina s přírubovými šrouby',
    functionSummary:
      'Zajišťuje přesnou souosost rotoru vůči statorovému otvoru (rovnoměrnou vzduchovou mezeru) a přenáší radiální i axiální síly od hnaného stroje.',
    explodeOffset: [0.68, 0, 0],
    spinsWithRotor: false,
    spinSpeedFactor: 0,
  },
  end_shield_rear: {
    id: 'end_shield_rear',
    czechName: 'Zadní ložiskový štít (nehnací strana NDE)',
    assemblyLabel: 'Uložení rotoru (nehnací strana)',
    material: 'Tlakově litá hliníková slitina',
    functionSummary:
      'Uzavírá zadní čelo motoru, nese zadní ložisko a tvoří upevňovací základnu pro kryt vnějšího chladicího ventilátoru.',
    explodeOffset: [-0.21, 0, 0],
    spinsWithRotor: false,
    spinSpeedFactor: 0,
  },
  bearing_front: {
    id: 'bearing_front',
    czechName: 'Přední valivé kuličkové ložisko (DE)',
    assemblyLabel: 'Valivé uložení DE',
    material: 'Ložisková ocel 100Cr6 (vnější a vnitřní kroužek, kuličky)',
    functionSummary:
      'Pevně vede hřídel na výstupní straně motoru. Tření v ložiscích tvoří spolu s aerodynamickým odporem mechanické ztráty ΔP_mech,ztr.',
    explodeOffset: [0.58, 0, 0],
    spinsWithRotor: true,
    spinSpeedFactor: 0.5,
  },
  bearing_rear: {
    id: 'bearing_rear',
    czechName: 'Zadní valivé kuličkové ložisko (NDE)',
    assemblyLabel: 'Valivé uložení NDE',
    material: 'Ložisková ocel 100Cr6',
    functionSummary:
      'Podpírá nehnací konec hřídele a s předním ložiskem vymezuje radiální vůli rotoru uvnitř statorového svazku.',
    explodeOffset: [-0.14, 0, 0],
    spinsWithRotor: true,
    spinSpeedFactor: 0.5,
  },
  cooling_fan: {
    id: 'cooling_fan',
    czechName: 'Vnější chladicí ventilátor',
    assemblyLabel: 'Vlastní chlazení IC411',
    material: 'Polyamid plněný skelnými vlákny (PA66-GF)',
    functionSummary:
      'Je pevně spřažen s hřídelí a vhání chladicí vzduch podél žeber kostry statoru v obou směrech otáčení. Jeho aerodynamický odpor je součástí mechanických ztrát ΔP_mech,ztr.',
    explodeOffset: [-0.31, 0, 0],
    spinsWithRotor: true,
    spinSpeedFactor: 1,
  },
  fan_cover: {
    id: 'fan_cover',
    czechName: 'Kryt ventilátoru',
    assemblyLabel: 'Ochranný a směrový kryt (IP20)',
    material: 'Hlubokotažný lakovaný ocelový plech s ochrannou mřížkou',
    functionSummary:
      'Chrání obsluhu před dotykem rotujících lopatek ventilátoru a zároveň usměrňuje proud vzduchu podél podélných žeber statorové kostry.',
    explodeOffset: [-0.44, 0, 0],
    spinsWithRotor: false,
    spinSpeedFactor: 0,
  },
};
