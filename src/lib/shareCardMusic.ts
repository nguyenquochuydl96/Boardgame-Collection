import type { ContextPool, Desk } from './shareCardEditions';

export interface MusicEntry {
  musicTitle: string;
  musicArtist: string;
  musicMarket: 'VN' | 'INTL';
  /** Present only for source-audited lyrics. Title-only is safer than invented copy. */
  musicQuote?: string;
}

export const musicTrackKey = (track: Pick<MusicEntry, 'musicTitle' | 'musicArtist'>) =>
  `${track.musicArtist}::${track.musicTitle}`;

const intl = (musicTitle: string, musicArtist: string, musicQuote?: string): MusicEntry =>
  musicQuote ? { musicTitle, musicArtist, musicMarket: 'INTL', musicQuote } : { musicTitle, musicArtist, musicMarket: 'INTL' };
const vn = (musicTitle: string, musicArtist: string, musicQuote?: string): MusicEntry =>
  musicQuote ? { musicTitle, musicArtist, musicMarket: 'VN', musicQuote } : { musicTitle, musicArtist, musicMarket: 'VN' };

/** Curated punchline tracks (40 globally unique across all 8 core desks). */
export const musicBank: Record<Desk, MusicEntry[]> = {
  close: [
    intl('The Final Countdown', 'Europe'),
    intl('Under Pressure', 'Queen & David Bowie'),
    intl('In the End', 'Linkin Park', "But in the end, it doesn't even matter"),
    intl('Lose Yourself', 'Eminem', 'This opportunity comes once in a lifetime'),
    vn('Suýt Nữa Thì', 'Andiez'),
  ],
  blowout: [
    intl('We Are the Champions', 'Queen', 'We are the champions, my friends'),
    intl('Unstoppable', 'Sia', 'Yeah, I win every single game'),
    intl('Another One Bites the Dust', 'Queen'),
    intl('Sorry Not Sorry', 'Demi Lovato'),
    vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP', 'Tôi không phải dạng vừa đâu'),
  ],
  lowest: [
    intl('Price Tag', 'Jessie J', "It's not about the money, money, money"),
    intl('All The Small Things', 'blink-182'),
    intl('Zero', 'Imagine Dragons'),
    vn('Sáng Mắt Chưa', 'Trúc Nhân'),
    vn('Lạc Trôi', 'Sơn Tùng M-TP'),
  ],
  tie: [
    intl("Why Can't We Be Friends?", 'War', "Why can't we be friends"),
    intl('Count on Me', 'Bruno Mars', 'You can count on me like one, two, three'),
    intl("You've Got a Friend in Me", 'Randy Newman'),
    intl('Let It Go', 'Idina Menzel'),
    vn('Tình Bạn Diệu Kỳ', 'Ricky Star'),
  ],
  coopWon: [
    intl('We Will Rock You', 'Queen', 'We will, we will rock you'),
    intl("We're All In This Together", 'High School Musical Cast', 'And it shows when we stand, hand in hand'),
    intl('Celebration', 'Kool & The Gang', 'Celebrate good times, come on'),
    intl('On Top of the World', 'Imagine Dragons', "I'm on top of the world"),
    vn('Đường Đến Ngày Vinh Quang', 'Bức Tường', 'Đường đến những ngày vinh quang'),
  ],
  coopLost: [
    intl('The Sound of Silence', 'Simon & Garfunkel', 'Hello darkness, my old friend'),
    intl('Bad Day', 'Daniel Powter', 'You had a bad day'),
    intl('Help!', 'The Beatles'),
    vn('Vì Tôi Còn Sống', 'Tiên Tiên', 'Cứ sai đi vì cuộc đời cho phép'),
    vn('Đi Về Nhà', 'Đen & JustaTee'),
  ],
  crowded: [
    intl("Let's Get It Started", 'Black Eyed Peas', "Let's get it started, in here"),
    intl('Party Rock Anthem', 'LMFAO'),
    intl('We Are Family', 'Sister Sledge'),
    vn('Đi Đu Đưa Đi', 'Bích Phương'),
    vn('Thật Bất Ngờ', 'Trúc Nhân'),
  ],
  standard: [
    intl('Poker Face', 'Lady Gaga'),
    intl('One More Time', 'Daft Punk'),
    intl('The Winner Takes It All', 'ABBA', 'So the winner takes it all'),
    intl('Shake It Off', 'Taylor Swift'),
    vn('Chạy Ngay Đi', 'Sơn Tùng M-TP'),
  ],
};

/** Context tracks take precedence over the broad desk when a context issue prints. */
export const contextMusic: Record<ContextPool, MusicEntry[]> = {
  negativeLast: [
    intl('The Sound of Silence', 'Simon & Garfunkel', 'Hello darkness, my old friend'),
    intl('Bad Day', 'Daniel Powter', 'You had a bad day'),
    intl('Oops!... I Did It Again', 'Britney Spears'),
    vn('Cắt Đôi Nỗi Sầu', 'Tăng Duy Tân'),
    vn('Đi Về Nhà', 'Đen & JustaTee'),
  ],
  marathon: [
    intl('I Want to Break Free', 'Queen'),
    intl('Wake Me Up', 'Avicii'),
    intl("Stayin' Alive", 'Bee Gees'),
    vn('Đừng Về Trễ', 'Sơn Tùng M-TP'),
    vn('Đi Về Nhà', 'Đen & JustaTee'),
  ],
  streak: [
    intl('Unstoppable', 'Sia', 'Yeah, I win every single game'),
    intl('All I Do Is Win', 'DJ Khaled'),
    intl('Oops!... I Did It Again', 'Britney Spears'),
    vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP', 'Tôi không phải dạng vừa đâu'),
    vn('Sáng Mắt Chưa', 'Trúc Nhân'),
  ],
  record: [
    intl('Hall of Fame', 'The Script', 'Standing in the hall of fame'),
    intl('Remember the Name', 'Fort Minor', 'And a hundred percent reason to remember the name'),
    intl('We Are the Champions', 'Queen', 'We are the champions, my friends'),
    intl('On Top of the World', 'Imagine Dragons', "I'm on top of the world"),
    vn('Đường Đến Ngày Vinh Quang', 'Bức Tường', 'Đường đến những ngày vinh quang'),
  ],
  recordLow: [
    intl('The Sound of Silence', 'Simon & Garfunkel', 'Hello darkness, my old friend'),
    intl('Bad Day', 'Daniel Powter', 'You had a bad day'),
    intl('Zero', 'Imagine Dragons'),
    vn('Lạc Trôi', 'Sơn Tùng M-TP'),
    vn('Đi Về Nhà', 'Đen & JustaTee'),
  ],
  cellarGap: [
    intl('Help!', 'The Beatles'),
    intl('Shake It Off', 'Taylor Swift'),
    intl('Another One Bites the Dust', 'Queen'),
    vn('Cắt Đôi Nỗi Sầu', 'Tăng Duy Tân'),
    vn('Vì Tôi Còn Sống', 'Tiên Tiên', 'Cứ sai đi vì cuộc đời cho phép'),
  ],
  blitz: [
    intl("Don't Stop Me Now", 'Queen', "I'm travelling at the speed of light"),
    intl('The Final Countdown', 'Europe'),
    intl('One More Time', 'Daft Punk'),
    intl('Sorry Not Sorry', 'Demi Lovato'),
    vn('Chạy Ngay Đi', 'Sơn Tùng M-TP'),
  ],
  duel: [
    intl('Eye of the Tiger', 'Survivor', "It's the thrill of the fight"),
    intl('The Winner Takes It All', 'ABBA', 'So the winner takes it all'),
    intl('Poker Face', 'Lady Gaga'),
    intl('Bad Blood', 'Taylor Swift'),
    vn('Sáng Mắt Chưa', 'Trúc Nhân'),
  ],
};
