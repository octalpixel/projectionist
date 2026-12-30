import { startPage } from '../../page';
import { startPlayer } from '../../player';
import { startRelay } from '../../relay/relay';

const run = startPage();
startRelay();
startPlayer(run);
