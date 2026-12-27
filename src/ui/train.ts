/**
 * The Meadow Overlook train table. The screen itself is the folder src/ui/train/ (train table
 * redo, story tt-05); this file is the way in that the place's sign, the map tile and the
 * grown-ups' Jump list use.
 */
import type { Services } from '../services';
import { openTrainScreen } from './train/screen';
import './train.css';

/** Open the train table over the game. `resume` is called when it closes. Returns how to close it. */
export function openTrainTable(services: Services, resume: () => void): () => void {
  return openTrainScreen(services, resume);
}
