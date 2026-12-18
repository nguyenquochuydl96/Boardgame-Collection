import type { ContextPool, Desk } from './shareCardEditions';

export type MusicMood = 'win' | 'neutral' | 'loss' | 'chaos';
export type MusicThemeTag =
  | 'bluff_deception'
  | 'spy_chase'
  | 'money_tycoon'
  | 'ocean_voyage'
  | 'nature_build'
  | 'battle_survival'
  | 'kingdom_court'
  | 'push_luck';
export type MusicOutcomeFilter = 'win' | 'tie' | 'coopWon' | 'coopLost';

export interface MusicEntry {
  musicTitle: string;
  musicArtist: string;
  musicMarket: 'VN' | 'INTL';
  mood: MusicMood;
  /** Present only for source-audited LRCLIB lyrics (5-12 words, <=70 chars, no nested quotes). */
  musicQuote?: string;
  /** Optional outcome restriction for game-specific overrides. */
  onlyOutcomes?: readonly MusicOutcomeFilter[];
}

export const musicTrackKey = (track: Pick<MusicEntry, 'musicTitle' | 'musicArtist'>) =>
  `${track.musicArtist}::${track.musicTitle}`;

const intl = (
  musicTitle: string,
  musicArtist: string,
  mood: MusicMood,
  musicQuote?: string,
  onlyOutcomes?: readonly MusicOutcomeFilter[],
): MusicEntry => ({
  musicTitle,
  musicArtist,
  musicMarket: 'INTL',
  mood,
  ...(musicQuote ? { musicQuote } : {}),
  ...(onlyOutcomes ? { onlyOutcomes } : {}),
});

const vn = (
  musicTitle: string,
  musicArtist: string,
  mood: MusicMood,
  musicQuote?: string,
  onlyOutcomes?: readonly MusicOutcomeFilter[],
): MusicEntry => ({
  musicTitle,
  musicArtist,
  musicMarket: 'VN',
  mood,
  ...(musicQuote ? { musicQuote } : {}),
  ...(onlyOutcomes ? { onlyOutcomes } : {}),
});

const bottomTracks = {
  soundOfSilence: intl('The Sound of Silence', 'Simon & Garfunkel', 'loss', 'Hello darkness, my old friend'),
  fixYou: intl('Fix You', 'Coldplay', 'loss', "When you try your best, but you don't succeed"),
  badDay: intl('Bad Day', 'Daniel Powter', 'loss', "You had a bad day, the camera don't lie"),
  badDayRecordLow: intl('Bad Day', 'Daniel Powter', 'loss', 'You stand in the line just to hit a new low'),
  hello: intl('Hello', 'Adele', 'loss', 'Hello from the other side'),
  boulevard: intl('Boulevard of Broken Dreams', 'Green Day', 'loss', "But it's home to me, and I walk alone"),
  catDoiNoiSau: vn('Cắt Đôi Nỗi Sầu', 'Tăng Duy Tân', 'loss', 'Cắt đôi nỗi sầu anh buông tay cắt đôi nỗi sầu'),
  lacTroi: vn('Lạc Trôi', 'Sơn Tùng M-TP', 'loss', 'Bâng khuâng mình ta lạc trôi giữa đời'),
  chimSau: vn('Chìm Sâu', 'RPT MCK', 'loss', 'You got me, got me chìm sâu'),
  songGio: vn('Sóng Gió', 'Jack & K-ICM', 'loss'),
  bacPhan: vn('Bạc Phận', 'Jack & K-ICM', 'loss'),
};

/** Dedicated 10-track bottom-table mood bank (5 VN + 5 INTL), strictly loss-only & disjoint from winning desks. */
export const bottomTableMusic: MusicEntry[] = [
  bottomTracks.soundOfSilence,
  bottomTracks.fixYou,
  bottomTracks.badDay,
  bottomTracks.hello,
  bottomTracks.boulevard,
  bottomTracks.catDoiNoiSau,
  bottomTracks.lacTroi,
  bottomTracks.chimSau,
  bottomTracks.songGio,
  bottomTracks.bacPhan,
];

/** Axis 1a: Signature songs locked strictly to their exact matching game profiles (never leaked to unrelated games). */
export const GAME_MUSIC_OVERRIDES: Record<string, readonly MusicEntry[]> = {
  'critter-kitchen': [
    vn('Nấu Ăn Cho Em', 'Đen', 'win', 'Mặt Trời vàng như trứng chiên'),
  ],
  'tiny-towns': [
    vn('Một Nhà', 'Da LAB', 'win', 'Khi hai ta về một nhà'),
  ],
  everdell: [
    vn('Một Nhà', 'Da LAB', 'win', 'Khi hai ta về một nhà'),
  ],
  'everdell-silverfrost': [
    intl('Let It Go', 'Idina Menzel', 'neutral'),
    vn('Mình Cùng Nhau Đóng Băng', 'Thùy Chi', 'neutral'),
  ],
  'love-letter': [
    intl('Love Story', 'Taylor Swift', 'win', "You'll be the prince, and I'll be the princess"),
  ],
  'ark-nova': [
    intl('Roar', 'Katy Perry', 'win', "'Cause I am a champion, and you're gonna hear me roar"),
  ],
  'wondrous-creatures': [
    intl('Roar', 'Katy Perry', 'win', "'Cause I am a champion, and you're gonna hear me roar"),
  ],
  'old-kings-crown': [
    intl('Viva La Vida', 'Coldplay', 'win', 'Now the old king is dead, long live the king'),
  ],
  'long-shot-the-dice-game': [
    intl('Viva La Vida', 'Coldplay', 'neutral', 'I used to roll the dice'),
  ],
  tiletum: [
    intl('Viva La Vida', 'Coldplay', 'neutral', 'I used to roll the dice'),
  ],
  'white-castle': [
    intl('Viva La Vida', 'Coldplay', 'neutral', 'I used to roll the dice'),
  ],
  'stardew-valley': [
    intl('Take Me Home, Country Roads', 'John Denver', 'neutral', 'Country roads, take me home'),
  ],
  parks: [
    intl('Take Me Home, Country Roads', 'John Denver', 'neutral', 'Country roads, take me home'),
    vn('Đi Để Trở Về', 'Soobin Hoàng Sơn', 'neutral', 'Cuộc đời tôi là những chuyến đi dài'),
  ],
  faraway: [
    vn('Đi Để Trở Về', 'Soobin Hoàng Sơn', 'neutral', 'Cuộc đời tôi là những chuyến đi dài'),
  ],
  'darwins-journey': [
    vn('Đi Để Trở Về', 'Soobin Hoàng Sơn', 'neutral', 'Cuộc đời tôi là những chuyến đi dài'),
  ],
  'mind-mgmt': [
    vn('Đưa Nhau Đi Trốn', 'Đen & Linh Cáo', 'win', 'Ah em ơi đi trốn với anh', ['win']),
    vn('Trốn Tìm', 'Đen', 'neutral', 'Anh đi tìm thì em trốn, anh đi trốn em không tìm', ['win', 'tie']),
    intl('Every Breath You Take', 'The Police', 'win', "Since you've gone, I've been lost without a trace", ['win']),
  ],
  'modern-art': [
    intl('7 rings', 'Ariana Grande', 'win', 'Gee, thanks, just bought it'),
  ],
  'splendor-duel': [
    intl('7 rings', 'Ariana Grande', 'win', 'Gee, thanks, just bought it'),
  ],
  maskmen: [
    intl('Eye of the Tiger', 'Survivor', 'win', "It's the thrill of the fight"),
  ],
  'deep-sea-adventure': [
    vn('Chìm Sâu', 'RPT MCK', 'loss', 'You got me, got me chìm sâu'),
    intl('Rolling in the Deep', 'Adele', 'neutral', "Go ahead and sell me out and I'll lay your ship bare"),
    intl('My Heart Will Go On', 'Celine Dion', 'loss', 'My heart will go on and on'),
  ],
  sail: [
    intl('My Heart Will Go On', 'Celine Dion', 'loss', 'My heart will go on and on'),
    intl('Rolling in the Deep', 'Adele', 'neutral', "Go ahead and sell me out and I'll lay your ship bare"),
    vn('Chìm Sâu', 'RPT MCK', 'loss', 'You got me, got me chìm sâu'),
  ],
};

/** Axis 1b: Reusable thematic soundtrack pools (strictly cleaned of single-game override tracks). */
export const THEME_MUSIC_POOLS: Record<MusicThemeTag, readonly MusicEntry[]> = {
  bluff_deception: [
    vn('Tháng Tư Là Lời Nói Dối Của Em', 'Hà Anh Tuấn', 'neutral'),
    vn('Kẻ Cắp Gặp Bà Già', 'Hoàng Thùy Linh', 'win'),
    intl('Poker Face', 'Lady Gaga', 'win'),
    vn('Sáng Mắt Chưa', 'Trúc Nhân', 'win', 'Giờ em đã sáng mắt chưa?'),
    intl('Enemy', 'Imagine Dragons', 'chaos', 'Everybody wants to be my enemy'),
    vn('Thật Bất Ngờ', 'Trúc Nhân', 'chaos'),
  ],
  spy_chase: [
    vn('Chạy Ngay Đi', 'Sơn Tùng M-TP', 'chaos'),
    intl('Enemy', 'Imagine Dragons', 'chaos', 'Everybody wants to be my enemy'),
    intl('Believer', 'Imagine Dragons', 'win', 'You made me a, you made me a believer, believer'),
  ],
  money_tycoon: [
    vn('Mang Tiền Về Cho Mẹ', 'Đen', 'win', 'Mang tiền về cho mẹ'),
    intl('Money, Money, Money', 'ABBA', 'neutral', 'Money, money, money, must be funny'),
    intl('MONEY', 'LISA', 'win', 'I came here to drop some money, dropping all my money'),
    intl('Billionaire', 'Travie McCoy & Bruno Mars', 'win', "The world better prepare for when I'm a billionaire"),
    intl('Price Tag', 'Jessie J', 'loss', "It's not about the money, money, money"),
  ],
  ocean_voyage: [
    vn('Chìm Sâu', 'RPT MCK', 'loss', 'You got me, got me chìm sâu'),
    intl('My Heart Will Go On', 'Celine Dion', 'loss', 'My heart will go on and on'),
    intl('Rolling in the Deep', 'Adele', 'neutral', "Go ahead and sell me out and I'll lay your ship bare"),
    vn('Sóng Gió', 'Jack & K-ICM', 'chaos'),
    vn('Lạc Trôi', 'Sơn Tùng M-TP', 'loss', 'Bâng khuâng mình ta lạc trôi giữa đời'),
  ],
  nature_build: [
    intl('What a Wonderful World', 'Louis Armstrong', 'neutral', 'I see trees of green, red roses too'),
    intl('On Top of the World', 'Imagine Dragons', 'win', "I'm on top of the world"),
    intl('Counting Stars', 'OneRepublic', 'neutral', "Said no more counting dollars, we'll be counting stars"),
    intl('Here Comes the Sun', 'The Beatles', 'win', "Here comes the sun, and I say it's all right"),
    intl('Walking on Sunshine', 'Katrina and the Waves', 'win', "I'm walking on sunshine, and don't it feel good"),
    vn('Trời Hôm Nay Nhiều Mây Cực', 'Đen', 'neutral'),
  ],
  battle_survival: [
    intl('Warriors', 'Imagine Dragons', 'win', 'We are the warriors that built this town'),
    intl('Legends Never Die', 'Against The Current', 'win', 'Every time you bleed for reaching greatness'),
    intl('Believer', 'Imagine Dragons', 'win', 'You made me a, you made me a believer, believer'),
    vn('Đường Đến Ngày Vinh Quang', 'Bức Tường', 'win', 'Đường đến những ngày vinh quang'),
    intl('Enemy', 'Imagine Dragons', 'chaos', 'Everybody wants to be my enemy'),
  ],
  kingdom_court: [
    intl('Royals', 'Lorde', 'loss', "And we'll never be royals (royals)"),
    vn('Để Mị Nói Cho Mà Nghe', 'Hoàng Thùy Linh', 'win', 'Để Mị nói cho mà nghe'),
    intl('We Are the Champions', 'Queen', 'win', 'We are the champions, my friends'),
  ],
  push_luck: [
    intl('Get Lucky', 'Daft Punk', 'win', "I'm up all night to get lucky"),
    intl('Oops!... I Did It Again', 'Britney Spears', 'loss', 'Oops, I did it again'),
    intl('Counting Stars', 'OneRepublic', 'neutral', "Said no more counting dollars, we'll be counting stars"),
    vn('Thật Bất Ngờ', 'Trúc Nhân', 'chaos'),
    vn('Chạy Ngay Đi', 'Sơn Tùng M-TP', 'chaos'),
  ],
};

/** 100% theme classification for all 49 game lore profiles in shareCardGameLore.ts. */
export const GAME_THEME_MAP: Record<string, readonly MusicThemeTag[]> = {
  'wondrous-creatures': ['nature_build'],
  faraway: ['nature_build'],
  everdell: ['nature_build', 'kingdom_court'],
  'darwins-journey': ['nature_build', 'ocean_voyage'],
  'dune-uprising': ['battle_survival', 'kingdom_court'],
  'castle-combo': ['money_tycoon', 'kingdom_court'],
  parks: ['nature_build'],
  'white-castle': ['money_tycoon', 'kingdom_court'],
  'stardew-valley': ['nature_build'],
  'slay-the-spire': ['battle_survival'],
  'flip-7-vengeance': ['push_luck'],
  'flip-7': ['push_luck'],
  'spirit-island': ['battle_survival', 'nature_build'],
  'brass-birmingham': ['money_tycoon'],
  'keep-the-heroes-out': ['battle_survival'],
  'ark-nova': ['nature_build'],
  'everdell-duo': ['nature_build'],
  fliptoons: ['push_luck'],
  pixies: ['nature_build'],
  natera: ['nature_build'],
  'everdell-silverfrost': ['nature_build'],
  tiletum: ['money_tycoon', 'kingdom_court'],
  'critter-kitchen': [],
  'forest-shuffle': ['nature_build'],
  'great-western-trail': ['money_tycoon'],
  'mind-mgmt': ['spy_chase'],
  'tiny-towns': [],
  sail: ['ocean_voyage', 'battle_survival'],
  'old-kings-crown': ['kingdom_court', 'battle_survival', 'bluff_deception'],
  'compile-main-1': ['spy_chase', 'battle_survival'],
  harmonies: ['nature_build'],
  'zoo-vadis': ['bluff_deception', 'money_tycoon'],
  maskmen: ['battle_survival'],
  'modern-art': ['money_tycoon'],
  'sea-salt-and-paper': ['ocean_voyage', 'push_luck'],
  'waka-tanka': ['bluff_deception', 'push_luck'],
  'deep-sea-adventure': ['ocean_voyage', 'push_luck'],
  durian: ['bluff_deception', 'push_luck'],
  'long-shot-the-dice-game': ['money_tycoon', 'push_luck'],
  scout: ['push_luck'],
  startups: ['money_tycoon'],
  'splendor-duel': ['money_tycoon', 'kingdom_court'],
  dokojong: ['bluff_deception'],
  'codenames-pictures': ['spy_chase', 'bluff_deception'],
  'love-letter': ['bluff_deception', 'kingdom_court'],
  'phase-10': ['push_luck'],
  saboteur: ['bluff_deception', 'spy_chase'],
  'secret-hitler': ['bluff_deception'],
  skull: ['bluff_deception', 'push_luck'],
};

/** Axis 2: Purpose-built situation desks (zero pop/romance filler; every song earns its spot via [TITLE] or [LYRIC]). */
export const musicBank: Record<Desk, MusicEntry[]> = {
  close: [
    vn('Suýt Nữa Thì', 'Andiez', 'neutral'),
    vn('Một Bước Yêu Vạn Dặm Đau', 'Mr. Siro', 'loss', 'Chỉ còn vài gang tấc nhưng lại xa xôi'),
    vn('Giá Như', 'Soobin Hoàng Sơn', 'loss'),
    intl('Almost Is Never Enough', 'Ariana Grande', 'loss', 'Almost, almost is never enough'),
    intl('Rolling in the Deep', 'Adele', 'loss', 'They keep me thinking that we almost had it all'),
    intl('In the End', 'Linkin Park', 'loss', "But in the end, it doesn't even matter"),
    intl('Lose Yourself', 'Eminem', 'win', 'This opportunity comes once in a lifetime'),
    intl('The Final Countdown', 'Europe', 'chaos'),
    intl('Under Pressure', 'Queen & David Bowie', 'chaos'),
  ],
  blowout: [
    intl('We Are the Champions', 'Queen', 'win', 'We are the champions, my friends'),
    vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP', 'win', 'Tôi không phải dạng vừa đâu'),
    intl('Unstoppable', 'Sia', 'win', 'Yeah, I win every single game'),
    vn('Sáng Mắt Chưa', 'Trúc Nhân', 'win', 'Giờ em đã sáng mắt chưa?'),
    vn('Lớn Rồi Còn Khóc Nhè', 'Trúc Nhân', 'win', 'Nay lớn cớ sao lại khóc nhè'),
    intl('Another One Bites the Dust', 'Queen', 'win'),
    intl('Sorry Not Sorry', 'Demi Lovato', 'win'),
    vn('Để Mị Nói Cho Mà Nghe', 'Hoàng Thùy Linh', 'win', 'Để Mị nói cho mà nghe'),
    intl('All I Do Is Win', 'DJ Khaled', 'win', 'All I do is win, win, win, no matter what'),
  ],
  standard: [
    intl('The Winner Takes It All', 'ABBA', 'win', 'So the winner takes it all'),
    intl('Shake It Off', 'Taylor Swift', 'neutral', "'Cause the players gonna play, play, play, play, play"),
    intl('One More Time', 'Daft Punk', 'neutral'),
    intl('Best Day of My Life', 'American Authors', 'win', 'This is gonna be the best day of my life'),
    intl('On Top of the World', 'Imagine Dragons', 'win', "I'm on top of the world"),
    vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP', 'win', 'Tôi không phải dạng vừa đâu'),
    vn('Đường Đến Ngày Vinh Quang', 'Bức Tường', 'win', 'Đường đến những ngày vinh quang'),
    vn('Tình Bạn Diệu Kỳ', 'Ricky Star', 'neutral'),
  ],
  lowest: [
    intl('Price Tag', 'Jessie J', 'win', "It's not about the money, money, money"),
    intl('Low', 'Flo Rida', 'neutral'),
    vn('Chuyện Cũ Bỏ Qua', 'Bích Phương', 'neutral', 'Chuyện cũ mình bỏ qua'),
    vn('Trốn Tìm', 'Đen', 'neutral', 'Tìm hoài tìm mãi nên quên lối về'),
    intl('Counting Stars', 'OneRepublic', 'neutral', "Said no more counting dollars, we'll be counting stars"),
  ],
  tie: [
    vn('Một Nhà', 'Da LAB', 'neutral', 'Khi hai ta về một nhà'),
    vn('Tình Bạn Diệu Kỳ', 'Ricky Star', 'neutral'),
    intl('Count on Me', 'Bruno Mars', 'neutral', 'You can count on me like one, two, three'),
    intl("We're All In This Together", 'High School Musical Cast', 'neutral', 'And it shows when we stand, hand in hand'),
    intl('We Are the Champions', 'Queen', 'neutral', 'We are the champions, my friends'),
  ],
  coopWon: [
    intl('We Will Rock You', 'Queen', 'win', 'We will, we will rock you'),
    vn('Đường Đến Ngày Vinh Quang', 'Bức Tường', 'win', 'Đường đến những ngày vinh quang'),
    intl("We're All In This Together", 'High School Musical Cast', 'win', 'And it shows when we stand, hand in hand'),
    intl('On Top of the World', 'Imagine Dragons', 'win', "I'm on top of the world"),
    intl('Warriors', 'Imagine Dragons', 'win', 'We are the warriors that built this town'),
    intl('Legends Never Die', 'Against The Current', 'win', 'Every time you bleed for reaching greatness'),
  ],
  coopLost: [
    vn('Đi Về Nhà', 'Đen & JustaTee', 'loss'),
    intl('Help!', 'The Beatles', 'loss'),
    vn('Vì Tôi Còn Sống', 'Tiên Tiên', 'loss', 'Cứ sai đi vì cuộc đời cho phép'),
    intl('Wrecking Ball', 'Miley Cyrus', 'loss', 'All you ever did was wreck me'),
    vn('Đau Để Trưởng Thành', 'Only C', 'loss', 'Ừ thì anh phải đứng dậy thôi'),
    intl('Apologize', 'OneRepublic', 'loss', "That it's too late to apologize, it's too late"),
    vn('Buồn Thì Cứ Khóc Đi', 'Lynk Lee', 'loss', 'Mình quen rồi đấy ừ thì cứ khóc đi'),
    intl('Numb', 'Linkin Park', 'loss', "I've become so numb, I can't feel you there"),
  ],
  crowded: [
    intl("Let's Get It Started", 'Black Eyed Peas', 'chaos', "Let's get it started, in here"),
    intl('Party Rock Anthem', 'LMFAO', 'chaos'),
    vn('Đi Đu Đưa Đi', 'Bích Phương', 'chaos'),
    vn('Thật Bất Ngờ', 'Trúc Nhân', 'chaos'),
    intl('Gangnam Style', 'PSY', 'chaos'),
    vn('Kẻ Cắp Gặp Bà Già', 'Hoàng Thùy Linh', 'chaos'),
  ],
};

/** Context tracks take precedence over the broad desk when a context/angle issue prints. */
export const contextMusic: Record<ContextPool, MusicEntry[]> = {
  recordLow: [
    bottomTracks.badDayRecordLow,
    bottomTracks.fixYou,
    bottomTracks.catDoiNoiSau,
    bottomTracks.soundOfSilence,
    bottomTracks.bacPhan,
    bottomTracks.lacTroi,
    bottomTracks.chimSau,
    bottomTracks.songGio,
    bottomTracks.hello,
    bottomTracks.boulevard,
  ],
  cellarGap: [
    bottomTracks.hello,
    bottomTracks.boulevard,
    bottomTracks.lacTroi,
    bottomTracks.chimSau,
    bottomTracks.catDoiNoiSau,
    bottomTracks.soundOfSilence,
    bottomTracks.badDay,
    bottomTracks.songGio,
    bottomTracks.fixYou,
    bottomTracks.bacPhan,
  ],
  negativeLast: [
    bottomTracks.soundOfSilence,
    bottomTracks.chimSau,
    bottomTracks.catDoiNoiSau,
    bottomTracks.badDay,
    bottomTracks.bacPhan,
    bottomTracks.fixYou,
    bottomTracks.songGio,
    bottomTracks.lacTroi,
    bottomTracks.hello,
    bottomTracks.boulevard,
  ],
  streak: [
    intl('Unstoppable', 'Sia', 'win', 'Yeah, I win every single game'),
    vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP', 'win', 'Tôi không phải dạng vừa đâu'),
    intl('All I Do Is Win', 'DJ Khaled', 'win', 'All I do is win, win, win, no matter what'),
    vn('Sáng Mắt Chưa', 'Trúc Nhân', 'win', 'Giờ em đã sáng mắt chưa?'),
    intl('Roar', 'Katy Perry', 'win', "'Cause I am a champion, and you're gonna hear me roar"),
    vn('Để Mị Nói Cho Mà Nghe', 'Hoàng Thùy Linh', 'win', 'Để Mị nói cho mà nghe'),
    intl('Oops!... I Did It Again', 'Britney Spears', 'win', 'Oops, I did it again'),
    vn('Lớn Rồi Còn Khóc Nhè', 'Trúc Nhân', 'win', 'Nay lớn cớ sao lại khóc nhè'),
  ],
  record: [
    intl('Hall of Fame', 'The Script', 'win', 'Standing in the hall of fame'),
    vn('Đường Đến Ngày Vinh Quang', 'Bức Tường', 'win', 'Đường đến những ngày vinh quang'),
    intl('We Are the Champions', 'Queen', 'win', 'We are the champions, my friends'),
    vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP', 'win', 'Tôi không phải dạng vừa đâu'),
    intl('Titanium', 'David Guetta & Sia', 'win', "You shoot me down, but I won't fall"),
    vn('Mang Tiền Về Cho Mẹ', 'Đen', 'win', 'Mang tiền về cho mẹ'),
    intl('On Top of the World', 'Imagine Dragons', 'win', "I'm on top of the world"),
    intl('Legends Never Die', 'Against The Current', 'win', 'Every time you bleed for reaching greatness'),
  ],
  marathon: [
    intl('I Want to Break Free', 'Queen', 'neutral', 'I want to break free, I want to break free'),
    vn('Đi Về Nhà', 'Đen & JustaTee', 'neutral'),
    intl('Hotel California', 'Eagles', 'neutral', 'Last thing I remember, I was running for the door'),
    intl('Wake Me Up', 'Avicii', 'neutral'),
    vn('Trốn Tìm', 'Đen', 'neutral', 'Tìm hoài tìm mãi nên quên lối về'),
    intl("Stayin' Alive", 'Bee Gees', 'neutral'),
  ],
  blitz: [
    intl("Don't Stop Me Now", 'Queen', 'chaos', "I'm travelling at the speed of light"),
    intl('The Final Countdown', 'Europe', 'chaos'),
    vn('Chạy Ngay Đi', 'Sơn Tùng M-TP', 'chaos'),
    intl('One More Time', 'Daft Punk', 'chaos'),
    intl("Let's Get It Started", 'Black Eyed Peas', 'chaos', "Let's get it started, in here"),
  ],
  duel: [
    intl('Eye of the Tiger', 'Survivor', 'win', "It's the thrill of the fight"),
    vn('Ghen', 'Erik & Min', 'chaos'),
    intl('Bad Blood', 'Taylor Swift', 'chaos', "'Cause baby, now we got bad blood"),
    vn('Sáng Mắt Chưa', 'Trúc Nhân', 'win', 'Giờ em đã sáng mắt chưa?'),
    intl('Enemy', 'Imagine Dragons', 'chaos', 'Everybody wants to be my enemy'),
    vn('Kẻ Cắp Gặp Bà Già', 'Hoàng Thùy Linh', 'win'),
    intl('The Winner Takes It All', 'ABBA', 'win', 'So the winner takes it all'),
    intl('Believer', 'Imagine Dragons', 'win', 'You made me a, you made me a believer, believer'),
  ],
};

export function getAllCuratedMusic(): MusicEntry[] {
  return [
    ...bottomTableMusic,
    ...Object.values(musicBank).flat(),
    ...Object.values(contextMusic).flat(),
    ...Object.values(THEME_MUSIC_POOLS).flat(),
    ...Object.values(GAME_MUSIC_OVERRIDES).flat(),
  ];
}
