import { cleanGameKey, normalizeGameKey } from './gameScoringPresets';
import type { ContextPool, Desk, Edition } from './shareCardEditions';

export type GameLoreOutcome = 'win' | 'close' | 'blowout' | 'tie' | 'negativeLast' | 'coopWon' | 'coopLost';

export interface GameLoreEdition extends Edition {
  outcomes?: readonly GameLoreOutcome[];
}

export interface GameLoreProfile {
  slug: string;
  bggIds: readonly string[];
  names: readonly string[];
  editions: readonly GameLoreEdition[];
}

const g = (
  id: string,
  outcomes: readonly GameLoreOutcome[],
  headline: string,
  subhead: string,
  dispatch: string,
  footer: string,
): GameLoreEdition => ({ id, outcomes, headline, subhead, dispatch, footer });

export const isGameLoreEditionId = (id?: string | null): boolean => Boolean(id && id.startsWith('lore-'));

export const gameLoreProfiles: readonly GameLoreProfile[] = [
  {
    slug: 'wondrous-creatures',
    bggIds: ['400366'],
    names: ['Wondrous Creatures'],
    editions: [
      g('lore-wondrous-creatures-01', ['win'],
        'Captain {winner} hoarded every egg!',
        'Leaving crumbs across the island hexes.',
        'While {winner} swept up eggs and butterfly nets across two hexes at once, everyone else fought over leftover fruit. Next game, block the Captain early!',
        'Hide the eggs before round one.'),
      g('lore-wondrous-creatures-02', ['win'],
        '{winner} unlocked an absurd zoo combo!',
        'Those creature powers chained nonstop.',
        '{winner} rushed the first achievement trophy to wake up a beastly Captain ability. By the time rivals hit Recharge, the trophy board was already cleaned out!',
        'Watch those Captain magnetic powers.'),
      g('lore-wondrous-creatures-03', ['blowout'],
        '{winner} ran wild in the island reserve!',
        'Up by {margin} after snagging the good trophies.',
        '{winner} stacked creature abilities to {score} points while {runnerUp} watched the final trophy end the match early. Somebody check if those butterfly nets came rigged!',
        'Reserve space got pricey fast.'),
      g('lore-wondrous-creatures-04', ['close'],
        'One extra egg flipped {winner} ahead!',
        'Poor {runnerUp} lost by just {margin}.',
        '{winner} snatched the last achievement trophy by a single step and left {runnerUp} staring at unused energy tokens. Calling Recharge one turn too late hurts deeply!',
        'One butterfly net short of gold.'),
    ],
  },
  {
    slug: 'faraway',
    bggIds: ['385761'],
    names: ['Faraway'],
    editions: [
      g('lore-faraway-01', ['win'],
        '{winner} actually passed backwards math!',
        'Other players stayed confused until round 8.',
        'Everyone knows you play right and score left in Alula, yet rivals still played giant quests on turn one! Only {winner} kept sanctuaries lined up nicely at finish.',
        'Backwards math claims more victims.'),
      g('lore-faraway-02', ['win'],
        'No flipped clues could trip {winner}!',
        'Sanctuaries carried that return trip home.',
        'Half the table flipped their eighth card face down and gasped when quests failed to trigger. Meanwhile, {winner} stacked chimeras and stones like a crystal-ball pro!',
        'Count right-to-left next time, folks.'),
      g('lore-faraway-03', ['blowout'],
        '{winner} farmed {score} on the walk back!',
        '{last} stayed asleep during half the regions.',
        'When the return journey began, {winner} flipped chain after chain for {score} while {last} turned over empty clues on {lastScore}. Never skip night sanctuaries!',
        'Read prerequisites from right to left.'),
      g('lore-faraway-04', ['close'],
        'Missing ONE chimera cost {runnerUp} gold!',
        'Flipped short by a painful {margin} pts.',
        '{runnerUp} begged one extra resource icon to wake up on card two, coming up short by {margin}. {winner} barely escaped the Alula math test with bragging rights intact!',
        'Clue tokens decide close journeys.'),
    ],
  },
  {
    slug: 'everdell',
    bggIds: ['199792', '319422'],
    names: ['Everdell', "Everdell: Collector's Edition"],
    editions: [
      g('lore-everdell-01', ['win'],
        'Free critters took {winner} to the crown!',
        'Wait, did anyone pay berries in that city?',
        'Everybody else struggled foraging twigs and resin off the Meadow while {winner} dropped free critters off matching buildings all year. The Ever Tree favored one city!',
        'Check who grabs the Crane early.'),
      g('lore-everdell-02', ['win'],
        '15 city slots filled cleanly by {winner}!',
        'Meanwhile neighbors got stuck in Autumn.',
        'While rivals packed up Winter workers early and twiddled thumbs, {winner} kept chaining production loops around the valley. Never rush through seasons ahead of the boss!',
        'Season tempo wins the valley.'),
      g('lore-everdell-03', ['blowout'],
        'Mayor {winner} evicted the whole valley!',
        'Dropped {score} pts and left {runnerUp} broke.',
        '{winner} hit 15 bustling spaces, grabbed basic events, and finished {margin} points above {runnerUp}. The rest of the forest barely scraped enough pebbles for a shed!',
        'Paid zero berries, scored {score} points.'),
      g('lore-everdell-04', ['close'],
        'One forgotten berry separated first place!',
        '{runnerUp} missed a combo by {margin} pts.',
        'Counting purple prosperity cards came down to the wire until {winner} edged past {runnerUp} by {margin}. That single locked Meadow space haunts dreams after dark!',
        'So close under the Ever Tree.'),
    ],
  },
  {
    slug: 'darwins-journey',
    bggIds: ['322289'],
    names: ["Darwin's Journey"],
    editions: [
      g('lore-darwins-journey-01', ['win'],
        'Left the HMS Beagle behind for {winner}!',
        'Wax seals turned workers into sharks.',
        '{winner} stamped colored wax seals everywhere, shipped museum specimens nonstop, and sailed past Galapagos rivals cleanly. Staying behind the Beagle ruins whole dreams!',
        'Always stay ahead of the Beagle.'),
      g('lore-darwins-journey-02', ['win'],
        'Professor {winner} published every discovery!',
        'The Museum board practically had one name.',
        'While friends begged coins just to afford basic seals, {winner} dropped tents across every island and surged up evolution. Science clearly favored one expedition log!',
        'Never ignore those museum objectives.'),
      g('lore-darwins-journey-03', ['blowout'],
        'Darwin himself saluted {winner} at {score}!',
        'Beagle penalties sank {last} to {lastScore}.',
        '{winner} maxed evolution multipliers for {score} points while HMS Beagle fees chewed up {last} on {lastScore}. Packing too few wax seals is brutal on the Pacific!',
        'Keep up with the ship next voyage.'),
      g('lore-darwins-journey-04', ['close'],
        'One Museum delivery saved {winner}!',
        '{runnerUp} got nipped by just {margin} pts.',
        'Both logs raced shoulder-to-shoulder down the Galapagos until {winner} clipped {runnerUp} by {margin}. One missed correspondence goal swung that entire voyage!',
        'One tent away from glory.'),
    ],
  },
  {
    slug: 'dune-uprising',
    bggIds: ['397598'],
    names: ['Dune: Imperium – Uprising', 'Dune: Imperium - Uprising'],
    editions: [
      g('lore-dune-uprising-01', ['win'],
        '{winner} rode sandworms over everybody!',
        'Double rewards broke hearts on Arrakis.',
        'Rivals thought their Conflict lead looked safe until {winner} popped Maker Hooks and dragged Shai-Hulud into battle. Nobody survives double worm rewards unscathed!',
        'Respect the worms, watch the Hooks.'),
      g('lore-dune-uprising-02', ['win'],
        'Spies everywhere! {winner} owned the board!',
        'Zero spots stayed truly blocked today.',
        'Every time {playerCount} leaders locked down key guild spots, a cheeky Spy slipped {winner} right inside anyway. Water and Spice both bowed to one ruthless strategist!',
        'Check your back for hidden Spies.'),
      g('lore-dune-uprising-03', ['blowout'],
        'Emperor {winner} taxed the whole desert!',
        'Left {runnerUp} begging for one drop of Water.',
        '{winner} marched to {score} VP with Spice, alliances, and giant sandworms while {runnerUp} fell {margin} points short in dry sand. Arrakis showed zero kindness today!',
        'Who let {winner} hoard the worms?'),
      g('lore-dune-uprising-04', ['close'],
        'One sneaky Intrigue flipped Arrakis!',
        '{runnerUp} lost the last clash by {margin}.',
        '{runnerUp} had Victory within reach until {winner} revealed endgame Spice and edged clear by {margin}. Holding back that sneaky Intrigue card broke hearts at finish!',
        'Never trust a quiet hand in Uprising.'),
    ],
  },
  {
    slug: 'castle-combo',
    bggIds: ['416851', '420361'],
    names: ['Castle Combo'],
    editions: [
      g('lore-castle-combo-01', ['win'],
        'Who left the Messenger open for {winner}?!',
        '3x3 grid synergy clicked on turn nine.',
        'Rivals burned every single Key just trying to dodge the Village while {winner} lined up nine cards cleanly. When the Castle combo hits right, nobody stops it!',
        'Never leave gold cheap for rivals.'),
      g('lore-castle-combo-02', ['win'],
        'Zero face-down panic turns for {winner}!',
        'Meanwhile others begged for 6 Gold saves.',
        'Nothing hurts worse than slapping an expensive noble face down just for two spare Keys. {winner} built a spotless nine-card palace and kept every purse full!',
        'Save your Keys for round nine.'),
      g('lore-castle-combo-03', ['blowout'],
        'King threw the party solely for {winner}!',
        '{runnerUp} showed up {margin} pts short.',
        '{winner} hit {score} points from glowing Castle shields while {runnerUp} ended stuck buying mismatched peasants. That Messenger pawn practically worked for one person!',
        'A {score}-point palace steals the party.'),
      g('lore-castle-combo-04', ['close'],
        'Leftover Keys saved {winner} by {margin}!',
        '{runnerUp} is still glaring at that pawn.',
        'Both 3x3 kingdoms looked unstoppable until bonus coins and spare Keys lifted {winner} {margin} above {runnerUp}. One bad row refresh changed the whole crown!',
        'One stray Key swung the Kingdom.'),
    ],
  },
  {
    slug: 'parks',
    bggIds: ['437306', '266524'],
    names: ['Parks (Second Edition)', 'PARKS', 'Parks'],
    editions: [
      g('lore-parks-01', ['win'],
        'Hiker {winner} poached EVERY best park!',
        'Trail gossip says photos ran the scoreboard.',
        'Everybody planned cozy mountain strolls until {winner} filled Canteens fast and snatched top National Parks right off the shelf. Passing Trail End early hurt!',
        'Save your Camera for big moments.'),
      g('lore-parks-02', ['win'],
        'Passion flipped, parks bagged by {winner}!',
        'Zero chill on the scenic boardwalk.',
        'Rivals stayed stuck scavenging sunshine on crowded tiles while {winner} sprinted through three seasons with perfect gear. Taking cute photos still scores lethal points!',
        'Gear up before Spring finishes.'),
      g('lore-parks-03', ['blowout'],
        '{winner} cleared the trail on {score} pts!',
        '{runnerUp} got left behind by {margin}.',
        '{winner} turned a scenic nature hike into a {margin}-point sprint past {runnerUp}. Next trip, somebody hide the good Canteens before the campfire cools!',
        'Nature walks get fierce fast.'),
      g('lore-parks-04', ['close'],
        'Photofinish at Trail End for {winner}!',
        'One stray photo edged {runnerUp} by {margin}.',
        '{runnerUp} thought that final Park visit sealed gold until {winner} counted Photos and squeezed ahead by {margin}. Never walk past the Camera tile in autumn!',
        'Every snapshot counts at Trail End.'),
    ],
  },
  {
    slug: 'white-castle',
    bggIds: ['371942'],
    names: ['The White Castle'],
    editions: [
      g('lore-white-castle-01', ['win'],
        'Only 9 turns and {winner} solved Himeji!',
        'Bridge dice combos spun completely out.',
        'With just nine turns in the entire game, dropping one chain combo ruins your week. {winner} abused white bridge dice and Lantern loops while rivals stalled out!',
        'Nine turns feel huge for {winner}.'),
      g('lore-white-castle-02', ['win'],
        '{winner} climbed straight to Daimyo rank!',
        'Courtiers, Warriors, Gardens all synced up.',
        'While neighbors begged Mother-of-Pearl and pennies off the bridges, {winner} packed courtiers upstairs and stacked Warrior multipliers cleanly. What a tidy nine moves!',
        'Watch the Heron turn order closely.'),
      g('lore-white-castle-03', ['blowout'],
        'Lord {winner} built an empire in 9 moves!',
        'Dropped {score} while {runnerUp} counted coins.',
        '{winner} turned nine tiny dice drafts into {score} points, leaving {runnerUp} stalled on floor one by {margin}. Somebody verify those Daimyo Seal swaps right now!',
        'Short game, giant {score}-pt slap.'),
      g('lore-white-castle-04', ['close'],
        'Lantern combo carried {winner} by {margin}!',
        '{runnerUp} missed one Garden turn badly.',
        'After nine surgical moves apiece, one extra Lantern trigger pushed {winner} {margin} clear of {runnerUp}. Missing one iron token in turn nine hurts forever!',
        'Himeji decides wins on razor margins.'),
    ],
  },
  {
    slug: 'stardew-valley',
    bggIds: ['332290'],
    names: ['Stardew Valley: The Board Game'],
    editions: [
      g('lore-stardew-valley-01', ['coopWon'],
        'Grandpa is proud! {game} valley saved!',
        'Joja Mart got kicked right out of town.',
        'Foraging, fishing, and panicked mine runs finally wrapped up the Community Center before Winter snow ended the year. Nobody has to buy a depressing Joja membership!',
        'Parsnips and teamwork saved the farm.'),
      g('lore-stardew-valley-02', ['coopWon'],
        'Every Bundle filled just before New Year!',
        'This cozy valley turned sweaty fast.',
        'Everyone pitched the valley as cute chill farming until Winter rolled around with three Bundles half empty. Somehow all {playerCount} farmers pulled off the clutch!',
        'Cozy farming got real intense.'),
      g('lore-stardew-valley-03', ['coopLost'],
        'Winter ended and Joja won the valley!',
        'Who spent five turns fishing for junk?!',
        'Grandpa asked for four simple goals and {playerCount} farmers spent whole seasons chasing shiny crops instead of Bundles. Enjoy ringing up groceries for Joja Mart now!',
        'Should have mined deeper in Fall.'),
      g('lore-stardew-valley-04', ['coopLost'],
        'Dead crops! Too many Joja tiles piled up!',
        'Zero luck in the mines sank the farm.',
        'The season deck burned fast while important Bundles stayed untouched under ugly Joja tiles. Better pray Grandpa sleeps through this ugly farm inspection!',
        'Less romance gifting, more Bundles!'),
    ],
  },
  {
    slug: 'slay-the-spire',
    bggIds: ['338960'],
    names: ['Slay the Spire: The Board Game'],
    editions: [
      g('lore-slay-the-spire-01', ['coopWon'],
        'The Spire fell! Zero greedy throws today!',
        'Potions were actually used before dying.',
        'Against every urge to chase risky Elites on five health, all {playerCount} climbers blocked together cleanly. Even the Boss stood zero chance once Relics clicked!',
        'Sharing block saved the whole run.'),
      g('lore-slay-the-spire-02', ['coopWon'],
        'Relics clicked and melted the Final Boss!',
        'No curses stuck in your hands this time.',
        'Every player promised to thin weak strikes early, and amazingly the squad kept its word. Slaying the Heart together earns serious bragging rights around the campfire!',
        'Wait, did anyone pick Ascension next?'),
      g('lore-slay-the-spire-03', ['coopLost'],
        'Chased ONE Elite too far and wiped!',
        'Hoarded good Potions straight to the grave.',
        'Someone yelled we can totally handle one more red Elite, and two turns later everybody stared at zero HP. Classic greedy Spire run ended by overconfidence!',
        'Drink your Potions next time, team!'),
      g('lore-slay-the-spire-04', ['coopLost'],
        'Spire Boss flattened all {playerCount} heroes!',
        'Too many Curses, not enough Block.',
        'Hands jammed full of bricks while incoming attacks multiplied in sync is straight comedy. Maybe skip dubious "?" events before dragging everyone into the Boss room!',
        'Stop adding flashy junk cards!'),
    ],
  },
  {
    slug: 'flip-7-vengeance',
    bggIds: ['463441', '420087'],
    names: ['Flip 7: With A Vengeance', 'Flip 7'],
    editions: [
      g('lore-flip-7-vengeance-01', ['win'],
        'Zero mercy! {winner} stayed alive to 200!',
        'Turning sideways never kept anyone safe.',
        'While rivals got hit with Just One More and Flip Four traps, {winner} dodged every duplicate nightmare. Reaching 200 without crying takes pure degenerate luck!',
        'Never assume Stay keeps you safe.'),
      g('lore-flip-7-vengeance-02', ['win'],
        'Luck? No, pure audacity by {winner}!',
        'Unlucky 7s and Zeroes haunted rivals.',
        'Somebody begged {winner} to hit one extra number right into a bust and watched a clean Flip 7 +15 land instead. Push-your-luck vengeance tasted extra salty!',
        'One more flip ruins friendships.'),
      g('lore-flip-7-vengeance-03', ['blowout'],
        '{winner} dodged traps and hit {score}!!',
        '{runnerUp} got hit with Steal and cried.',
        '{winner} stacked Lucky 13 combos and Flip 7 bonuses while {runnerUp} watched divided-by-2 chop their round in half. Ending {margin} back feels criminal!',
        'Flip Four ruins lives fast.'),
      g('lore-flip-7-vengeance-04', ['close'],
        'Survived Just One More! Won by {margin}!',
        '{runnerUp} blinked right near 200 pts.',
        'A clutch Swap flipped an entire round right near the 200 finish line, pushing {winner} {margin} over {runnerUp}. Never underestimate sneaky last-second modifiers!',
        'That ÷2 card hurts until next week.'),
      g('lore-flip-7-vengeance-05', ['negativeLast'],
        'How did {last} stay below zero in Flip 7?!',
        '{lastScore} points when 0 wipes rounds!',
        'Pulling duplicate numbers and mean action traps buried {last} way down at {lastScore} while {winner} banked clean runs. Next round, maybe try stopping before greed hits!',
        'Greed busts every high line.'),
    ],
  },
  {
    slug: 'spirit-island',
    bggIds: ['162886'],
    names: ['Spirit Island'],
    editions: [
      g('lore-spirit-island-01', ['coopWon'],
        'Invaders terrified! Island saved!',
        'Blight stayed low and Dahan fought back.',
        'Nothing beats watching {playerCount} ancient Spirits chain slow powers together to push an entire Ravage off the map. The Invaders ran screaming back to their ships!',
        'Blighted Island stayed off the table.'),
      g('lore-spirit-island-02', ['coopWon'],
        'Terror Level Victory unlocked by the Spirits!',
        'Fear tokens flew faster than Explorers.',
        'At turn two everybody thought Blight would drown the island, yet Dahan rallies saved the land cleanly. Time to crank up Adversary difficulty next weekend!',
        'Push, gather, defend, conquer!'),
      g('lore-spirit-island-03', ['coopLost'],
        'Island drowned in Blight! Invaders won!',
        'Brain melted checking three Ravages at once.',
        'Someone promised we can soak just one tiny Blight early, and suddenly the whole island flipped dark purple. Too much fast buildup buried all {playerCount} Spirits!',
        'Should have defended that Coastal town!'),
      g('lore-spirit-island-04', ['coopLost'],
        'No Presence left on the drowned island!',
        'Turns took forever and Invaders still won.',
        'Three hours of intense Slow-power math only for one forgotten Explorer to Build, Ravage, and wipe out the final healthy land. Pain never felt more mathematical!',
        'Always track where Explorers land.'),
    ],
  },
  {
    slug: 'brass-birmingham',
    bggIds: ['224517'],
    names: ['Brass: Birmingham'],
    editions: [
      g('lore-brass-birmingham-01', ['win'],
        '{winner} drank every rival Beer barrel dry!',
        'Rail Era routes printed pure points.',
        'Nothing hurts more in Lancashire than watching {winner} steal your Beer right before you flip a fat Cotton Mill. Smart loans and rail links sealed this win cleanly!',
        'Lock down your own Beer supply.'),
      g('lore-brass-birmingham-02', ['win'],
        'Master industrialist {winner} took over!',
        'Coal markets bled everybody else dry.',
        'While neighbors took emergency loans just to place two rail links, {winner} flipped Level II industries nonstop across both eras. Talk about clean network engineering!',
        'Two-Era timing separates the sharks.'),
      g('lore-brass-birmingham-03', ['blowout'],
        '{winner} built a {score}-pt rail monopoly!',
        '{runnerUp} stalled out {margin} behind.',
        '{winner} dominated Canal and Rail links to hit {score} points while {runnerUp} watched empty Beer spots trap unsold goods. Pure industrial bullying in Birmingham!',
        'Check your Iron demand before building.'),
      g('lore-brass-birmingham-04', ['close'],
        'One flipped Pottery put {winner} up {margin}!',
        '{runnerUp} lost sleep over one rail link.',
        'After two grueling eras of loans, coal, and market steals, one link margin carried {winner} {margin} clear of {runnerUp}. Every £30 loan felt huge at the finish!',
        'One stray link point split the crown.'),
    ],
  },
  {
    slug: 'keep-the-heroes-out',
    bggIds: ['333255', '351550', '351549'],
    names: [
      'Keep the Heroes Out!',
      "Keep the Heroes Out!: Guild Master's Revenge Expansion",
      'Keep the Heroes Out!: The Great Dreamer Expansion',
    ],
    editions: [
      g('lore-keep-the-heroes-out-01', ['coopWon'],
        'Vault protected! Greedy heroes kicked out!',
        'Cute monster clans held the dungeon line.',
        'Warriors, Rogues, and Mages swarmed every portal, yet {playerCount} grumpy monster clans trapped and slapped them straight back outside. Not a single big gem got stolen!',
        'Monsters rule, heroes stay broke.'),
      g('lore-keep-the-heroes-out-02', ['coopWon'],
        'Guild Deck survived! Value-4 gems safe!',
        'Teamwork turned cute monsters ferocious.',
        'Crafted potions and slick traps kept invading heroes busy far away from the main treasure room. Who knew adorable slimes and skeletons defended a dungeon this hard?',
        'Craft better weapons before wave two!'),
      g('lore-keep-the-heroes-out-03', ['coopLost'],
        'Heroes robbed the main dungeon vault!',
        'Those sneaky Rogues walked out rich.',
        'Everybody chased small loot fights near the entrance while greedy Rogues sprinted straight to the value-4 treasure room. Losing our shiny gems stings badly!',
        'Guard the vault before chasing kills!'),
      g('lore-keep-the-heroes-out-04', ['coopLost'],
        'Monster clans wiped by greedy adventurers!',
        'The Guild Deck flooded every hallway.',
        'Too many Mages spawned in one turn and overwhelmed the whole dungeon defense cleanly. Next time, please stop letting heroes waltz past unlocked traps untouched!',
        'Keep the traps armed next run!'),
    ],
  },
  {
    slug: 'ark-nova',
    bggIds: ['342942'],
    names: ['Ark Nova'],
    editions: [
      g('lore-ark-nova-01', ['win'],
        'Conservation met Appeal cleanly for {winner}!',
        'Everyone else stayed miles apart on tracks.',
        'Running action cards at strength five without jamming breaks turned {winner} into a zoo tycoon. Meanwhile, rivals barely funded a petting zoo before Coffee Break hit!',
        'Watch the Appeal and Conservation gap.'),
      g('lore-ark-nova-02', ['win'],
        'Zoo Boss {winner} crossed tracks first!',
        'Released animals and snapped up projects.',
        'While friends argued about map enclosures and sponsor money, {winner} quietly snapped Base Conservation Projects and pushed the Break token early. Smooth zoo management!',
        'Release early, dominate Projects.'),
      g('lore-ark-nova-03', ['blowout'],
        '{winner} built a mega-zoo up by {margin}!',
        '{runnerUp} got stuck staring at kiosks.',
        '{winner} crossed tracks so hard they hit {score} points while {runnerUp} watched animals sit stranded in hand. Next match, someone snatch Sponsors away faster!',
        'A {margin}-pt zoo victory hurts pride.'),
      g('lore-ark-nova-04', ['close'],
        'One conservation step lifted {winner}!',
        '{runnerUp} missed crossing by {margin} pts.',
        'Both zoos pulled the final Break trigger nearly dead even until {winner} clipped {runnerUp} by {margin}. One missed end-game sponsor bonus flipped the whole crown!',
        'Tightest zoo finish on the map.'),
      g('lore-ark-nova-05', ['negativeLast'],
        'Appeal and Conservation ghosted {last}: {lastScore}!',
        'Those two tracks never even met once.',
        'Ending Ark Nova at {lastScore} means {last}' + "'" + 's two score markers stayed strangers clear across the board while {winner} celebrated! Time to build fewer empty cages.',
        'Negative zoo scores happen fast.'),
    ],
  },
  {
    slug: 'everdell-duo',
    bggIds: ['425005'],
    names: ['Everdell Duo'],
    editions: [
      g('lore-everdell-duo-01', ['win'],
        'Sun and Moon danced solely for {winner}!',
        'Locked the Meadow right in your rival' + "'" + 's face.',
        'Every time {winner} slid Sun or Moon past an opponent' + "'" + 's dream card in the Meadow, sighs echoed across the table. Controlling season tempo won this two-player duel!',
        'Never leave Sun/Moon timing to luck.'),
      g('lore-everdell-duo-02', ['win'],
        'Three workers, infinite tempo by {winner}!',
        'Seasons closed way too early for comfort.',
        'With only three workers all game, moving Sun and Moon smoothly makes every turn dangerous. {winner} snapped key Meadow critters the exact moment tokens lined up!',
        'Wait for Moon, lose your card.'),
      g('lore-everdell-duo-03', ['blowout'],
        '{winner} ran away with the Meadow: {score}!',
        'Sun and Moon abandoned {runnerUp} early.',
        '{winner} closed seasons ruthlessly and built a {margin}-point gap before {runnerUp} finished one event. Watching your favorite Meadow card stay out of reach hurts!',
        'Control the Sun and Moon track.'),
      g('lore-everdell-duo-04', ['close'],
        'Final Moon step saved {winner} by {margin}!',
        '{runnerUp} lost one Meadow pick by 1 space.',
        'Trading tight worker turns down to the Autumn finish left {winner} just {margin} ahead of {runnerUp}. Ending a season one action sooner changes everything in Duo!',
        'Sun and Moon split hairs today.'),
    ],
  },
  {
    slug: 'fliptoons',
    bggIds: ['449185'],
    names: ['FlipToons'],
    editions: [
      g('lore-fliptoons-01', ['win'],
        'Showrunner {winner} hit Critic' + "'" + 's Choice first!',
        'That 3x2 cartoon grid fired nonstop.',
        'While friends flipped starter snails and caterpillars into dead corners, {winner} hired all-star Toons and raced past 30 Fame smoothly. That +3 bonus sealed the show!',
        'Dismiss weak Toons early, win Fame.'),
      g('lore-fliptoons-02', ['win'],
        'Top cartoon ratings went cleanly to {winner}!',
        'The Final Flip brought zero plot twists.',
        'Spending five Fame to dismiss useless starter bugs freed up {winner}' + "'" + 's grid into a comedy machine. Everybody else waited way too long to cut weak cast members!',
        'Thin the deck, steal the spotlight.'),
      g('lore-fliptoons-03', ['blowout'],
        'Hit show! {winner} smashed {score} Fame!',
        '{runnerUp} got cancelled by {margin} pts.',
        '{winner} grabbed Critic' + "'" + 's Choice early and rolled past {runnerUp} with a {margin}-point blowout in the Final Flip. Time to fire your talent agent, {runnerUp}!',
        'Studio executives demand a sequel.'),
      g('lore-fliptoons-04', ['close'],
        'Final Flip drama pushed {winner} up {margin}!',
        '{runnerUp} missed Critic' + "'" + 's Choice by inches.',
        'Going into the Final Flip dead nervous, one lucky Toon neighbor bonus dragged {winner} {margin} above {runnerUp}. Cartoon synergy comes down to the very last card!',
        'Every neighbor icon swings the show.'),
    ],
  },
  {
    slug: 'pixies',
    bggIds: ['411875'],
    names: ['Pixies'],
    editions: [
      g('lore-pixies-01', ['win'],
        'Spirals up, crosses zero! {winner} nailed it!',
        'Validated 9s and clean colors dominated.',
        'Everyone knows picking an ugly Cross costs a point per round, yet rivals still took risky numbers! {winner} built massive connected color zones and validated high cards!',
        'Connect your colors, dodge those Crosses.'),
      g('lore-pixies-02', ['win'],
        '{winner} turned a 3x3 grid into pure art!',
        'Big color zones paid huge in Round 3.',
        'Sneaking high validated numbers underneath face-up pixies while dodging negative Cross icons made {winner} untouchable. Never hand opponents free four-point color links!',
        'Round 3 color math changes lives.'),
      g('lore-pixies-03', ['blowout'],
        '{winner} scored {score} with zero ugly Crosses!',
        '{last} buried {lastScore} under red Crosses.',
        'While {winner} multiplied huge color islands by 4 in Round 3 for {score} pts, {last} got dragged down by Crosses to {lastScore}. Watch what flips onto your 3x3 board!',
        'Crosses silently eat whole grids.'),
      g('lore-pixies-04', ['close'],
        'One sneaky Spiral lifted {winner} by {margin}!',
        '{runnerUp} had ONE unvalidated nine left.',
        'Ending Round 3 early caught {runnerUp} waiting on one match to validate a nine, letting {winner} squeeze ahead by {margin}. Never count points on cards still waiting for backup!',
        'Fill the ninth slot fast next game!'),
    ],
  },
  {
    slug: 'natera',
    bggIds: ['379761'],
    names: ['Natera: New Beginning'],
    editions: [
      g('lore-natera-01', ['win'],
        'Tribe {winner} ruled the Natural Era!',
        'Uncovered human science and took every district.',
        'Sending animal explorers across City, Farm, and Coast regions gave {winner} effortless Venture Points. Rivals fought over scraps while one tribe unlocked Tier 3 tech!',
        'Control regions early, scale science.'),
      g('lore-natera-02', ['win'],
        '{winner} unlocked the scary tech upgrades!',
        'Four seasons flew past everyone else.',
        'Nobody expected salvaged human science to snowball that hard across all four seasons of Natera. By winter rest phase, {winner}' + "'" + 's settlements owned the entire map!',
        'Do not ignore hidden Tier 3 spots.'),
      g('lore-natera-03', ['blowout'],
        'Apex tribe {winner} posted {score} Venture Pts!',
        '{runnerUp} fell {margin} behind in the wild.',
        '{winner} swept regional Authority and tech tree bonuses to hit {score} while {runnerUp} watched settlements stay pinned down. Post-humanity belongs to one tribe!',
        'Watch the Military district closely.'),
      g('lore-natera-04', ['close'],
        'One Season 4 claim pushed {winner} up {margin}!',
        '{runnerUp} got edged out on regional control.',
        'After four tense seasons fighting over abandoned ruins, one Authority tiebreaker lifted {winner} {margin} past {runnerUp}. Passing first turned out priceless today!',
        'Authority swings late in Season 4.'),
    ],
  },
  {
    slug: 'everdell-silverfrost',
    bggIds: ['436821'],
    names: ['Everdell Silverfrost', 'Everdell: Silverfrost'],
    editions: [
      g('lore-everdell-silverfrost-01', ['win'],
        '{winner} kept fires lit while rivals froze!',
        'Frozen snow tokens buried neighbor cities.',
        'Unlike sunny Everdell, Silverfrost punishes anyone starving for Fire when snow piles up on workers and cards. {winner} melted drifts cleanly and lit Chimneys nonstop!',
        'No free critters without Fire here.'),
      g('lore-everdell-silverfrost-02', ['win'],
        'Warm Chimneys won Silverfrost for {winner}!',
        'Friends forgot Fire and froze in the snow.',
        'Everybody got shocked realizing free critters need real Chimneys and precious Fire tokens now. Only {winner} respected the blizzard and kept every city card thawed!',
        'Melt snow before Winter freezes you.'),
      g('lore-everdell-silverfrost-03', ['blowout'],
        'Snowplow {winner} warmed up {score} points!',
        'Left {runnerUp} frozen solid by {margin}.',
        '{winner} scooped snow bonuses, fired every Chimney, and dropped {score} while snow-covered spaces trapped {runnerUp}. Never arrive in winter without Fire reserves!',
        'Hoard Fire like your life depends on it.'),
      g('lore-everdell-silverfrost-04', ['close'],
        'One thawed card pushed {winner} up {margin}!',
        '{runnerUp} ran short by one tiny Fire.',
        'One stray snow token kept {runnerUp}' + "'" + 's best card frozen cold at final scoring, handing {winner} a tight {margin}-point escape. Brutal blizzards spare nobody here!',
        'Always melt your scoring cards first!'),
    ],
  },
  {
    slug: 'tiletum',
    bggIds: ['351913'],
    names: ['Tiletum'],
    editions: [
      g('lore-tiletum-01', ['win'],
        '{winner} loved weak 1-dice and strong turns!',
        'Corruption penalties skipped one ruler cleanly.',
        'While rivals grabbed flashy sixes for piles of wool and stalled on actions, {winner} sniped tiny 1-dice for monster six-action turns. That inverse wheel math is evil!',
        'Small dice, huge six-action combos.'),
      g('lore-tiletum-02', ['win'],
        'Dodged Corruption! {winner} won the King' + "'" + 's favor!',
        'Cathedral pillars and Contracts clicked in sync.',
        'Nothing burns worse than sliding backward off a Corruption tile right before the King Phase hits. {winner} kept merchants moving across Europe and scored smoothly!',
        'Respect Corruption before picking dice.'),
      g('lore-tiletum-03', ['blowout'],
        'Guildmaster {winner} rolled to {score} pts!',
        'Corruption yanked {last} way back to {lastScore}.',
        '{winner} flipped contracts, cathedral tiers, and merchants for {score} while Corruption shoved {last} backward down to {lastScore}. Never fall behind on the King track!',
        'High King favor saves huge points.'),
      g('lore-tiletum-04', ['close'],
        'A cheeky 1-die spin saved {winner} by {margin}!',
        '{runnerUp} got dragged back 1 Corruption too far.',
        'When the final Corruption token slid {runnerUp} down one costly bracket, {winner} slipped ahead cleanly by {margin} points. The Action Wheel leaves zero room for slips!',
        'Corruption never forgets slackers.'),
    ],
  },
  {
    slug: 'critter-kitchen',
    bggIds: ['393429'],
    names: ['Critter Kitchen'],
    editions: [
      g('lore-critter-kitchen-01', ['win'],
        'Chef {winner} served a 5-star Bistro feast!',
        'Everyone else got squeezed out for Soup.',
        'Sending tiny Mice to snipe good spices before rival Boars even arrived let {winner} plate a ridiculous 7-course meal. Rumor bonuses sent the Critic over the moon!',
        'Slow Boars settle for Soup tokens.'),
      g('lore-critter-kitchen-02', ['win'],
        'Mouse speed stole this game for {winner}!',
        'Those secret Rumors multiplied like magic.',
        'Rivals kept sending greedy Boars onto empty stalls while {winner}' + "'" + 's speedy Mouse cleaned up the exact ingredients the Critic craved. Talk about five-star bluffing!',
        'Never ignore secret Rumor multipliers.'),
      g('lore-critter-kitchen-03', ['blowout'],
        'Head Chef {winner} served {score} Stars!',
        '{runnerUp} brought consolation Soup ({margin} back).',
        '{winner} matched every Critic craving and hidden Rumor to score {score} Stars while {runnerUp}' + "'" + 's Boars hauled home soggy leftovers. Dinner rush showed zero mercy!',
        'Bistro Bay belongs to Chef {winner}.'),
      g('lore-critter-kitchen-04', ['close'],
        'Secret Rumor flipped Dinner by {margin}!',
        '{runnerUp} got beat to spice by one Mouse.',
        'Both 7-course feasts looked Michelin-worthy until {winner} unveiled one hidden Rumor multiplier and stole gold by {margin}. Never let fast Mice near good spices!',
        'A single spice swung the Critic.'),
    ],
  },
  {
    slug: 'forest-shuffle',
    bggIds: ['391163'],
    names: ['Forest Shuffle'],
    editions: [
      g('lore-forest-shuffle-01', ['win'],
        '3rd Winter popped early, {winner} had trees ready!',
        'Left rivals stuck holding half a forest in hand.',
        'Nothing creates pure table panic like flipping the third Winter card before friends can drop their best wolves and deer! {winner} tucked wildlife cleanly on every tree!',
        'Never hoard 10 cards through Winter!'),
      g('lore-forest-shuffle-02', ['win'],
        'Woodland wizard {winner} owned the clearing!',
        'Symmetry and ferns printed points all day.',
        'Every card {winner} tossed into the clearing to pay costs quietly powered up someone else' + "'" + 's combos only on paper. Still, {winner} scooped the clearing points back!',
        'Watch all four edges of every Tree.'),
      g('lore-forest-shuffle-03', ['blowout'],
        'A {score}-point forest! Nobody stopped {winner}!',
        'Third Winter caught {runnerUp} down {margin}.',
        '{winner} stuffed deer, birds, and mushrooms onto huge trees for {score} while {runnerUp} watched Winter #3 snap shut {margin} points short. Count the Winter deck, folks!',
        'Play your combos before Winter #3 hits.'),
      g('lore-forest-shuffle-04', ['close'],
        'One tucked butterfly saved {winner} by {margin}!',
        '{runnerUp} held 3 unplayed scoring cards!',
        'Holding onto late wildlife greedily backfired the second Winter #3 showed up early, handing {winner} a tense {margin}-point steal over {runnerUp}. Timing wins the woods!',
        'Third Winter shows zero patience.'),
    ],
  },
];

const PROFILE_BY_BGG_ID = new Map<string, GameLoreProfile>();
const PROFILE_BY_NAME = new Map<string, GameLoreProfile>();
const GAME_LORE_BY_ID = new Map<string, GameLoreEdition>();

for (const profile of gameLoreProfiles) {
  for (const bggId of profile.bggIds) {
    PROFILE_BY_BGG_ID.set(String(bggId).trim(), profile);
  }
  for (const name of profile.names) {
    const exact = normalizeGameKey(name);
    if (exact) PROFILE_BY_NAME.set(exact, profile);
    const cleaned = cleanGameKey(name);
    if (cleaned) PROFILE_BY_NAME.set(cleaned, profile);
  }
  for (const edition of profile.editions) {
    GAME_LORE_BY_ID.set(edition.id, edition);
  }
}

/** Exact O(1) lookup by BGG ID first, then exact normalized / cleaned title (never substring). */
export function resolveGameLoreProfile(
  gameBggId?: string | number | null,
  gameTitle?: string | null,
): GameLoreProfile | undefined {
  const normalizedBgg = gameBggId !== undefined && gameBggId !== null ? String(gameBggId).trim() : '';
  if (normalizedBgg && PROFILE_BY_BGG_ID.has(normalizedBgg)) {
    return PROFILE_BY_BGG_ID.get(normalizedBgg);
  }
  const exact = normalizeGameKey(gameTitle);
  if (exact && PROFILE_BY_NAME.has(exact)) {
    return PROFILE_BY_NAME.get(exact);
  }
  const cleaned = cleanGameKey(gameTitle);
  if (cleaned && PROFILE_BY_NAME.has(cleaned)) {
    return PROFILE_BY_NAME.get(cleaned);
  }
  return undefined;
}

export interface GameLoreResolutionFacts {
  gameBggId?: string;
  gameTitle: string;
  desk: Desk;
  mode: 'points' | 'coop' | 'win_only';
  winnersCount: number;
  activeContexts: readonly ContextPool[];
}

/**
 * Resolves rulebook-specific editions matching this session's actual outcome.
 * Outcome-specific roasts (e.g. negativeLast, close, blowout) rank ahead of general win lore.
 */
export function resolveGameLoreEditions(facts: GameLoreResolutionFacts): GameLoreEdition[] {
  const profile = resolveGameLoreProfile(facts.gameBggId, facts.gameTitle);
  if (!profile) return [];

  const specificOutcomes = new Set<GameLoreOutcome>();
  let includeWin = false;

  if (facts.mode === 'coop') {
    if (facts.desk === 'coopWon') specificOutcomes.add('coopWon');
    else if (facts.desk === 'coopLost') specificOutcomes.add('coopLost');
  } else {
    if (facts.winnersCount > 1 || facts.desk === 'tie') {
      specificOutcomes.add('tie');
    } else {
      includeWin = true;
      if (facts.desk === 'close') specificOutcomes.add('close');
      if (facts.desk === 'blowout') specificOutcomes.add('blowout');
    }
    if (facts.activeContexts.includes('negativeLast')) {
      specificOutcomes.add('negativeLast');
    }
  }

  const matchedSpecific: GameLoreEdition[] = [];
  const matchedWin: GameLoreEdition[] = [];
  for (const edition of profile.editions) {
    const outcomes = edition.outcomes ?? ['win'];
    if (outcomes.some((o) => specificOutcomes.has(o))) {
      matchedSpecific.push(edition);
    } else if (includeWin && outcomes.includes('win')) {
      matchedWin.push(edition);
    }
  }
  return [...matchedSpecific, ...matchedWin];
}
