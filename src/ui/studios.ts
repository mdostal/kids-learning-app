import type { Services } from '../services';
import { openBandJam } from './bandJam';
import { openClayHut } from './clay';
import { openClinic } from './clinic';
import { openGreenhouse } from './greenhouse';
import { openJeweler } from './jeweler';
import { openKitchen } from './kitchen';
import { openKiteWorkshop } from './kites';
import { openLanternCraft } from './lanternCraft';
import { openMailroom } from './mailroom';
import { openOrigami } from './origami';
import { openPicnic } from './picnic';
import { openQuiltStudio } from './quilt';
import { openSalon } from './salon';
import { openPuppetTheater } from './theater';
import { openToymaker } from './toymaker';
import { openTrainTable } from './train';
import { openWeatherConductor } from './weather';

/** Opens a studio over the place showing; it calls `resume` once closed and returns a function that closes it. */
export type OpenStudio = (svc: Services, resume: () => void) => () => void;

/**
 * Every studio by its `data-studio` name. The signs in the world open them for a child; this list
 * is for the browser tests and tools, which open one by name (`__klaOpenStudio` in src/main.ts).
 */
export const STUDIOS: Readonly<Record<string, OpenStudio>> = {
  band: openBandJam,
  clay: openClayHut,
  clinic: openClinic,
  greenhouse: openGreenhouse,
  jeweler: openJeweler,
  kitchen: openKitchen,
  kites: openKiteWorkshop,
  'lantern-craft': openLanternCraft,
  mailroom: openMailroom,
  origami: openOrigami,
  picnic: openPicnic,
  quilt: openQuiltStudio,
  salon: openSalon,
  theater: openPuppetTheater,
  toymaker: openToymaker,
  train: openTrainTable,
  weather: openWeatherConductor,
};
