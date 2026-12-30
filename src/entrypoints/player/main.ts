import { startPage } from '../../page';
import { startPlayer } from '../../player';
import { startRelay } from '../../relay/relay';

const page = startPage();
startRelay();
startPlayer(page);
